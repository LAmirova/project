from __future__ import annotations

from datetime import datetime as _dt
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from pydantic import BaseModel, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user
from app.db.base import get_db
from app.db.models import User
from app.db.schemas import (
    PublicUserDealsStats,
    PublicUserItemLite,
    PublicUserProfileResponse,
    UserProfileResponse,
    UserReviewResponse,
)
from app.services.user_profiles import (
    MAX_IMAGE_BYTES,
    apply_passport_updates,
    build_public_deals_stats,
    build_public_profile_response,
    build_user_profile_response,
    clear_passport,
    get_passport_model,
    list_public_user_items,
    list_user_reviews_response,
    save_passport_photo,
    store_avatar_and_build_profile,
    upload_passport_with_ocr,
)

router = APIRouter()


class PassportResponse(BaseModel):
    series_number: Optional[str] = None
    last_name: Optional[str] = None
    first_name: Optional[str] = None
    middle_name: Optional[str] = None
    birth_date: Optional[str] = None
    birth_place: Optional[str] = None
    gender: Optional[str] = None
    issue_date: Optional[str] = None
    issue_authority: Optional[str] = None
    division_code: Optional[str] = None
    photo_front: Optional[str] = None

    class Config:
        from_attributes = True


class PassportUpdateIn(BaseModel):
    series_number: Optional[str] = None
    last_name: Optional[str] = None
    first_name: Optional[str] = None
    middle_name: Optional[str] = None
    birth_date: Optional[str] = None
    birth_place: Optional[str] = None
    gender: Optional[str] = None
    issue_date: Optional[str] = None
    issue_authority: Optional[str] = None
    division_code: Optional[str] = None

    @field_validator("birth_date", "issue_date")
    @classmethod
    def _norm_date(cls, value: Optional[str]) -> Optional[str]:
        if not value:
            return value
        normalized = value.strip()
        for fmt in ("%Y-%m-%d", "%d.%m.%Y"):
            try:
                return _dt.strptime(normalized, fmt).date().isoformat()
            except Exception:
                pass
        return normalized


@router.get("/me", response_model=UserProfileResponse)
async def get_me(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await build_user_profile_response(db, current_user.id)


@router.post("/me/avatar", response_model=UserProfileResponse)
async def upload_my_avatar(
    avatar: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await store_avatar_and_build_profile(db, current_user, avatar)


@router.get("/{user_id}/public", response_model=PublicUserProfileResponse)
async def get_public_profile(
    user_id: int,
    db: AsyncSession = Depends(get_db),
):
    return await build_public_profile_response(db, user_id)


@router.get("/{user_id}/items", response_model=List[PublicUserItemLite])
async def list_user_items_public(
    user_id: int,
    status: str = Query("active", pattern=r"^(active|archived)$"),
    db: AsyncSession = Depends(get_db),
):
    return await list_public_user_items(db, user_id, status=status)


@router.get("/{user_id}/deal-stats", response_model=PublicUserDealsStats)
async def user_deal_stats(
    user_id: int,
    db: AsyncSession = Depends(get_db),
):
    return await build_public_deals_stats(db, user_id)


@router.get("/me/reviews", response_model=List[UserReviewResponse])
async def list_my_reviews(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await list_user_reviews_response(db, current_user.id, limit=limit, offset=offset)


@router.get("/{user_id}/reviews", response_model=List[UserReviewResponse])
async def list_user_reviews(
    user_id: int,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    return await list_user_reviews_response(db, user_id, limit=limit, offset=offset)


@router.get("/users/{user_id}/public", response_model=PublicUserProfileResponse)
async def get_public_profile_users_prefix(
    user_id: int,
    db: AsyncSession = Depends(get_db),
):
    return await build_public_profile_response(db, user_id)


@router.get("/users/{user_id}/items", response_model=List[PublicUserItemLite])
async def list_user_items_public_users_prefix(
    user_id: int,
    status: str = Query("active", pattern=r"^(active|archived)$"),
    db: AsyncSession = Depends(get_db),
):
    return await list_public_user_items(db, user_id, status=status)


@router.post("/me/upload_passport", response_model=UserProfileResponse)
async def upload_passport_data(
    request: Request,
    passport_main_page: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    ocr_service = getattr(request.app.state, "ocr_service", None)
    if ocr_service is None or not getattr(ocr_service, "enabled", False):
        raise HTTPException(status_code=503, detail="OCR сервис временно недоступен")
    return await upload_passport_with_ocr(db, current_user.id, passport_main_page, ocr_service)


@router.get("/me/passport", response_model=PassportResponse)
async def get_passport(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    passport = await get_passport_model(db, current_user.id)
    if not passport:
        return PassportResponse()
    return PassportResponse.model_validate(passport, from_attributes=True)


@router.put("/me/passport", response_model=PassportResponse)
async def update_passport(
    payload: PassportUpdateIn,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    passport = await apply_passport_updates(db, current_user.id, payload.model_dump(exclude_unset=True))
    return PassportResponse.model_validate(passport, from_attributes=True)


@router.patch("/me/passport", response_model=PassportResponse)
async def patch_passport(
    payload: PassportUpdateIn,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await update_passport(payload, db, current_user)


@router.delete("/me/passport")
async def delete_passport(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    await clear_passport(db, current_user.id)
    return {"ok": True}


@router.post("/me/passport/save", response_model=UserProfileResponse)
async def save_passport_and_return_profile(
    payload: PassportUpdateIn,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    await apply_passport_updates(db, current_user.id, payload.model_dump(exclude_unset=True))
    return await build_user_profile_response(db, current_user.id)


@router.post("/me/passport/photo", response_model=PassportResponse)
async def upload_passport_photo_only(
    photo: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    passport = await save_passport_photo(db, current_user.id, photo)
    return PassportResponse.model_validate(passport, from_attributes=True)
