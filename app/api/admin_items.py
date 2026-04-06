from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Body, Depends, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin_user
from app.db.base import get_db
from app.db.models import ItemCondition, ItemStatus, User
from app.db.schemas import ItemResponse
from app.services.admin_items_service import approve_item_for_admin
from app.services.admin_items_service import list_items_for_admin
from app.services.admin_items_service import reject_item_for_admin
from app.services.admin_items_service import set_item_taxonomy

router = APIRouter(prefix="/admin", tags=["Admin"])


class RejectPayload(BaseModel):
    reason: str


@router.get("/items", response_model=list[ItemResponse])
async def admin_list_items(
    search_query: Optional[str] = Query(None),
    section_id: Optional[int] = None,
    category_id: Optional[int] = None,
    subcategory_id: Optional[int] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    condition: Optional[ItemCondition] = None,
    status: Optional[ItemStatus] = None,
    moderation_status: Optional[str] = None,
    tags: Optional[str] = None,
    sort_by: Optional[str] = Query("created_at"),
    order_by: Optional[str] = Query("desc"),
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
    admin=Depends(get_current_admin_user),
):
    del admin
    return await list_items_for_admin(
        db=db,
        search_query=search_query,
        section_id=section_id,
        category_id=category_id,
        subcategory_id=subcategory_id,
        min_price=min_price,
        max_price=max_price,
        condition=condition,
        status=status,
        moderation_status=moderation_status,
        tags=tags,
        sort_by=sort_by,
        order_by=order_by,
        skip=skip,
        limit=limit,
    )


@router.patch("/items/{item_id}/taxonomy")
async def admin_set_taxonomy(
    item_id: int,
    payload: dict = Body(..., example={"section_id": 1, "category_id": 2, "subcategory_id": 3}),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await set_item_taxonomy(
        db=db,
        item_id=item_id,
        section_id=payload.get("section_id"),
        category_id=payload.get("category_id"),
        subcategory_id=payload.get("subcategory_id"),
    )


@router.post("/items/{item_id}/approve")
async def admin_approve_item(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await approve_item_for_admin(db=db, item_id=item_id)


@router.post("/items/{item_id}/reject")
async def admin_reject_item(
    item_id: int,
    payload: RejectPayload = Body(
        ...,
        examples={
            "default": {
                "summary": "Причина обязательна",
                "value": {"reason": "Неполные данные / низкое качество фотографий"},
            }
        },
    ),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await reject_item_for_admin(db=db, item_id=item_id, reason=payload.reason)


@router.post("/moderation/reject/{item_id}")
async def admin_moderation_reject_alias(
    item_id: int,
    payload: RejectPayload = Body(...),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await reject_item_for_admin(db=db, item_id=item_id, reason=payload.reason)
