from __future__ import annotations

import logging
from typing import Any, Dict, Optional

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class AIModerationService:
    def __init__(self) -> None:
        self.api_key = settings.AI_MODERATION_API_KEY
        self.url_cls = settings.AI_MODERATION_API_URL_GPT4O
        self.url_create = settings.AI_MODERATION_API_URL_DEEPSEEK
        if not self.api_key:
            logger.warning("AI moderation API key not set — AI features disabled")

    def _headers(self) -> Dict[str, str]:
        return {"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"}

    async def classify_item(self, item_payload: Dict[str, Any]) -> Dict[str, Any]:
        """Send item to classification model (gpt-4o-mini endpoint).
        item_payload may include {id, title, description, tags, price_*}.
        """
        if not self.api_key:
            raise RuntimeError("AI moderation API key missing")
        async with httpx.AsyncClient(timeout=20.0) as client:
            r = await client.post(self.url_cls, headers=self._headers(), json=item_payload)
            r.raise_for_status()
            return r.json()

    async def create_categories(self, text_payload: Dict[str, Any]) -> Dict[str, Any]:
        """Send text to deepseek-v3 to propose categories/subcategories."""
        if not self.api_key:
            raise RuntimeError("AI moderation API key missing")
        async with httpx.AsyncClient(timeout=20.0) as client:
            r = await client.post(self.url_create, headers=self._headers(), json=text_payload)
            r.raise_for_status()
            return r.json()


ai_service = AIModerationService()
