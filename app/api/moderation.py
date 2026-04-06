from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin_user
from app.db.base import get_db
from app.db.models import User
from app.db.schemas import ModerationSettingResponse, ModerationSettingUpdate
from app.services.moderation_admin import approve_item as approve_item_service
from app.services.moderation_admin import enqueue_item as enqueue_item_service
from app.services.moderation_admin import get_setting as get_setting_service
from app.services.moderation_admin import reject_item as reject_item_service
from app.services.moderation_admin import update_setting as update_setting_service

router = APIRouter(prefix="/admin/moderation", tags=["Admin/Moderation"])


@router.get("/setting", response_model=ModerationSettingResponse)
async def get_setting(db: AsyncSession = Depends(get_db), _admin: User = Depends(get_current_admin_user)):
    return await get_setting_service(db=db)


@router.put("/setting", response_model=ModerationSettingResponse)
async def set_setting(
    payload: ModerationSettingUpdate,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await update_setting_service(payload=payload, db=db)


@router.post("/enqueue/{item_id}")
async def enqueue_item(item_id: int, db: AsyncSession = Depends(get_db), _admin: User = Depends(get_current_admin_user)):
    return await enqueue_item_service(item_id=item_id, db=db)


@router.post("/approve/{item_id}")
async def approve_item(item_id: int, db: AsyncSession = Depends(get_db), _admin: User = Depends(get_current_admin_user)):
    return await approve_item_service(item_id=item_id, db=db)


@router.post("/reject/{item_id}")
async def reject_item(
    item_id: int,
    reason: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await reject_item_service(item_id=item_id, reason=reason, db=db)
