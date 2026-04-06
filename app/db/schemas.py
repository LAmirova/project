# app/db/schemas.py
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

import phonenumbers
from fastapi import Form
from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.config import get_settings
from app.db.models import (
    ItemCondition,
    ItemStatus,
    ModerationStatus,
    AvailabilityStatus,
    ChatType,
    MessageType,
    ItemPhotoType,
)
from app.db.models_deals import DealStatus, SignMethod, TariffType

settings = get_settings()


# ------------------------------
# Common / Photos
# ------------------------------
class PhotoResponse(BaseModel):
    id: int
    path: str
    is_main: bool
    type: ItemPhotoType
    position: int | None = None

    class Config:
        from_attributes = True


# ------------------------------
# Sections / Categories
# ------------------------------
class SectionCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=100)


class SectionResponse(BaseModel):
    id: int
    name: str

    class Config:
        from_attributes = True


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=100)
    section_id: int


class CategoryResponse(BaseModel):
    id: int
    name: str
    section_id: int
    section: Optional[SectionResponse] = None

    class Config:
        from_attributes = True


class SubcategoryCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=100)
    category_id: int


class SubcategoryResponse(BaseModel):
    id: int
    name: str
    category_id: int
    category: Optional[CategoryResponse] = None

    class Config:
        from_attributes = True


# ------------------------------
# Items
# ------------------------------
class ItemCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: Optional[str] = None
    address: str = Field(..., min_length=5)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    city: Optional[str] = None
    price_hour: Optional[float] = None
    price_day: Optional[float] = None
    price_month: Optional[float] = None
    condition: ItemCondition
    deposit: bool = False
    tags: Optional[List[str]] = None
    brand: Optional[str] = None
    serial_number: Optional[str] = None
    equipment_list: Optional[List[str]] = None
    damage_description: Optional[str] = None
    section_id: Optional[int] = None
    category_id: Optional[int] = None
    subcategory_id: Optional[int] = None

    @field_validator("section_id", "category_id", "subcategory_id", mode="before")
    @classmethod
    def check_category_hierarchy(cls, v, info):
        values = info.data
        if info.field_name == "category_id" and v is not None and values.get("section_id") is None:
            raise ValueError("category_id requires section_id to be provided.")
        if info.field_name == "subcategory_id" and v is not None and values.get("category_id") is None:
            raise ValueError("subcategory_id requires category_id to be provided.")
        return v

    @classmethod
    def as_form(
        cls,
        title: str = Form(...),
        address: str = Form(...),
        condition: ItemCondition = Form(...),
        section_id: int = Form(...),
        category_id: int = Form(...),
        subcategory_id: int = Form(...),
        description: Optional[str] = Form(None),
        price_hour: Optional[float] = Form(None),
        price_day: Optional[float] = Form(None),
        price_month: Optional[float] = Form(None),
        deposit: bool = Form(False),
        tags: Optional[List[str]] = Form(None),
        brand: Optional[str] = Form(None),
        serial_number: Optional[str] = Form(None),
        equipment_list: Optional[List[str]] = Form(None),
        damage_description: Optional[str] = Form(None),
    ):
        return cls(
            title=title,
            description=description,
            address=address,
            price_hour=price_hour,
            price_day=price_day,
            price_month=price_month,
            condition=condition,
            deposit=deposit,
            tags=tags,
            brand=brand,
            serial_number=serial_number,
            equipment_list=equipment_list,
            damage_description=damage_description,
            section_id=section_id,
            category_id=category_id,
            subcategory_id=subcategory_id,
        )


class ItemResponse(BaseModel):
    id: int
    title: str
    description: Optional[str]
    address: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    city: Optional[str] = None
    distance_km: Optional[float] = None
    price_hour: Optional[float]
    price_day: Optional[float]
    price_month: Optional[float]
    condition: ItemCondition
    deposit: bool
    tags: Optional[List[str]]
    brand: Optional[str]
    serial_number: Optional[str]
    equipment_list: Optional[List[str]]
    damage_description: Optional[str]
    status: ItemStatus
    moderation_status: ModerationStatus
    availability_status: AvailabilityStatus
    rejection_reason: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    photos: List[PhotoResponse]
    section_id: Optional[int] = None
    section: Optional[SectionResponse] = None
    category_id: Optional[int] = None
    category: Optional[CategoryResponse] = None
    subcategory_id: Optional[int] = None
    subcategory: Optional[SubcategoryResponse] = None
    owner_id: int
    views_count: int

    class Config:
        from_attributes = True


class ItemUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=200)
    description: Optional[str] = None
    address: Optional[str] = Field(None, min_length=5)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    city: Optional[str] = None
    price_hour: Optional[float] = None
    price_day: Optional[float] = None
    price_month: Optional[float] = None
    condition: Optional[ItemCondition] = None
    deposit: Optional[bool] = None
    tags: Optional[List[str]] = None
    brand: Optional[str] = None
    serial_number: Optional[str] = None
    equipment_list: Optional[List[str]] = None
    damage_description: Optional[str] = None
    section_id: Optional[int] = None
    category_id: Optional[int] = None
    subcategory_id: Optional[int] = None

    @field_validator("section_id", "category_id", "subcategory_id", mode="before")
    @classmethod
    def check_category_hierarchy_update(cls, v, info):
        return v


class ItemAvailabilityUpdate(BaseModel):
    availability_status: AvailabilityStatus


# ------------------------------
# Auth & Users
# ------------------------------
class PhoneRequest(BaseModel):
    phone: str = Field(..., example="+79123456789")

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v):
        try:
            parsed = phonenumbers.parse(v, None)
            if not phonenumbers.is_valid_number(parsed):
                raise ValueError("Неверный номер телефона")
            return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164)
        except Exception as e:
            raise ValueError(f"Неверный формат номера телефона: {str(e)}")


class VerificationRequest(BaseModel):
    phone: str
    code: str


class PasswordRequest(BaseModel):
    phone: str
    password: str

    @field_validator("password")
    @classmethod
    def validate_password(cls, v):
        if len(v) < 8:
            raise ValueError("Пароль должен содержать не менее 8 символов")
        if len(v) > settings.MAX_PASSWORD_LENGTH:
            raise ValueError(f"Пароль должен быть короче {settings.MAX_PASSWORD_LENGTH} символов")
        if not any(char.isdigit() for char in v):
            raise ValueError("Пароль должен содержать хотя бы одну цифру")
        if not any(char.isupper() for char in v):
            raise ValueError("Пароль должен содержать хотя бы одну заглавную букву")
        return v


class TokenResponse(BaseModel):
    access_token: str
    token_type: str


class PassportDataResponse(BaseModel):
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
    extracted_at: datetime

    class Config:
        from_attributes = True


class UserProfileResponse(BaseModel):
    id: int
    phone: str
    is_verified: bool
    is_active: bool
    is_admin: bool
    created_at: datetime

    # ✅ NEW: аватар
    avatar_path: Optional[str] = None

    passport_data: Optional[PassportDataResponse] = None

    class Config:
        from_attributes = True


# ------------------------------
# Public user profile (SAFE)
# ------------------------------
class PublicUserItemLite(BaseModel):
    id: int
    title: str
    cover_path: Optional[str] = None
    price_hour: Optional[float] = None
    price_day: Optional[float] = None
    price_month: Optional[float] = None


class PublicUserDealsStats(BaseModel):
    completed_as_owner: int = 0
    completed_as_renter: int = 0


class PublicUserRatingStats(BaseModel):
    avg: Optional[float] = None
    count: int = 0


class PublicUserProfileResponse(BaseModel):
    id: int
    display_name: str
    avatar_path: Optional[str] = None
    created_at: datetime
    rating: PublicUserRatingStats
    deals: PublicUserDealsStats
    items_active: List[PublicUserItemLite] = []


# ------------------------------
# Moderation Setting
# ------------------------------
class ModerationSettingResponse(BaseModel):
    moderation_mode: str

    class Config:
        from_attributes = True


class ModerationSettingUpdate(BaseModel):
    moderation_mode: str = Field("manual", pattern=r"^manual$")


# ------------------------------
# Chats
# ------------------------------
class MessageCreate(BaseModel):
    content: str
    type: MessageType = MessageType.TEXT


class MessageResponse(BaseModel):
    id: int
    chat_id: int
    sender_id: int
    content: str
    type: MessageType
    sent_at: datetime
    is_read: bool
    sender_phone: str

    class Config:
        from_attributes = True


class ChatParticipantResponse(BaseModel):
    user_id: int
    phone: str
    is_active: bool
    joined_at: datetime

    class Config:
        from_attributes = True


class ChatResponse(BaseModel):
    id: int
    type: ChatType
    item_id: Optional[int] = None
    item_title: Optional[str] = None

    item_cover_path: Optional[str] = None

    created_at: datetime
    updated_at: datetime
    participants: List[ChatParticipantResponse]
    last_message: Optional[MessageResponse] = None

    companion_name: Optional[str] = None

    # ✅ NEW: для клика и аватара в заголовке чата
    companion_user_id: Optional[int] = None
    companion_avatar_path: Optional[str] = None

    class Config:
        from_attributes = True
        arbitrary_types_allowed = True


class TemplateVariableDef(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    vtype: str = Field("string", pattern=r"^(string|number|date|bool|object|array)$")
    description: Optional[str] = None
    example: Optional[str] = None
    required: bool = True

    @model_validator(mode="before")
    @classmethod
    def accept_type_alias(cls, data):
        if isinstance(data, dict) and "type" in data and "vtype" not in data:
            data["vtype"] = data.pop("type")
        return data

    class Config:
        from_attributes = True


class TemplateCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=255)
    html_content: str
    meta_json: Optional[Dict[str, Any]] = None
    variables: List[TemplateVariableDef] = []


class TemplateUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=3, max_length=255)
    html_content: Optional[str] = None
    meta_json: Optional[Dict[str, Any]] = None
    variables: Optional[List[TemplateVariableDef]] = None


class PackageBuyIn(BaseModel):
    package_code: str = Field(..., min_length=1, description="Код/идентификатор пакета")
    quantity: int = Field(1, ge=1, le=1000, description="Количество пакетов")


class PaymentOut(BaseModel):
    id: str
    status: str
    confirmation_url: Optional[str] = None
    provider: str = Field("yookassa", description="Провайдер платежа")
    amount: Optional[float] = None
    currency: Optional[str] = "RUB"


class TemplateResponse(BaseModel):
    id: int
    name: str
    html_content: str
    meta_json: Optional[Dict[str, Any]] = None
    created_at: datetime
    updated_at: datetime
    variables: List[TemplateVariableDef] = []

    class Config:
        from_attributes = True


class DealPriceOfferCreate(BaseModel):
    proposed_price_total: float = Field(..., gt=0)
    comment: Optional[str] = None


class DealPriceOfferResponse(BaseModel):
    id: int
    deal_id: int
    proposed_price_total: float
    currency: str
    created_by_role: str
    status: str
    comment: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class DealResponse(BaseModel):
    id: int
    status: DealStatus
    created_at: datetime
    start_at: Optional[datetime] = None
    end_at: Optional[datetime] = None
    price_total: Optional[float] = None
    owner_id: int
    renter_id: int
    item_id: int
    contract_url: Optional[str] = None
    sign_method: Optional[SignMethod] = None
    chat_id: Optional[int] = None

    class Config:
        from_attributes = True


class DealCreate(BaseModel):
    item_id: int
    start_at: datetime
    end_at: datetime
    tariff_type: str
    renter_comment: Optional[str] = None


class DealListItem(BaseModel):
    id: int
    status: DealStatus
    created_at: datetime
    start_at: Optional[datetime] = None
    end_at: Optional[datetime] = None
    price_total: Optional[float] = None
    owner_id: int
    renter_id: int
    item_id: int
    chat_id: Optional[int] = None

    class Config:
        from_attributes = True


class DealListResponse(BaseModel):
    total: int
    items: List[DealListItem]


# ------------------------------
# Ratings (user + item) (NEW)
# ------------------------------

class PublicItemRatingStats(BaseModel):
    avg: Optional[float] = None
    count: int = 0


class RatingCreate(BaseModel):
    stars: int = Field(..., ge=1, le=5)
    comment: Optional[str] = None


class SafeAuthor(BaseModel):
    id: int
    display_name: str
    avatar_path: Optional[str] = None


class DealUserRatingResponse(BaseModel):
    id: int
    deal_id: int
    from_user_id: int
    to_user_id: int
    stars: int
    comment: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class DealItemRatingResponse(BaseModel):
    id: int
    deal_id: int
    item_id: int
    from_user_id: int
    stars: int
    comment: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class DealRatingsStatusResponse(BaseModel):
    can_rate_user: bool
    reason_user: Optional[str] = None
    can_rate_item: bool
    reason_item: Optional[str] = None
    user_rating: Optional[DealUserRatingResponse] = None
    item_rating: Optional[DealItemRatingResponse] = None


class UserReviewResponse(BaseModel):
    id: int
    deal_id: int
    stars: int
    comment: Optional[str] = None
    created_at: datetime
    author: SafeAuthor


class ItemReviewResponse(BaseModel):
    id: int
    deal_id: int
    item_id: int
    stars: int
    comment: Optional[str] = None
    created_at: datetime
    author: SafeAuthor

