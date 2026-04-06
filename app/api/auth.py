from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import oauth2_scheme
from app.db.base import get_db
from app.db.schemas import PasswordRequest, PhoneRequest, TokenResponse, VerificationRequest
from app.services.auth_flow import (
    login_user,
    logout_user,
    register_user,
    resend_verification_code,
    reset_user_password,
    send_password_reset_code,
    set_user_password,
    verify_registration_code,
)

router = APIRouter(prefix="", tags=["Auth"])


@router.post("/register", status_code=200)
async def register(request: PhoneRequest, db: AsyncSession = Depends(get_db)):
    return await register_user(request, db)


@router.post("/verify", status_code=200)
async def verify_code(request: VerificationRequest, db: AsyncSession = Depends(get_db)):
    return await verify_registration_code(request, db)


@router.post("/set-password", status_code=200)
async def set_password(request: PasswordRequest, db: AsyncSession = Depends(get_db)):
    return await set_user_password(request, db)


@router.post("/login", response_model=TokenResponse)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
):
    return await login_user(form_data, db)


@router.post("/forgot-password", status_code=200)
async def forgot_password(request: PhoneRequest, db: AsyncSession = Depends(get_db)):
    return await send_password_reset_code(request, db)


@router.post("/reset-password", status_code=200)
async def reset_password(request: PasswordRequest, code: str, db: AsyncSession = Depends(get_db)):
    return await reset_user_password(request, code, db)


@router.post("/resend-code", status_code=200)
async def resend_code(request: PhoneRequest, db: AsyncSession = Depends(get_db)):
    return await resend_verification_code(request, db)


@router.post("/logout")
async def logout(token: str = Depends(oauth2_scheme)):
    return await logout_user(token)
