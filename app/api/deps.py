from __future__ import annotations

from typing import TYPE_CHECKING

from fastapi import Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import oauth2_scheme
from app.db.base import get_db
from app.services.access_tokens import AccessTokenError, get_token_subject
from app.services.auth_helpers import get_user_by_phone
from app.services.token_blacklist import is_token_blacklisted

if TYPE_CHECKING:
    from app.db.models import User


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> "User":
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Требуется авторизация",
        )

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Не удалось проверить учетные данные",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if await is_token_blacklisted(token):
        raise credentials_exception

    try:
        phone = get_token_subject(token)
    except AccessTokenError:
        raise credentials_exception

    user = await get_user_by_phone(db, phone)
    if user is None:
        raise credentials_exception

    return user


async def get_current_admin_user(
    current_user: "User" = Depends(get_current_user),
) -> "User":
    if not getattr(current_user, "is_admin", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Недостаточно прав",
        )
    return current_user


async def get_current_active_user(
    current_user: "User" = Depends(get_current_user),
) -> "User":
    if not getattr(current_user, "is_active", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ваша учетная запись заблокирована.",
        )
    return current_user
