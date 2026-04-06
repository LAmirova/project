from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Item, ModerationQueue, ModerationSetting, ModerationStatus
from app.db.schemas import ModerationSettingResponse, ModerationSettingUpdate

FORCED_MODERATION_MODE = "manual"


async def _get_or_create_setting(db: AsyncSession) -> ModerationSetting:
    result = await db.execute(select(ModerationSetting).limit(1))
    setting = result.scalars().first()
    if not setting:
        setting = ModerationSetting(moderation_mode=FORCED_MODERATION_MODE)
        db.add(setting)
    elif setting.moderation_mode != FORCED_MODERATION_MODE:
        setting.moderation_mode = FORCED_MODERATION_MODE
    await db.flush()
    return setting


async def get_setting(db: AsyncSession) -> ModerationSettingResponse:
    await _get_or_create_setting(db)
    return ModerationSettingResponse(moderation_mode=FORCED_MODERATION_MODE)


async def update_setting(payload: ModerationSettingUpdate, db: AsyncSession) -> ModerationSettingResponse:
    del payload
    await _get_or_create_setting(db)
    return ModerationSettingResponse(moderation_mode=FORCED_MODERATION_MODE)


async def _load_item_or_404(db: AsyncSession, item_id: int) -> Item:
    item = await db.get(Item, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Объявление не найдено")
    return item


async def _get_or_create_queue(db: AsyncSession, item_id: int) -> ModerationQueue:
    result = await db.execute(select(ModerationQueue).where(ModerationQueue.item_id == item_id))
    queue_entry = result.scalars().first()
    if not queue_entry:
        queue_entry = ModerationQueue(item_id=item_id, status=ModerationStatus.PENDING)
        db.add(queue_entry)
    return queue_entry


async def enqueue_item(item_id: int, db: AsyncSession) -> dict[str, str]:
    await _load_item_or_404(db, item_id)
    queue_entry = await _get_or_create_queue(db, item_id)
    queue_entry.status = ModerationStatus.PENDING
    queue_entry.assigned_at = None
    queue_entry.moderated_at = None
    queue_entry.rejection_reason = None
    await db.flush()
    return {"message": "В очереди"}


async def approve_item(item_id: int, db: AsyncSession) -> dict[str, str]:
    item = await _load_item_or_404(db, item_id)
    item.status = item.status.__class__.PUBLISHED  # type: ignore[attr-defined]
    item.moderation_status = ModerationStatus.APPROVED

    result = await db.execute(select(ModerationQueue).where(ModerationQueue.item_id == item_id))
    queue_entry = result.scalars().first()
    if queue_entry:
        queue_entry.status = ModerationStatus.APPROVED
        queue_entry.moderated_at = datetime.utcnow()
        queue_entry.rejection_reason = None

    await db.flush()
    return {"message": "Одобрено"}


async def reject_item(item_id: int, reason: Optional[str], db: AsyncSession) -> dict[str, str]:
    normalized_reason = (reason or "").strip()
    if not normalized_reason:
        raise HTTPException(status_code=422, detail="Требуется указать причину отклонения")

    item = await _load_item_or_404(db, item_id)
    item.moderation_status = ModerationStatus.REJECTED
    item.rejection_reason = normalized_reason

    result = await db.execute(select(ModerationQueue).where(ModerationQueue.item_id == item_id))
    queue_entry = result.scalars().first()
    if queue_entry:
        queue_entry.status = ModerationStatus.REJECTED
        queue_entry.moderated_at = datetime.utcnow()
        queue_entry.rejection_reason = normalized_reason

    await db.flush()
    return {"message": "Отклонено"}
