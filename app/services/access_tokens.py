from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from jose import JWTError, jwt

from app.core.config import get_settings

settings = get_settings()


class AccessTokenError(ValueError):
    pass


def decode_access_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError as exc:
        raise AccessTokenError("invalid_token") from exc


def get_token_subject(token: str) -> str:
    payload = decode_access_token(token)
    subject = payload.get("sub")
    if not subject:
        raise AccessTokenError("missing_subject")
    return str(subject)


def get_token_ttl_seconds(token: str, default_ttl_seconds: int | None = None) -> int:
    default_ttl = default_ttl_seconds or settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    try:
        payload = decode_access_token(token)
    except AccessTokenError:
        return default_ttl

    raw_exp = payload.get("exp")
    if raw_exp is None:
        return default_ttl

    try:
        exp_ts = float(raw_exp)
    except (TypeError, ValueError):
        return default_ttl

    now_ts = datetime.now(timezone.utc).timestamp()
    ttl = int(exp_ts - now_ts)
    return max(ttl, 1)
