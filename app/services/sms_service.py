from __future__ import annotations

import logging

from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


async def send_sms(phone: str, code: str) -> bool:
    """Stub SMS sender: log to console; replace with provider integration later.
    In your original code this also notified Telegram moderators —
    интеграции с мессенджерами в проекте больше нет.
    """
    logger.info("[SMS] Test verification code for %s: %s", phone, code)
    return True
