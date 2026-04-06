from __future__ import annotations

from datetime import datetime, timedelta

from fastapi import HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import create_access_token, get_password_hash, verify_password
from app.db.models import User
from app.db.schemas import PasswordRequest, PhoneRequest, VerificationRequest
from app.services.auth_helpers import generate_verification_code, get_user_by_phone
from app.services.sms_service import send_sms
from app.services.token_blacklist import blacklist_token
from app.utils.rate_limit import RateLimiter

settings = get_settings()
rate = RateLimiter(settings.REDIS_URL)
VERIFICATION_CODE_TTL = timedelta(minutes=5)
LOGIN_ATTEMPTS_TTL_SECONDS = 300
REGISTER_ATTEMPTS_TTL_SECONDS = 60
RESEND_CODE_COOLDOWN_SECONDS = 30


async def raise_if_rate_limited(key: str, max_attempts: int, ttl_seconds: int) -> None:
    try:
        await rate.check(key, max_attempts=max_attempts, ttl_seconds=ttl_seconds)
    except RuntimeError as exc:
        ttl = int(exc.args[0])
        raise HTTPException(
            status_code=429,
            detail=f"Слишком много попыток. Попробуйте через {ttl} секунд.",
        )


async def require_user_ready_for_login(db: AsyncSession, phone: str) -> User:
    user = await get_user_by_phone(db, phone)
    if not user or not user.is_verified or not user.hashed_password:
        await raise_if_rate_limited(
            f"login_attempts:{phone}",
            max_attempts=settings.MAX_LOGIN_ATTEMPTS,
            ttl_seconds=LOGIN_ATTEMPTS_TTL_SECONDS,
        )
        raise HTTPException(status_code=401, detail="Неверные учетные данные")
    return user


async def register_user(request: PhoneRequest, db: AsyncSession) -> dict[str, str]:
    phone = request.phone
    await raise_if_rate_limited(
        f"register_attempts:{phone}",
        max_attempts=5,
        ttl_seconds=REGISTER_ATTEMPTS_TTL_SECONDS,
    )

    user = await get_user_by_phone(db, phone)
    code = generate_verification_code()
    hashed_code = get_password_hash(code)
    expires_at = datetime.utcnow() + VERIFICATION_CODE_TTL

    if user and user.is_verified:
        raise HTTPException(status_code=400, detail="Неверный запрос")

    if user:
        user.verification_code = hashed_code
        user.code_expires = expires_at
    else:
        user = User(phone=phone, verification_code=hashed_code, code_expires=expires_at)
        db.add(user)

    if not await send_sms(phone, code):
        raise HTTPException(status_code=500, detail="Не удалось отправить SMS")

    return {"message": "Код верификации отправлен"}


async def verify_registration_code(request: VerificationRequest, db: AsyncSession) -> dict[str, str]:
    user = await get_user_by_phone(db, request.phone)
    if not user or not user.verification_code:
        raise HTTPException(status_code=400, detail="Неверная верификация")
    if datetime.utcnow() > (user.code_expires or datetime.utcnow()):
        raise HTTPException(status_code=400, detail="Срок действия кода истек")
    if not verify_password(request.code, user.verification_code):
        await raise_if_rate_limited(
            f"login_attempts:{request.phone}",
            max_attempts=settings.MAX_LOGIN_ATTEMPTS,
            ttl_seconds=LOGIN_ATTEMPTS_TTL_SECONDS,
        )
        raise HTTPException(status_code=400, detail="Неверный код")

    user.is_verified = True
    user.verification_code = None
    user.code_expires = None
    return {"message": "Телефон успешно верифицирован"}


async def set_user_password(request: PasswordRequest, db: AsyncSession) -> dict[str, str]:
    user = await get_user_by_phone(db, request.phone)
    if not user or not user.is_verified or user.hashed_password:
        raise HTTPException(
            status_code=400,
            detail="Пользователь не верифицирован или уже имеет пароль",
        )
    user.hashed_password = get_password_hash(request.password)
    return {"message": "Пароль установлен успешно"}


async def login_user(form_data: OAuth2PasswordRequestForm, db: AsyncSession) -> dict[str, str]:
    try:
        _ = PasswordRequest(phone=form_data.username, password=form_data.password)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    user = await require_user_ready_for_login(db, form_data.username)

    if not verify_password(form_data.password, user.hashed_password):
        await raise_if_rate_limited(
            f"login_attempts:{form_data.username}",
            max_attempts=settings.MAX_LOGIN_ATTEMPTS,
            ttl_seconds=LOGIN_ATTEMPTS_TTL_SECONDS,
        )
        raise HTTPException(status_code=401, detail="Неверные учетные данные")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Ваша учетная запись заблокирована.")

    access_token = create_access_token(data={"sub": user.phone})
    return {"access_token": access_token, "token_type": "bearer"}


async def send_password_reset_code(request: PhoneRequest, db: AsyncSession) -> dict[str, str]:
    user = await get_user_by_phone(db, request.phone)
    if not user or not user.is_verified:
        raise HTTPException(status_code=400, detail="Неверный запрос")

    code = generate_verification_code()
    user.reset_code = get_password_hash(code)
    user.reset_code_expires = datetime.utcnow() + VERIFICATION_CODE_TTL

    if not await send_sms(request.phone, code):
        raise HTTPException(status_code=500, detail="Не удалось отправить SMS")

    return {"message": "Код сброса пароля отправлен"}


async def reset_user_password(request: PasswordRequest, code: str, db: AsyncSession) -> dict[str, str]:
    user = await get_user_by_phone(db, request.phone)
    if not user or not user.reset_code:
        raise HTTPException(status_code=400, detail="Неверный запрос")
    if datetime.utcnow() > (user.reset_code_expires or datetime.utcnow()):
        raise HTTPException(status_code=400, detail="Срок действия кода истек")
    if not verify_password(code, user.reset_code):
        raise HTTPException(status_code=400, detail="Неверный код")

    user.hashed_password = get_password_hash(request.password)
    user.reset_code = None
    user.reset_code_expires = None
    return {"message": "Пароль успешно сброшен"}


async def resend_verification_code(request: PhoneRequest, db: AsyncSession) -> dict[str, str]:
    user = await get_user_by_phone(db, request.phone)
    if not user or not user.verification_code:
        raise HTTPException(status_code=400, detail="Неверный запрос")

    try:
        await rate.check(
            f"cooldown:{request.phone}",
            max_attempts=1,
            ttl_seconds=RESEND_CODE_COOLDOWN_SECONDS,
        )
    except RuntimeError:
        raise HTTPException(
            status_code=429,
            detail=(
                f"Подождите {RESEND_CODE_COOLDOWN_SECONDS} секунд "
                "перед повторной отправкой."
            ),
        )

    code = generate_verification_code()
    user.verification_code = get_password_hash(code)
    user.code_expires = datetime.utcnow() + VERIFICATION_CODE_TTL

    if not await send_sms(request.phone, code):
        raise HTTPException(status_code=500, detail="Не удалось отправить SMS")

    return {"message": "Новый код отправлен"}


async def logout_user(token: str) -> dict[str, str]:
    await blacklist_token(token)
    return {"message": "Выход выполнен успешно"}
