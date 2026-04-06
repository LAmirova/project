from __future__ import annotations

import logging
import os
import re
import uuid
from datetime import datetime as _dt
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, UploadFile
from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import Item, ItemPhotoType, ItemStatus, PassportData, User
from app.db.models_deals import Deal, DealRating, DealStatus
from app.db.schemas import (
    PublicUserDealsStats,
    PublicUserItemLite,
    PublicUserProfileResponse,
    PublicUserRatingStats,
    SafeAuthor,
    UserProfileResponse,
    UserReviewResponse,
)

logger = logging.getLogger(__name__)

PASSPORT_UPLOADS_DIR = os.path.join("uploads", "passport")
AVATAR_UPLOADS_DIR = os.path.join("uploads", "avatars")
MAX_IMAGE_BYTES = 15 * 1024 * 1024  # 15 MiB
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}
ALLOWED_AVATAR_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

os.makedirs(PASSPORT_UPLOADS_DIR, exist_ok=True)
os.makedirs(AVATAR_UPLOADS_DIR, exist_ok=True)

SYNONYMS = {
    "series": ["series", "serial", "series_number", "серия", "Серия", "passport_series", "ser"],
    "number": ["number", "num", "passport_number", "номер", "Номер", "no"],
    "series_number_combo": ["Licence_number", "license_number", "licence_number", "SeriesNumber"],
    "last_name": ["Last_name_ru", "last_name", "surname", "Фамилия", "фамилия", "family_name"],
    "first_name": ["First_name_ru", "first_name", "given_name", "Имя", "имя"],
    "middle_name": ["Middle_name_ru", "middle_name", "patronymic", "Отчество", "отчество"],
    "birth_date": ["Birth_date", "birth_date", "dob", "Дата рождения", "Дата_рождения"],
    "birth_place": ["Birth_place_ru", "birth_place", "pob", "Место рождения", "Место_рождения"],
    "gender": ["Sex_ru", "gender", "sex", "Пол", "пол"],
    "issue_date": ["Issue_date", "issue_date", "Дата выдачи", "Дата_выдачи"],
    "issue_authority": [
        "Issue_organization_ru",
        "Issue_organisation_ru",
        "issue_authority",
        "Кем выдан",
        "Кем_выдан",
    ],
    "division_code": [
        "Issue_organisation_code",
        "division_code",
        "division_code",
        "Код подразделения",
        "Код_подразделения",
    ],
}


def safe_display_name(user: User) -> str:
    passport_data = getattr(user, "passport_data", None)
    first = (getattr(passport_data, "first_name", None) or "").strip() if passport_data else ""
    middle = (getattr(passport_data, "middle_name", None) or "").strip() if passport_data else ""
    if first and middle:
        return f"{first} {middle}".strip()
    if first:
        return first
    return "Пользователь"



def pick_item_cover(item: Item) -> Optional[str]:
    photos = getattr(item, "photos", None) or []
    if not photos:
        return None
    main = next((photo for photo in photos if getattr(photo, "is_main", False)), None)
    if main is not None:
        return getattr(main, "path", None)
    card = next((photo for photo in photos if getattr(photo, "type", None) == ItemPhotoType.CARD), None)
    if card is not None:
        return getattr(card, "path", None)
    return getattr(photos[0], "path", None)


async def get_user_with_passport(db: AsyncSession, user_id: int) -> User:
    result = await db.execute(
        select(User)
        .options(selectinload(User.passport_data))
        .where(User.id == user_id)
    )
    user = result.scalars().first()
    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    return user


async def build_user_profile_response(db: AsyncSession, user_id: int) -> UserProfileResponse:
    user = await get_user_with_passport(db, user_id)
    return UserProfileResponse.model_validate(user, from_attributes=True)


async def _read_image_upload(upload: UploadFile) -> bytes:
    if not upload.content_type or not upload.content_type.startswith("image/"):
        raise HTTPException(status_code=415, detail="Ожидается изображение (image/*)")
    try:
        raw = await upload.read()
    except Exception as exc:  # pragma: no cover - defensive
        logger.exception("Cannot read uploaded file: %s", exc)
        raise HTTPException(status_code=400, detail="Не удалось прочитать файл")
    if not raw:
        raise HTTPException(status_code=400, detail="Файл пустой")
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Файл слишком большой")
    return raw



def _save_bytes(raw: bytes, filename: str | None, upload_dir: str, public_prefix: str, allowed_exts: set[str]) -> str:
    ext = os.path.splitext(filename or "")[1].lower() or ".jpg"
    if ext not in allowed_exts:
        ext = ".jpg"
    fname = f"{uuid.uuid4().hex}{ext}"
    fs_path = os.path.join(upload_dir, fname)
    try:
        with open(fs_path, "wb") as file_obj:
            file_obj.write(raw)
    except Exception as exc:  # pragma: no cover - defensive
        logger.exception("Save upload failed: %s", exc)
        raise HTTPException(status_code=500, detail="Не удалось сохранить файл")
    return f"{public_prefix}/{fname}"


async def store_avatar_and_build_profile(
    db: AsyncSession,
    current_user: User,
    avatar: UploadFile,
) -> UserProfileResponse:
    raw = await _read_image_upload(avatar)
    public_path = _save_bytes(
        raw=raw,
        filename=avatar.filename,
        upload_dir=AVATAR_UPLOADS_DIR,
        public_prefix="uploads/avatars",
        allowed_exts=ALLOWED_AVATAR_EXTENSIONS,
    )
    user = await get_user_with_passport(db, current_user.id)
    user.avatar_path = public_path
    await db.commit()
    return await build_user_profile_response(db, current_user.id)


async def build_public_deals_stats(db: AsyncSession, user_id: int) -> PublicUserDealsStats:
    completed_owner = await db.execute(
        select(func.count(Deal.id)).where(
            and_(Deal.owner_id == user_id, Deal.status == DealStatus.COMPLETED)
        )
    )
    completed_renter = await db.execute(
        select(func.count(Deal.id)).where(
            and_(Deal.renter_id == user_id, Deal.status == DealStatus.COMPLETED)
        )
    )
    return PublicUserDealsStats(
        completed_as_owner=int(completed_owner.scalar() or 0),
        completed_as_renter=int(completed_renter.scalar() or 0),
    )


async def build_public_rating_stats(db: AsyncSession, user_id: int) -> PublicUserRatingStats:
    result = await db.execute(
        select(func.avg(DealRating.stars), func.count(DealRating.id))
        .where(DealRating.to_user_id == user_id)
    )
    avg_stars, count = result.one()
    return PublicUserRatingStats(
        avg=float(avg_stars) if avg_stars is not None else None,
        count=int(count or 0),
    )


async def list_public_user_items(
    db: AsyncSession,
    user_id: int,
    status: str = "active",
    limit: int = 60,
) -> List[PublicUserItemLite]:
    item_status = ItemStatus.PUBLISHED if status == "active" else ItemStatus.ARCHIVED
    result = await db.execute(
        select(Item)
        .options(selectinload(Item.photos))
        .where(and_(Item.owner_id == user_id, Item.status == item_status))
        .order_by(Item.updated_at.desc())
        .limit(limit)
    )
    items = result.scalars().all()
    return [
        PublicUserItemLite(
            id=item.id,
            title=item.title,
            cover_path=pick_item_cover(item),
            price_hour=item.price_hour,
            price_day=item.price_day,
            price_month=item.price_month,
        )
        for item in items
    ]


async def build_public_profile_response(db: AsyncSession, user_id: int) -> PublicUserProfileResponse:
    user = await get_user_with_passport(db, user_id)
    rating = await build_public_rating_stats(db, user_id)
    deals = await build_public_deals_stats(db, user_id)
    items_active = await list_public_user_items(db, user_id, status="active", limit=24)
    return PublicUserProfileResponse(
        id=user.id,
        display_name=safe_display_name(user),
        avatar_path=getattr(user, "avatar_path", None),
        created_at=user.created_at,
        rating=rating,
        deals=deals,
        items_active=items_active,
    )


async def list_user_reviews_response(
    db: AsyncSession,
    user_id: int,
    limit: int,
    offset: int,
) -> List[UserReviewResponse]:
    result = await db.execute(
        select(DealRating, User, PassportData)
        .join(User, User.id == DealRating.from_user_id)
        .outerjoin(PassportData, PassportData.user_id == User.id)
        .where(DealRating.to_user_id == user_id)
        .order_by(DealRating.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    rows = result.all()

    out: List[UserReviewResponse] = []
    for rating, author, passport_data in rows:
        setattr(author, "passport_data", passport_data)
        out.append(
            UserReviewResponse(
                id=rating.id,
                deal_id=rating.deal_id,
                stars=rating.stars,
                comment=rating.comment,
                created_at=rating.created_at,
                author=SafeAuthor(
                    id=author.id,
                    display_name=safe_display_name(author),
                    avatar_path=getattr(author, "avatar_path", None),
                ),
            )
        )
    return out


async def get_passport_model(db: AsyncSession, user_id: int) -> PassportData | None:
    result = await db.execute(select(PassportData).where(PassportData.user_id == user_id))
    return result.scalars().first()


async def get_or_create_passport_model(db: AsyncSession, user_id: int) -> PassportData:
    passport = await get_passport_model(db, user_id)
    if passport:
        return passport
    passport = PassportData(user_id=user_id)
    db.add(passport)
    await db.flush()
    return passport


async def save_passport_photo(db: AsyncSession, user_id: int, photo: UploadFile) -> PassportData:
    raw = await _read_image_upload(photo)
    public_path = _save_bytes(
        raw=raw,
        filename=photo.filename,
        upload_dir=PASSPORT_UPLOADS_DIR,
        public_prefix="uploads/passport",
        allowed_exts=ALLOWED_IMAGE_EXTENSIONS,
    )
    passport = await get_or_create_passport_model(db, user_id)
    if hasattr(passport, "photo_front"):
        setattr(passport, "photo_front", public_path)
    await db.commit()
    return passport


async def apply_passport_updates(
    db: AsyncSession,
    user_id: int,
    updates: Dict[str, Any],
) -> PassportData:
    passport = await get_or_create_passport_model(db, user_id)
    clean_updates = dict(updates)
    if "birth_date" in clean_updates and clean_updates["birth_date"]:
        clean_updates["birth_date"] = iso_date(clean_updates["birth_date"])
    if "issue_date" in clean_updates and clean_updates["issue_date"]:
        clean_updates["issue_date"] = iso_date(clean_updates["issue_date"])
    for field_name, value in clean_updates.items():
        setattr(passport, field_name, value)
    await db.commit()
    return passport


async def clear_passport(db: AsyncSession, user_id: int) -> None:
    passport = await get_passport_model(db, user_id)
    if not passport:
        return
    for field_name in (
        "series_number",
        "last_name",
        "first_name",
        "middle_name",
        "birth_date",
        "birth_place",
        "gender",
        "issue_date",
        "issue_authority",
        "division_code",
    ):
        setattr(passport, field_name, None)
    for meta_field in ("meta_json", "extra_json", "raw_ocr_json"):
        if hasattr(passport, meta_field):
            try:
                setattr(passport, meta_field, None)
            except Exception:  # pragma: no cover - defensive
                pass
    await db.commit()



def first_non_empty(data: Dict[str, Any], *keys: str) -> Optional[str]:
    for key in keys:
        value = data.get(key)
        if value is None or value == "":
            continue
        if isinstance(value, (list, tuple)) and value:
            value = value[0]
        if isinstance(value, (int, float)):
            value = str(value)
        value = str(value).strip()
        if value:
            return value
    return None



def pick_ocr_field(data: Dict[str, Any], field: str) -> Optional[str]:
    for key in SYNONYMS.get(field, []):
        value = first_non_empty(data, key)
        if value:
            return value
    return None



def iso_date(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    normalized = value.strip().replace(" ", "").replace(",", ".")
    for fmt in ("%d.%m.%Y", "%Y-%m-%d"):
        try:
            return _dt.strptime(normalized, fmt).date().isoformat()
        except Exception:
            pass
    if normalized.isdigit() and len(normalized) == 8:
        try:
            return _dt.strptime(normalized, "%d%m%Y").date().isoformat()
        except Exception:
            pass
    return value



def normalize_gender(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    raw = value.strip().lower()
    if raw in ("м", "муж", "муж.", "male", "m"):
        return "M"
    if raw in ("ж", "жен", "жен.", "female", "f"):
        return "F"
    return value or None



def normalize_series_number(series: Optional[str], number: Optional[str], combo: Optional[str]) -> Optional[str]:
    if series and number:
        series_digits = re.sub(r"\D", "", series)[:4].zfill(4)
        number_digits = re.sub(r"\D", "", number)[:6].zfill(6)
        if series_digits and number_digits:
            return f"{series_digits} {number_digits}"
    digits = re.sub(r"\D", "", combo or "")
    if len(digits) >= 10:
        return f"{digits[:4]} {digits[4:10]}"
    if len(digits) == 9:
        return f"{digits[:4]} {digits[4:].zfill(6)}"
    if len(digits) == 6 and series:
        series_digits = re.sub(r"\D", "", series)[:4].zfill(4)
        return f"{series_digits} {digits}"
    combo_clean = " ".join([part for part in [series, number] if part])
    return combo or (combo_clean if combo_clean else None)


async def upload_passport_with_ocr(
    db: AsyncSession,
    user_id: int,
    passport_main_page: UploadFile,
    ocr_service: Any,
) -> UserProfileResponse:
    raw = await _read_image_upload(passport_main_page)
    public_path = _save_bytes(
        raw=raw,
        filename=passport_main_page.filename,
        upload_dir=PASSPORT_UPLOADS_DIR,
        public_prefix="uploads/passport",
        allowed_exts=ALLOWED_IMAGE_EXTENSIONS,
    )
    try:
        result = await ocr_service.ocr_passport_main(raw)
    except Exception as exc:
        logger.exception("Passport OCR failed: %s", exc)
        raise HTTPException(status_code=400, detail=f"OCR error: {exc}")

    data = (result or {}).get("ocr") or {}
    doctype = (result or {}).get("doctype") or "unknown"

    passport = await get_or_create_passport_model(db, user_id)
    if hasattr(passport, "photo_front"):
        setattr(passport, "photo_front", public_path)

    passport.series_number = normalize_series_number(
        pick_ocr_field(data, "series"),
        pick_ocr_field(data, "number"),
        pick_ocr_field(data, "series_number_combo"),
    )
    passport.last_name = pick_ocr_field(data, "last_name")
    passport.first_name = pick_ocr_field(data, "first_name")
    passport.middle_name = pick_ocr_field(data, "middle_name")
    passport.birth_date = iso_date(pick_ocr_field(data, "birth_date"))
    passport.birth_place = pick_ocr_field(data, "birth_place")
    passport.gender = normalize_gender(pick_ocr_field(data, "gender"))
    passport.issue_date = iso_date(pick_ocr_field(data, "issue_date"))
    passport.issue_authority = pick_ocr_field(data, "issue_authority")
    passport.division_code = pick_ocr_field(data, "division_code")

    for meta_field in ("meta_json", "extra_json", "raw_ocr_json"):
        if hasattr(passport, meta_field):
            try:
                setattr(passport, meta_field, {"doctype": doctype, "ocr_raw": data})
                break
            except Exception:  # pragma: no cover - defensive
                pass

    await db.commit()
    return await build_user_profile_response(db, user_id)
