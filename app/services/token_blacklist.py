from __future__ import annotations

import logging
from typing import Any

from app.core.config import get_settings
from app.services.access_tokens import get_token_ttl_seconds

logger = logging.getLogger(__name__)
settings = get_settings()

try:
    import redis.asyncio as redis
except Exception:  # pragma: no cover - graceful fallback when redis package is absent
    redis = None

_redis_client: Any | None = None


def _blacklist_key(token: str) -> str:
    return f"blacklist:{token}"


async def get_redis_client() -> Any | None:
    global _redis_client
    if _redis_client is not None:
        return _redis_client
    if redis is None or not settings.REDIS_URL:
        return None
    try:
        client = redis.from_url(settings.REDIS_URL, decode_responses=True)
        await client.ping()
        _redis_client = client
    except Exception:
        logger.warning("Redis blacklist backend unavailable", exc_info=True)
        _redis_client = None
    return _redis_client


async def blacklist_token(token: str) -> None:
    client = await get_redis_client()
    if client is None:
        return
    ttl_seconds = get_token_ttl_seconds(token)
    await client.setex(_blacklist_key(token), ttl_seconds, "1")


async def is_token_blacklisted(token: str) -> bool:
    client = await get_redis_client()
    if client is None:
        return False
    return bool(await client.exists(_blacklist_key(token)))


async def close_blacklist_client() -> None:
    global _redis_client
    if _redis_client is not None:
        try:
            await _redis_client.close()
        finally:
            _redis_client = None
