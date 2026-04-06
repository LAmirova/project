from __future__ import annotations

from datetime import datetime
from typing import Annotated, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user
from app.db.base import get_db
from app.db.models import ItemPhoto, ItemPhotoType, ItemStatus, User
from app.db.schemas import (
    ItemAvailabilityUpdate,
    ItemCreate,
    ItemResponse,
    ItemReviewResponse,
    ItemUpdate,
    PhotoResponse,
    PublicItemRatingStats,
)
from app.services.item_catalog import ItemCatalogService

router = APIRouter(prefix="/items", tags=["Items"])


class ItemUnavailabilityCreate(BaseModel):
    blocked_from: datetime = Field(..., description="Начало блокировки (ISO)")
    blocked_to: datetime = Field(..., description="Конец блокировки (ISO)")
    reason: str | None = Field(None, max_length=255)


@router.get("")
async def list_items(
    q: Optional[str] = Query(None, description="Поиск по заголовку"),
    city: Optional[str] = Query(None, description="Фильтр по городу (по подстроке в address)"),
    lat: Optional[float] = Query(None, description="Широта пользователя (WGS84)"),
    lon: Optional[float] = Query(None, description="Долгота пользователя (WGS84)"),
    radius_km: Optional[float] = Query(None, ge=0.1, le=1000, description="Радиус отбора, км"),
    sort: str = Query(
        "recent",
        pattern="^(recent|distance|price_asc|price_desc)$",
        description="Сортировка: recent|distance|price_asc|price_desc",
    ),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    return await ItemCatalogService.list_items_payload(
        db,
        q=q,
        city=city,
        lat=lat,
        lon=lon,
        radius_km=radius_km,
        sort=sort,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=ItemResponse)
async def create_item(
    payload: Annotated[ItemCreate, Depends(ItemCreate.as_form)],
    card_photos: List[UploadFile] = File(...),
    detail_photos: Optional[List[UploadFile]] = File(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await ItemCatalogService.create_item_record(
        db,
        payload=payload,
        card_photos=card_photos,
        detail_photos=detail_photos,
        current_user=current_user,
    )


@router.get("/{item_id}", response_model=ItemResponse)
async def get_item(item_id: int, db: AsyncSession = Depends(get_db)):
    item = await ItemCatalogService.get_item_or_404(db, item_id)
    return await ItemCatalogService.refresh_item_relations(db, item)


@router.put("/{item_id}", response_model=ItemResponse)
async def update_item(
    item_id: int,
    payload: ItemUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    item = await ItemCatalogService.get_item_or_404(db, item_id)
    if not ItemCatalogService.is_owner_or_admin(current_user, item):
        raise HTTPException(status_code=403, detail="Нет прав")
    return await ItemCatalogService.update_item_record(
        db,
        item=item,
        payload=payload.model_dump(exclude_unset=True),
    )


@router.patch("/{item_id}/availability")
async def update_availability(
    item_id: int,
    payload: ItemAvailabilityUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    item = await ItemCatalogService.get_item_or_404(db, item_id)
    if not ItemCatalogService.is_owner_or_admin(current_user, item):
        raise HTTPException(status_code=403, detail="Нет прав")
    item.availability_status = payload.availability_status
    item.updated_at = datetime.utcnow()
    await db.commit()
    return {"message": "ok"}


@router.get("/{item_id}/rating-stats", response_model=PublicItemRatingStats)
async def get_item_rating_stats(
    item_id: int,
    db: AsyncSession = Depends(get_db),
):
    return await ItemCatalogService.build_item_rating_stats(db, item_id)


@router.get("/{item_id}/reviews", response_model=List[ItemReviewResponse])
async def list_item_reviews(
    item_id: int,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    return await ItemCatalogService.list_item_reviews(db, item_id, limit=limit, offset=offset)


@router.post("/{item_id}/photos", response_model=PhotoResponse)
async def upload_photo(
    item_id: int,
    file: UploadFile = File(...),
    type: ItemPhotoType = Form(...),
    is_main: bool = Form(False),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    item = await ItemCatalogService.get_item_or_404(db, item_id)
    if not ItemCatalogService.is_owner_or_admin(current_user, item):
        raise HTTPException(status_code=403, detail="Нет прав")
    return await ItemCatalogService.upload_item_photo(
        db,
        item=item,
        file=file,
        photo_type=type,
        is_main=is_main,
    )


@router.delete("/{item_id}/photos/{photo_id}")
async def delete_photo(
    item_id: int,
    photo_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    item = await ItemCatalogService.get_item_or_404(db, item_id)
    if not ItemCatalogService.is_owner_or_admin(current_user, item):
        raise HTTPException(status_code=403, detail="Нет прав")
    photo = await db.get(ItemPhoto, photo_id)
    if not photo or photo.item_id != item_id:
        raise HTTPException(status_code=404, detail="Фото не найдено")
    await db.delete(photo)
    await db.commit()
    return {"message": "Удалено"}


@router.post("/{item_id}/contact-owner")
async def contact_owner(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    item = await ItemCatalogService.get_item_or_404(db, item_id)
    if item.owner_id == current_user.id:
        raise HTTPException(status_code=400, detail="Нельзя писать самому себе")
    chat_id = await ItemCatalogService.get_or_create_private_chat_for_item(db, item, current_user)
    await db.commit()
    return {"chat_id": chat_id}


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    item = await ItemCatalogService.get_item_or_404(db, item_id)
    if item.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Удалять может только владелец")
    await ItemCatalogService.delete_item_record(db, item=item)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{item_id}/availability")
async def get_item_availability(
    item_id: int,
    granularity: str = Query("day", description="day|hour"),
    date: str | None = Query(None, description="YYYY-MM-DD (обязательно для granularity=hour)"),
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_active_user),
):
    return await ItemCatalogService.get_item_availability_payload(
        db,
        item_id=item_id,
        granularity=granularity,
        date=date,
    )


@router.get("/{item_id}/availability/check")
async def check_item_availability(
    item_id: int,
    start_at: str = Query(..., description="ISO 8601 datetime (например 2026-01-21T10:00:00+07:00)"),
    end_at: str = Query(..., description="ISO 8601 datetime (например 2026-01-21T20:00:00+07:00)"),
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_active_user),
):
    return await ItemCatalogService.check_item_availability_payload(
        db,
        item_id=item_id,
        start_at=start_at,
        end_at=end_at,
    )


@router.get("/{item_id}/unavailability")
async def list_item_unavailability(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    item = await ItemCatalogService.get_item_or_404(db, item_id)
    if not ItemCatalogService.is_owner_or_admin(current_user, item):
        raise HTTPException(status_code=403, detail="Нет прав")
    return await ItemCatalogService.list_item_unavailability_payload(db, item_id=item_id)


@router.post("/{item_id}/unavailability")
async def create_item_unavailability(
    item_id: int,
    payload: ItemUnavailabilityCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    item = await ItemCatalogService.get_item_or_404(db, item_id)
    if not ItemCatalogService.is_owner_or_admin(current_user, item):
        raise HTTPException(status_code=403, detail="Нет прав")
    return await ItemCatalogService.create_item_unavailability_payload(
        db,
        item=item,
        blocked_from=payload.blocked_from,
        blocked_to=payload.blocked_to,
        reason=payload.reason,
    )


@router.delete("/{item_id}/unavailability/{block_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item_unavailability(
    item_id: int,
    block_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    item = await ItemCatalogService.get_item_or_404(db, item_id)
    if not ItemCatalogService.is_owner_or_admin(current_user, item):
        raise HTTPException(status_code=403, detail="Нет прав")
    await ItemCatalogService.delete_unavailability_block(db, item_id=item_id, block_id=block_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
