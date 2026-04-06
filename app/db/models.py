from __future__ import annotations

import enum
from datetime import datetime
from typing import Optional, List

from sqlalchemy import (
    Column,
    String,
    Boolean,
    DateTime,
    Integer,
    Float,
    Text,
    ForeignKey,
    JSON,
    Enum as SAEnum,
)
from sqlalchemy.orm import relationship

from app.db.base import Base


# ------------------------------
# Domain Enums
# ------------------------------
class ItemCondition(str, enum.Enum):
    USED = "used"
    NEW = "new"


class ItemStatus(str, enum.Enum):
    DRAFT = "draft"
    PUBLISHED = "published"
    MODERATION = "moderation"
    ARCHIVED = "archived"


class ModerationStatus(str, enum.Enum):
    PENDING = "pending"
    ASSIGNED = "assigned"
    APPROVED = "approved"
    REJECTED = "rejected"


class AvailabilityStatus(str, enum.Enum):
    AVAILABLE = "1"
    BOOKED = "2"
    CLOSED = "3"


class ChatType(str, enum.Enum):
    PRIVATE = "private"
    SUPPORT = "support"


class MessageType(str, enum.Enum):
    TEXT = "text"
    IMAGE = "image"
    FILE = "file"


# ------------------------------
# Core Models
# ------------------------------
class Section(Base):
    __tablename__ = "sections"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)

    categories = relationship("Category", back_populates="section", cascade="all, delete-orphan")
    items = relationship("Item", back_populates="section")


class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)
    section_id = Column(Integer, ForeignKey("sections.id", ondelete="CASCADE"), nullable=False)

    section = relationship("Section", back_populates="categories")
    subcategories = relationship("Subcategory", back_populates="category", cascade="all, delete-orphan")
    items = relationship("Item", back_populates="category")


class Subcategory(Base):
    __tablename__ = "subcategories"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), unique=True, nullable=False)
    category_id = Column(Integer, ForeignKey("categories.id", ondelete="CASCADE"), nullable=False)

    category = relationship("Category", back_populates="subcategories")
    items = relationship("Item", back_populates="subcategory")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    phone = Column(String(20), unique=True, index=True)
    hashed_password = Column(String(100))
    is_verified = Column(Boolean, default=False)
    verification_code = Column(String(100))
    code_expires = Column(DateTime)
    reset_code = Column(String(100))
    reset_code_expires = Column(DateTime)
    is_active = Column(Boolean, default=True)
    is_admin = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # ✅ NEW: аватар (путь до файла)
    avatar_path = Column(String(512), nullable=True)

    items = relationship("Item", back_populates="owner", cascade="all, delete-orphan")
    passport_data = relationship("PassportData", back_populates="user", uselist=False, cascade="all, delete-orphan")
    chats = relationship("ChatParticipant", back_populates="user", cascade="all, delete-orphan")


class PassportData(Base):
    __tablename__ = "passport_data"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)

    series_number = Column(String(20), nullable=True)
    last_name = Column(String(100), nullable=True)
    first_name = Column(String(100), nullable=True)
    middle_name = Column(String(100), nullable=True)
    birth_date = Column(String(20), nullable=True)
    birth_place = Column(String(255), nullable=True)
    gender = Column(String(10), nullable=True)
    issue_date = Column(String(20), nullable=True)
    issue_authority = Column(String(255), nullable=True)
    division_code = Column(String(10), nullable=True)
    extracted_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="passport_data")


class Item(Base):
    __tablename__ = "items"

    id = Column(Integer, primary_key=True)
    title = Column(String(200), nullable=False)
    description = Column(Text)
    address = Column(String(255), nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    city = Column(String(100), nullable=True, index=True)
    price_hour = Column(Float)
    price_day = Column(Float)
    price_month = Column(Float)
    condition = Column(SAEnum(ItemCondition), nullable=False)
    deposit = Column(Boolean, default=False)
    tags = Column(JSON)
    brand = Column(String(100))
    serial_number = Column(String(100))
    equipment_list = Column(JSON)
    damage_description = Column(Text)
    status = Column(SAEnum(ItemStatus), default=ItemStatus.MODERATION)
    moderation_status = Column(SAEnum(ModerationStatus), default=ModerationStatus.PENDING)
    availability_status = Column(SAEnum(AvailabilityStatus), default=AvailabilityStatus.AVAILABLE)
    rejection_reason = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"))
    owner = relationship("User", back_populates="items")

    photos = relationship("ItemPhoto", back_populates="item", cascade="all, delete-orphan")

    section_id = Column(Integer, ForeignKey("sections.id"), nullable=True)
    section = relationship("Section", back_populates="items")

    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    category = relationship("Category", back_populates="items")

    subcategory_id = Column(Integer, ForeignKey("subcategories.id"), nullable=True)
    subcategory = relationship("Subcategory", back_populates="items")

    characteristics = Column(JSON)
    moderation_entry = relationship(
        "ModerationQueue", back_populates="item", uselist=False, cascade="all, delete-orphan"
    )

    views_count = Column(Integer, default=0)


class ItemPhotoType(str, enum.Enum):
    CARD = "card"
    DETAIL = "detail"


class ItemPhoto(Base):
    __tablename__ = "item_photos"

    id = Column(Integer, primary_key=True)
    item_id = Column(Integer, ForeignKey("items.id", ondelete="CASCADE"))
    path = Column(String(255), nullable=False)
    is_main = Column(Boolean, default=False)
    type = Column(
        SAEnum(
            ItemPhotoType,
            name="item_photo_type",
            values_callable=lambda e: [i.value for i in e],
        ),
        nullable=False,
        default=ItemPhotoType.CARD,
    )
    position = Column(Integer, default=0)
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    item = relationship("Item", back_populates="photos")


class ModerationQueue(Base):
    __tablename__ = "moderation_queue"

    id = Column(Integer, primary_key=True)
    item_id = Column(Integer, ForeignKey("items.id", ondelete="CASCADE"), unique=True, nullable=False)
    status = Column(SAEnum(ModerationStatus), default=ModerationStatus.PENDING)
    assigned_at = Column(DateTime)
    moderated_at = Column(DateTime)
    rejection_reason = Column(Text)

    item = relationship("Item", back_populates="moderation_entry")


class ModerationSetting(Base):
    __tablename__ = "moderation_settings"

    id = Column(Integer, primary_key=True)
    moderation_mode = Column(String(50), default="manual", nullable=False)


class Chat(Base):
    __tablename__ = "chats"

    id = Column(Integer, primary_key=True)
    type = Column(SAEnum(ChatType), nullable=False)
    item_id = Column(Integer, ForeignKey("items.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    participants = relationship("ChatParticipant", back_populates="chat", cascade="all, delete-orphan")
    messages = relationship("Message", back_populates="chat", cascade="all, delete-orphan")
    item = relationship("Item")


class ChatParticipant(Base):
    __tablename__ = "chat_participants"

    id = Column(Integer, primary_key=True)
    chat_id = Column(Integer, ForeignKey("chats.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    is_active = Column(Boolean, default=True)
    joined_at = Column(DateTime, default=datetime.utcnow)
    last_read_message_id = Column(Integer, ForeignKey("messages.id"), nullable=True)

    chat = relationship("Chat", back_populates="participants")
    user = relationship("User", back_populates="chats")
    last_read_message = relationship("Message", foreign_keys=[last_read_message_id])


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True)
    chat_id = Column(Integer, ForeignKey("chats.id", ondelete="CASCADE"), nullable=False)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(Text, nullable=False)
    type = Column(SAEnum(MessageType), default=MessageType.TEXT)
    sent_at = Column(DateTime, default=datetime.utcnow)
    is_read = Column(Boolean, default=False)

    chat = relationship("Chat", back_populates="messages")
    sender = relationship("User")


class SupportAgent(Base):
    __tablename__ = "support_agents"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    is_available = Column(Boolean, default=True)
    last_activity = Column(DateTime, default=datetime.utcnow)

    user = relationship("User")


class Template(Base):
    __tablename__ = "templates"

    id = Column(Integer, primary_key=True)
    name = Column(String(255), unique=True, nullable=False, index=True)
    html_content = Column(Text, nullable=False)
    meta_json = Column(JSON, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    variables = relationship(
        "TemplateVariable",
        back_populates="template",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="TemplateVariable.id",
    )


class TemplateVariable(Base):
    __tablename__ = "template_variables"

    id = Column(Integer, primary_key=True)
    template_id = Column(Integer, ForeignKey("templates.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    vtype = Column(String(16), nullable=False, default="string")
    description = Column(Text, nullable=True)
    required = Column(Boolean, nullable=False, default=False)
    default = Column(Text, nullable=True)

    template = relationship("Template", back_populates="variables")


__all__ = [
    "ItemCondition",
    "ItemStatus",
    "ModerationStatus",
    "AvailabilityStatus",
    "ChatType",
    "MessageType",
    "Section",
    "Category",
    "Subcategory",
    "User",
    "PassportData",
    "Item",
    "ItemPhoto",
    "ItemPhotoType",
    "ModerationQueue",
    "ModerationSetting",
    "Chat",
    "ChatParticipant",
    "Message",
    "SupportAgent",
    "Template",
    "TemplateVariable",
]
