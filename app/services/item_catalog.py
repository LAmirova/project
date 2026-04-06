from __future__ import annotations

import asyncio
import logging
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from math import asin, cos, radians, sin, sqrt
from typing import Any, Dict, Iterable, List, Optional, Tuple

import httpx
from fastapi import HTTPException, UploadFile, status
from sqlalchemy import and_, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.db.models import (
    Chat,
    ChatParticipant,
    ChatType,
    Item,
    ItemPhoto,
    ItemPhotoType,
    ItemStatus,
    ModerationQueue,
    ModerationStatus,
    PassportData,
    User,
)
from app.db.models_deals import ItemBooking, ItemRating, ItemUnavailability
from app.db.schemas import ItemCreate, ItemResponse, ItemReviewResponse, PublicItemRatingStats, SafeAuthor
from app.services.storage import save_upload

settings = get_settings()
logger = logging.getLogger(__name__)

_GEO_CACHE: Dict[str, Tuple[float, float, Optional[str], float]] = {}
_GEO_TTL_SEC = 7 * 24 * 3600


@dataclass(slots=True)
class AvailabilityWindow:
    start_at: datetime
    end_at: datetime


class ItemCatalogService:
    @staticmethod
    def validate_image_file(upload: UploadFile) -> None:
        if not upload.content_type or not upload.content_type.startswith("image/"):
            raise HTTPException(status_code=415, detail=f"Недопустимый тип файла: {upload.filename}")

    @staticmethod
    def is_owner_or_admin(user: User, item: Item) -> bool:
        return bool(getattr(user, "is_admin", False)) or item.owner_id == user.id

    @staticmethod
    def safe_display_name_from_passport(passport_data: PassportData | None) -> str:
        first = (getattr(passport_data, "first_name", None) or "").strip() if passport_data else ""
        middle = (getattr(passport_data, "middle_name", None) or "").strip() if passport_data else ""
        if first and middle:
            return f"{first} {middle}"
        if first:
            return first
        return "Пользователь"

    @staticmethod
    def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        radius_km = 6371.0
        dlat = radians(lat2 - lat1)
        dlon = radians(lon2 - lon1)
        value = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2) ** 2
        return 2 * radius_km * asin(sqrt(value))

    @staticmethod
    async def geocode_address(address: str) -> Optional[Tuple[float, float, Optional[str]]]:
        now = time.time()
        cached = _GEO_CACHE.get(address)
        if cached and (now - cached[3] < _GEO_TTL_SEC):
            return cached[0], cached[1], cached[2]

        if not settings.YANDEX_GEOCODER_API_KEY or not settings.YANDEX_GEOCODER_URL:
            return None

        params = {
            "apikey": settings.YANDEX_GEOCODER_API_KEY,
            "geocode": address,
            "format": "json",
            "lang": "ru_RU",
            "results": 1,
        }
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                response = await client.get(settings.YANDEX_GEOCODER_URL, params=params)
                response.raise_for_status()
                data = response.json()
            feature = data["response"]["GeoObjectCollection"]["featureMember"][0]["GeoObject"]
            lon, lat = map(float, feature["Point"]["pos"].split())
            components = (
                feature.get("metaDataProperty", {})
                .get("GeocoderMetaData", {})
                .get("Address", {})
                .get("Components", [])
            )
            city = next(
                (c["name"] for c in components if c.get("kind") in ("locality", "area", "province", "district")),
                None,
            )
            _GEO_CACHE[address] = (lat, lon, city, now)
            return lat, lon, city
        except Exception as exc:  # pragma: no cover - external dependency
            logger.warning("Geocode failed for '%s': %s", address, exc)
            return None

    @staticmethod
    async def get_item_or_404(
        db: AsyncSession,
        item_id: int,
        *,
        with_relations: bool = False,
    ) -> Item:
        if with_relations:
            result = await db.execute(
                select(Item)
                .where(Item.id == item_id)
                .options(
                    selectinload(Item.photos),
                    selectinload(Item.section),
                    selectinload(Item.category),
                    selectinload(Item.subcategory),
                )
            )
            item = result.scalars().first()
        else:
            item = await db.get(Item, item_id)
        if not item:
            raise HTTPException(status_code=404, detail="Объявление не найдено")
        return item

    @staticmethod
    async def refresh_item_relations(db: AsyncSession, item: Item) -> Item:
        await db.refresh(item, attribute_names=["photos", "section", "category", "subcategory"])
        return item

    @staticmethod
    def serialize_item(item: Item) -> Dict[str, Any]:
        try:
            payload = ItemResponse.model_validate(item).model_dump()
        except Exception:
            payload = {
                "id": item.id,
                "title": item.title,
                "description": getattr(item, "description", None),
                "address": item.address,
                "price_hour": getattr(item, "price_hour", None),
                "price_day": getattr(item, "price_day", None),
                "price_month": getattr(item, "price_month", None),
                "section": getattr(item, "section", None),
                "category": getattr(item, "category", None),
                "subcategory": getattr(item, "subcategory", None),
                "created_at": item.created_at,
            }
        payload["latitude"] = getattr(item, "latitude", None)
        payload["longitude"] = getattr(item, "longitude", None)
        return payload

    @classmethod
    async def list_items_payload(
        cls,
        db: AsyncSession,
        *,
        q: Optional[str],
        city: Optional[str],
        lat: Optional[float],
        lon: Optional[float],
        radius_km: Optional[float],
        sort: str,
        limit: int,
        offset: int,
    ) -> List[Dict[str, Any]]:
        stmt = (
            select(Item)
            .order_by(desc(Item.created_at))
            .offset(offset)
            .limit(limit)
            .options(
                selectinload(Item.photos),
                selectinload(Item.section),
                selectinload(Item.category),
                selectinload(Item.subcategory),
            )
        )
        if q:
            stmt = stmt.where(Item.title.ilike(f"%{q}%"))
        if city:
            stmt = stmt.where(Item.address.ilike(f"%{city}%"))
        rows = (await db.execute(stmt)).scalars().unique().all()
        items_dump = [cls.serialize_item(item) for item in rows]

        if lat is not None and lon is not None:
            async def resolve_distance(payload: Dict[str, Any]) -> Optional[float]:
                item_lat = payload.get("latitude")
                item_lon = payload.get("longitude")
                if isinstance(item_lat, (int, float)) and isinstance(item_lon, (int, float)):
                    return round(cls.haversine_km(lat, lon, item_lat, item_lon), 2)
                address = (payload.get("address") or "").strip()
                if not address or not settings.YANDEX_GEOCODER_API_KEY:
                    return None
                geo = await cls.geocode_address(address)
                if not geo:
                    return None
                geo_lat, geo_lon, _city = geo
                payload["latitude"] = geo_lat
                payload["longitude"] = geo_lon
                return round(cls.haversine_km(lat, lon, geo_lat, geo_lon), 2)

            distances = await asyncio.gather(*[resolve_distance(item) for item in items_dump], return_exceptions=True)
            for payload, maybe_distance in zip(items_dump, distances):
                distance = None
                if isinstance(maybe_distance, Exception):
                    logger.debug("Distance calc error for %s: %s", payload.get("id"), maybe_distance)
                elif maybe_distance is not None:
                    distance = maybe_distance
                payload["distance_km"] = distance
        else:
            for payload in items_dump:
                payload["distance_km"] = None

        if lat is not None and lon is not None and radius_km is not None:
            items_dump = [item for item in items_dump if item.get("distance_km") is not None and item["distance_km"] <= radius_km]

        def price_key(payload: Dict[str, Any]) -> float:
            price = payload.get("price_day") or payload.get("price_hour") or payload.get("price_month")
            return float(price) if price is not None else 10**12

        if sort == "distance" and lat is not None and lon is not None:
            items_dump.sort(key=lambda item: item["distance_km"] if item.get("distance_km") is not None else 1e9)
        elif sort == "price_asc":
            items_dump.sort(key=price_key)
        elif sort == "price_desc":
            items_dump.sort(key=price_key, reverse=True)
        else:
            items_dump.sort(key=lambda item: item.get("created_at") or datetime.min, reverse=True)
        return items_dump

    @classmethod
    async def create_item_record(
        cls,
        db: AsyncSession,
        *,
        payload: ItemCreate,
        card_photos: List[UploadFile],
        detail_photos: Optional[List[UploadFile]],
        current_user: User,
    ) -> Item:
        if not card_photos:
            raise HTTPException(422, detail="Нужно загрузить 1–5 фото для карточки товара")
        if len(card_photos) > 5:
            raise HTTPException(422, detail="Максимум 5 карточных фото")
        if detail_photos and len(detail_photos) > 8:
            raise HTTPException(422, detail="Максимум 8 подробных фото")

        for file_obj in card_photos:
            cls.validate_image_file(file_obj)
        for file_obj in detail_photos or []:
            cls.validate_image_file(file_obj)

        item = Item(
            owner_id=current_user.id,
            title=payload.title,
            description=payload.description,
            address=payload.address,
            price_hour=payload.price_hour,
            price_day=payload.price_day,
            price_month=payload.price_month,
            condition=payload.condition,
            deposit=payload.deposit,
            tags=payload.tags,
            brand=payload.brand,
            serial_number=payload.serial_number,
            equipment_list=payload.equipment_list,
            damage_description=payload.damage_description,
            section_id=payload.section_id,
            category_id=payload.category_id,
            subcategory_id=payload.subcategory_id,
            status=ItemStatus.MODERATION,
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow(),
        )
        db.add(item)
        await db.flush()

        if payload.address:
            geo = await cls.geocode_address(payload.address)
            if geo:
                geo_lat, geo_lon, _city = geo
                if hasattr(item, "latitude"):
                    item.latitude = geo_lat
                if hasattr(item, "longitude"):
                    item.longitude = geo_lon

        main_set = False
        for position, upload in enumerate(card_photos):
            _, public_path = await save_upload(upload, subdir="items")
            db.add(
                ItemPhoto(
                    item_id=item.id,
                    path=public_path,
                    is_main=(not main_set),
                    type=ItemPhotoType.CARD,
                    position=position,
                )
            )
            if not main_set:
                main_set = True

        for position, upload in enumerate(detail_photos or []):
            _, public_path = await save_upload(upload, subdir="items")
            db.add(
                ItemPhoto(
                    item_id=item.id,
                    path=public_path,
                    is_main=False,
                    type=ItemPhotoType.DETAIL,
                    position=position,
                )
            )

        await cls.ensure_moderation_queue(db, item, ModerationStatus.PENDING)
        await db.commit()
        return await cls.refresh_item_relations(db, item)

    @classmethod
    async def update_item_record(
        cls,
        db: AsyncSession,
        *,
        item: Item,
        payload: Dict[str, Any],
    ) -> Item:
        changed = False
        address_changed = False
        new_address: Optional[str] = None
        for field_name, value in payload.items():
            if field_name == "status":
                continue
            if field_name == "address":
                address_changed = value != item.address
                new_address = value
            setattr(item, field_name, value)
            changed = True

        if address_changed:
            if new_address:
                geo = await cls.geocode_address(new_address)
                if geo:
                    geo_lat, geo_lon, _city = geo
                    if hasattr(item, "latitude"):
                        item.latitude = geo_lat
                    if hasattr(item, "longitude"):
                        item.longitude = geo_lon
            else:
                if hasattr(item, "latitude"):
                    item.latitude = None
                if hasattr(item, "longitude"):
                    item.longitude = None

        if changed:
            item.status = ItemStatus.MODERATION
            item.updated_at = datetime.utcnow()
            await cls.ensure_moderation_queue(db, item, ModerationStatus.PENDING)

        await db.commit()
        return await cls.refresh_item_relations(db, item)

    @staticmethod
    async def ensure_moderation_queue(
        db: AsyncSession,
        item: Item,
        pending_status: ModerationStatus = ModerationStatus.PENDING,
    ) -> ModerationQueue:
        result = await db.execute(select(ModerationQueue).where(ModerationQueue.item_id == item.id))
        moderation_queue = result.scalar_one_or_none()
        if moderation_queue is None:
            moderation_queue = ModerationQueue(item_id=item.id, status=pending_status)
            db.add(moderation_queue)
            await db.flush()
            logger.info("ModerationQueue created for item %s with %s", item.id, pending_status.name)
        elif moderation_queue.status not in (ModerationStatus.APPROVED, ModerationStatus.REJECTED):
            moderation_queue.status = pending_status
            await db.flush()
            logger.info("ModerationQueue updated for item %s -> %s", item.id, pending_status.name)
        return moderation_queue

    @staticmethod
    async def get_or_create_private_chat_for_item(db: AsyncSession, item: Item, current_user: User) -> int:
        owner_id = item.owner_id
        renter_id = current_user.id
        if owner_id == renter_id:
            raise HTTPException(status_code=400, detail="Нельзя написать самому себе")

        result = await db.execute(select(Chat).where(Chat.type == ChatType.PRIVATE, Chat.item_id == item.id))
        chats = result.scalars().all()
        for chat in chats:
            participants_res = await db.execute(select(ChatParticipant).where(ChatParticipant.chat_id == chat.id))
            participants = {participant.user_id for participant in participants_res.scalars().all()}
            if {owner_id, renter_id}.issubset(participants):
                return chat.id

        chat = Chat(type=ChatType.PRIVATE, item_id=item.id)
        db.add(chat)
        await db.flush()
        db.add_all(
            [
                ChatParticipant(chat_id=chat.id, user_id=owner_id),
                ChatParticipant(chat_id=chat.id, user_id=renter_id),
            ]
        )
        return chat.id

    @classmethod
    async def build_item_rating_stats(cls, db: AsyncSession, item_id: int) -> PublicItemRatingStats:
        await cls.get_item_or_404(db, item_id)
        result = await db.execute(
            select(func.count(ItemRating.id), func.avg(ItemRating.stars)).where(ItemRating.item_id == item_id)
        )
        count, avg = result.one()
        return PublicItemRatingStats(item_id=item_id, avg=float(avg or 0), count=int(count or 0))

    @classmethod
    async def list_item_reviews(cls, db: AsyncSession, item_id: int, limit: int, offset: int) -> List[ItemReviewResponse]:
        await cls.get_item_or_404(db, item_id)
        result = await db.execute(
            select(ItemRating, User, PassportData)
            .join(User, User.id == ItemRating.from_user_id)
            .outerjoin(PassportData, PassportData.user_id == User.id)
            .where(ItemRating.item_id == item_id)
            .order_by(ItemRating.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        rows = result.all()
        out: List[ItemReviewResponse] = []
        for rating, user, passport_data in rows:
            out.append(
                ItemReviewResponse(
                    id=rating.id,
                    deal_id=rating.deal_id,
                    item_id=rating.item_id,
                    stars=rating.stars,
                    comment=rating.comment,
                    created_at=rating.created_at,
                    author=SafeAuthor(
                        id=user.id,
                        display_name=cls.safe_display_name_from_passport(passport_data),
                        avatar_path=getattr(user, "avatar_path", None),
                    ),
                )
            )
        return out

    @classmethod
    async def upload_item_photo(
        cls,
        db: AsyncSession,
        *,
        item: Item,
        file: UploadFile,
        photo_type: ItemPhotoType,
        is_main: bool,
    ) -> ItemPhoto:
        cls.validate_image_file(file)
        await db.refresh(item, attribute_names=["photos"])
        photos = list(item.photos or [])
        if photo_type == ItemPhotoType.CARD:
            card_count = sum(1 for photo in photos if photo.type == ItemPhotoType.CARD)
            if card_count >= 5:
                raise HTTPException(status_code=422, detail="Максимум 5 карточных фото")
        else:
            detail_count = sum(1 for photo in photos if photo.type == ItemPhotoType.DETAIL)
            if detail_count >= 8:
                raise HTTPException(status_code=422, detail="Максимум 8 подробных фото")

        _, public_path = await save_upload(file, subdir="items")

        if is_main and photo_type == ItemPhotoType.CARD:
            for photo in photos:
                if photo.type == ItemPhotoType.CARD and photo.is_main:
                    photo.is_main = False

        position = max((photo.position for photo in photos if photo.type == photo_type), default=-1) + 1
        photo = ItemPhoto(item_id=item.id, path=public_path, type=photo_type, is_main=is_main, position=position)
        db.add(photo)
        await db.commit()
        await db.refresh(photo)
        return photo

    @staticmethod
    async def ensure_no_active_bookings(db: AsyncSession, item_id: int) -> None:
        active = await db.execute(
            select(ItemBooking.id)
            .where(ItemBooking.item_id == item_id, ItemBooking.status.in_(["HOLD_TEMP", "CONFIRMED"]))
            .limit(1)
        )
        if active.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Есть активные бронирования, удаление невозможно",
            )

    @classmethod
    async def delete_item_record(cls, db: AsyncSession, *, item: Item) -> None:
        await cls.ensure_no_active_bookings(db, item.id)
        await db.refresh(item, attribute_names=["photos"])
        for photo in list(item.photos or []):
            await db.delete(photo)
        await db.delete(item)
        await db.commit()

    @staticmethod
    async def has_active_booking_overlap(db: AsyncSession, item_id: int, start_at: datetime, end_at: datetime) -> bool:
        result = await db.execute(
            select(ItemBooking.id)
            .where(
                ItemBooking.item_id == item_id,
                ItemBooking.status.in_(["HOLD_TEMP", "CONFIRMED"]),
                and_(ItemBooking.hold_from < end_at, ItemBooking.hold_to > start_at),
            )
            .limit(1)
        )
        return result.scalar_one_or_none() is not None

    @staticmethod
    async def has_owner_block_overlap(db: AsyncSession, item_id: int, start_at: datetime, end_at: datetime) -> bool:
        result = await db.execute(
            select(ItemUnavailability.id)
            .where(
                ItemUnavailability.item_id == item_id,
                and_(ItemUnavailability.blocked_from < end_at, ItemUnavailability.blocked_to > start_at),
            )
            .limit(1)
        )
        return result.scalar_one_or_none() is not None

    @staticmethod
    def parse_to_utc_naive(raw: str) -> datetime:
        dt = datetime.fromisoformat(str(raw).strip().replace("Z", "+00:00"))
        if dt.tzinfo is not None:
            dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
        return dt

    @staticmethod
    def serialize_booking_conflict(booking: ItemBooking, *, start_at: datetime | None = None, end_at: datetime | None = None) -> Dict[str, Any]:
        left = booking.hold_from if start_at is None or booking.hold_from > start_at else start_at
        right = booking.hold_to if end_at is None or booking.hold_to < end_at else end_at
        return {
            "from": left.isoformat(),
            "to": right.isoformat(),
            "status": booking.status,
            "deal_id": booking.deal_id,
            "kind": "booking",
        }

    @staticmethod
    def serialize_owner_block(block: ItemUnavailability, *, start_at: datetime | None = None, end_at: datetime | None = None) -> Dict[str, Any]:
        left = block.blocked_from if start_at is None or block.blocked_from > start_at else start_at
        right = block.blocked_to if end_at is None or block.blocked_to < end_at else end_at
        return {
            "from": left.isoformat(),
            "to": right.isoformat(),
            "status": "OWNER_BLOCK",
            "deal_id": None,
            "kind": "owner_block",
            "block_id": block.id,
            "reason": block.reason,
        }

    @staticmethod
    def serialize_unavailability_block(block: ItemUnavailability) -> Dict[str, Any]:
        return {
            "id": block.id,
            "item_id": block.item_id,
            "owner_id": block.owner_id,
            "blocked_from": block.blocked_from.isoformat(),
            "blocked_to": block.blocked_to.isoformat(),
            "reason": block.reason,
            "created_at": block.created_at.isoformat() if block.created_at else None,
        }

    @classmethod
    async def get_item_availability_payload(
        cls,
        db: AsyncSession,
        *,
        item_id: int,
        granularity: str,
        date: str | None,
    ) -> List[Dict[str, Any]]:
        if granularity not in ("day", "hour"):
            raise HTTPException(status_code=400, detail="granularity must be 'day' or 'hour'")

        if granularity == "day":
            bookings_res = await db.execute(
                select(ItemBooking)
                .where(ItemBooking.item_id == item_id, ItemBooking.status.in_(["HOLD_TEMP", "CONFIRMED"]))
                .order_by(ItemBooking.hold_from)
            )
            blocks_res = await db.execute(
                select(ItemUnavailability)
                .where(ItemUnavailability.item_id == item_id)
                .order_by(ItemUnavailability.blocked_from)
            )
            out = [cls.serialize_booking_conflict(booking) for booking in bookings_res.scalars().all()]
            out.extend(cls.serialize_owner_block(block) for block in blocks_res.scalars().all())
            out.sort(key=lambda row: str(row.get("from") or ""))
            return out

        if not date:
            raise HTTPException(status_code=400, detail="date is required for granularity=hour (YYYY-MM-DD)")
        try:
            day = datetime.fromisoformat(date).date()
            day_start = datetime.combine(day, datetime.min.time())
            day_end = day_start + timedelta(days=1)
        except Exception:
            raise HTTPException(status_code=400, detail="invalid date format, expected YYYY-MM-DD")

        bookings_res = await db.execute(
            select(ItemBooking)
            .where(
                ItemBooking.item_id == item_id,
                ItemBooking.status.in_(["HOLD_TEMP", "CONFIRMED"]),
                and_(ItemBooking.hold_from < day_end, ItemBooking.hold_to > day_start),
            )
            .order_by(ItemBooking.hold_from)
        )
        blocks_res = await db.execute(
            select(ItemUnavailability)
            .where(
                ItemUnavailability.item_id == item_id,
                and_(ItemUnavailability.blocked_from < day_end, ItemUnavailability.blocked_to > day_start),
            )
            .order_by(ItemUnavailability.blocked_from)
        )
        out = [
            cls.serialize_booking_conflict(booking, start_at=day_start, end_at=day_end)
            for booking in bookings_res.scalars().all()
        ]
        out.extend(
            cls.serialize_owner_block(block, start_at=day_start, end_at=day_end)
            for block in blocks_res.scalars().all()
        )
        out.sort(key=lambda row: str(row.get("from") or ""))
        return out

    @classmethod
    async def check_item_availability_payload(
        cls,
        db: AsyncSession,
        *,
        item_id: int,
        start_at: str,
        end_at: str,
    ) -> Dict[str, Any]:
        start_dt = cls.parse_to_utc_naive(start_at)
        end_dt = cls.parse_to_utc_naive(end_at)
        if end_dt <= start_dt:
            raise HTTPException(status_code=422, detail="end_at должен быть больше start_at")

        bookings_res = await db.execute(
            select(ItemBooking)
            .where(
                ItemBooking.item_id == item_id,
                ItemBooking.status.in_(["HOLD_TEMP", "CONFIRMED"]),
                and_(ItemBooking.hold_from < end_dt, ItemBooking.hold_to > start_dt),
            )
            .order_by(ItemBooking.hold_from)
        )
        blocks_res = await db.execute(
            select(ItemUnavailability)
            .where(
                ItemUnavailability.item_id == item_id,
                and_(ItemUnavailability.blocked_from < end_dt, ItemUnavailability.blocked_to > start_dt),
            )
            .order_by(ItemUnavailability.blocked_from)
        )
        conflicts = [
            cls.serialize_booking_conflict(booking, start_at=start_dt, end_at=end_dt)
            for booking in bookings_res.scalars().all()
        ]
        conflicts.extend(
            cls.serialize_owner_block(block, start_at=start_dt, end_at=end_dt)
            for block in blocks_res.scalars().all()
        )
        return {
            "available": len(conflicts) == 0,
            "conflicts": conflicts,
            "normalized": {"start_at": start_dt.isoformat(), "end_at": end_dt.isoformat()},
        }

    @classmethod
    async def list_item_unavailability_payload(
        cls,
        db: AsyncSession,
        *,
        item_id: int,
    ) -> List[Dict[str, Any]]:
        result = await db.execute(
            select(ItemUnavailability)
            .where(ItemUnavailability.item_id == item_id)
            .order_by(ItemUnavailability.blocked_from)
        )
        return [cls.serialize_unavailability_block(block) for block in result.scalars().all()]

    @classmethod
    async def create_item_unavailability_payload(
        cls,
        db: AsyncSession,
        *,
        item: Item,
        blocked_from: datetime,
        blocked_to: datetime,
        reason: str | None,
    ) -> Dict[str, Any]:
        if blocked_to <= blocked_from:
            raise HTTPException(status_code=422, detail="blocked_to must be after blocked_from")
        if await cls.has_active_booking_overlap(db, item.id, blocked_from, blocked_to):
            raise HTTPException(status_code=409, detail="Период пересекается с активным бронированием")
        if await cls.has_owner_block_overlap(db, item.id, blocked_from, blocked_to):
            raise HTTPException(status_code=409, detail="Период уже заблокирован")
        block = ItemUnavailability(
            item_id=item.id,
            owner_id=item.owner_id,
            blocked_from=blocked_from,
            blocked_to=blocked_to,
            reason=reason or None,
        )
        db.add(block)
        await db.commit()
        await db.refresh(block)
        return cls.serialize_unavailability_block(block)

    @staticmethod
    async def delete_unavailability_block(db: AsyncSession, *, item_id: int, block_id: int) -> None:
        block = await db.get(ItemUnavailability, block_id)
        if not block or block.item_id != item_id:
            raise HTTPException(status_code=404, detail="Блокировка не найдена")
        await db.delete(block)
        await db.commit()
