from __future__ import annotations

from typing import Any, Dict, Optional

from app.db.models_deals import Deal
from app.services.realtime import publish_event


def deal_status_str(deal: Deal) -> str:
    return deal.status.value if hasattr(deal.status, "value") else str(deal.status)


async def notify_deal_updated(deal: Deal, extra: Optional[Dict[str, Any]] = None) -> None:
    payload: Dict[str, Any] = {
        "type": "deal_updated",
        "deal_id": deal.id,
        "chat_id": deal.chat_id,
        "status": deal_status_str(deal),
    }
    if extra:
        payload.update(extra)
    await publish_event(payload)


async def notify_deal_settlement_updated(deal: Deal, extra: Optional[Dict[str, Any]] = None) -> None:
    payload: Dict[str, Any] = {
        "type": "deal_settlement_updated",
        "deal_id": deal.id,
        "chat_id": deal.chat_id,
        "status": deal_status_str(deal),
    }
    if extra:
        payload.update(extra)
    await publish_event(payload)
