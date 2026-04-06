from __future__ import annotations

from typing import Any, Dict

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Item, ModerationQueue, ModerationStatus
from app.services.ai_service import ai_service


def item_to_payload(item: Item) -> Dict[str, Any]:
    return {
        "id": item.id,
        "title": item.title,
        "description": item.description,
        "tags": item.tags,
        "price_hour": item.price_hour,
        "price_day": item.price_day,
        "price_month": item.price_month,
        "address": item.address,
    }


async def _load_item_or_404(db: AsyncSession, item_id: int) -> Item:
    item = await db.get(Item, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Объявление не найдено")
    return item


async def _get_or_create_queue(db: AsyncSession, item_id: int) -> ModerationQueue:
    result = await db.execute(select(ModerationQueue).where(ModerationQueue.item_id == item_id))
    queue_entry = result.scalars().first()
    if not queue_entry:
        queue_entry = ModerationQueue(item_id=item_id, status=ModerationStatus.AI_PENDING_CLASSIFICATION)
        db.add(queue_entry)
    return queue_entry


async def classify_item(item_id: int, db: AsyncSession) -> dict[str, object]:
    item = await _load_item_or_404(db, item_id)
    queue_entry = await _get_or_create_queue(db, item_id)
    queue_entry.status = ModerationStatus.AI_PENDING_CLASSIFICATION

    try:
        result = await ai_service.classify_item(item_to_payload(item))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AI classification error: {exc}") from exc

    decision = (result or {}).get("decision") or (result or {}).get("output")
    if isinstance(decision, str):
        normalized = decision.lower()
        if "approve" in normalized or "ok" in normalized or "апрув" in normalized:
            item.moderation_status = ModerationStatus.AI_APPROVED
            queue_entry.status = ModerationStatus.AI_APPROVED
        elif "reject" in normalized or "ban" in normalized or "отклон" in normalized:
            item.moderation_status = ModerationStatus.AI_REJECTED
            queue_entry.status = ModerationStatus.AI_REJECTED
        else:
            queue_entry.status = ModerationStatus.PENDING
    else:
        queue_entry.status = ModerationStatus.PENDING

    await db.flush()
    return {"message": "AI processed", "result": result}


async def propose_categories(item_id: int, db: AsyncSession) -> dict[str, object]:
    item = await _load_item_or_404(db, item_id)
    try:
        result = await ai_service.create_categories({
            "id": item.id,
            "text": f"{item.title}\n\n{item.description}",
        })
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AI create categories error: {exc}") from exc

    return {"result": result}
