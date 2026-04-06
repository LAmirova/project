from __future__ import annotations

import enum
from datetime import datetime

import yaml
from sqlalchemy import (
    Column, String, Boolean, DateTime, Integer, Float, Text, ForeignKey, JSON,
    Index, UniqueConstraint, Enum as SAEnum
)
from sqlalchemy.orm import relationship
from app.db.base import Base


# ---------- Enums ----------
class TariffType(str, enum.Enum):
    MONTHLY = "monthly"
    DAILY = "daily"
    HOURLY = "hourly"


class DealStatus(str, enum.Enum):
    REQUESTED = "requested"
    AWAIT_OWNER_DECISION = "await_owner_decision"
    KYC_REQUIRED = "kyc_required"
    CONTRACT_DRAFTED = "contract_drafted"
    WAITING_SIGNATURE = "waiting_signature"
    PRE_HANDOVER = "pre_handover"
    IN_RENT = "in_rent"
    AMENDMENT_PENDING = "amendment_pending"
    AMENDMENT_WAITING_SIGNATURE = "amendment_waiting_signature"
    WAITING_RETURN = "waiting_return"
    RETURN_CHECK = "return_check"
    COMPLETED = "completed"
    CANCELLED_BEFORE_SIGN = "cancelled_before_sign"
    CANCELLED_AFTER_SIGN = "cancelled_after_sign"
    DISPUTE_OPENED = "dispute_opened"
    NEGOTIATION_IN_PROGRESS = "negotiation_in_progress"


class DealEventType(str, enum.Enum):
    REQUEST = "request"
    OWNER_ACCEPT = "owner_accept"
    OWNER_REJECT = "owner_reject"
    KYC_PROMPT = "kyc_prompt"
    CONTRACT_GENERATED = "contract_generated"
    SIGN_STARTED = "sign_started"
    MANUAL_SIGN_UPLOADED = "manual_sign_uploaded"
    HANDOVER_CONFIRMED = "handover_confirmed"
    RENT_TIMER_STARTED = "rent_timer_started"
    EXTEND_REQUESTED = "extend_requested"
    SHORTEN_REQUESTED = "shorten_requested"
    AMENDMENT_GENERATED = "amendment_generated"
    AMENDMENT_SIGNED = "amendment_signed"
    RETURN_DUE = "return_due"
    RETURN_CONFIRMED = "return_confirmed"
    CANCELLED = "cancelled"
    DISPUTE_OPENED = "dispute_opened"
    DISPUTE_RESOLVED = "dispute_resolved"
    RATED = "rated"
    # ---- NEW (для воркера таймеров) ----
    HOST_RESPONSE_TIMEOUT = "host_response_timeout"
    SIGNING_DEADLINE_EXPIRED = "signing_deadline_expired"
    RENT_AUTOSTARTED = "rent_autostarted"
    HOST_RETURN_CONFIRM_TIMEOUT = "host_return_confirm_timeout"
    NEGOTIATION_STARTED = "negotiation_started"
    NEGOTIATION_OFFER = "negotiation_offer"
    NEGOTIATION_ACCEPTED = "negotiation_accepted"
    NEGOTIATION_REJECTED = "negotiation_rejected"
    NEGOTIATION_CANCELLED = "negotiation_cancelled"


class MediaPhase(str, enum.Enum):
    HANDOVER = "handover"
    RETURN = "return"


class SignMethod(str, enum.Enum):
    MANUAL = "manual"
    EDO = "edo"


# ---------- Core models ----------
class Deal(Base):
    __tablename__ = "deals"

    id = Column(Integer, primary_key=True)
    item_id = Column(Integer, ForeignKey("items.id"), nullable=False)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    renter_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    chat_id = Column(Integer, ForeignKey("chats.id"), nullable=True)

    status = Column(
        SAEnum(
            DealStatus,
            name="dealstatus",
            values_callable=lambda e: [m.value for m in e],  # <<< ключевая строка
            native_enum=True,
            validate_strings=True,
        ),
        nullable=False,
        default=DealStatus.REQUESTED,
    )
    tariff = Column(SAEnum(TariffType, name="tarifftype"), nullable=False)

    start_at = Column(DateTime, nullable=False)
    end_at = Column(DateTime, nullable=False)
    agreed_start_at = Column(DateTime, nullable=True)
    agreed_end_at = Column(DateTime, nullable=True)

    price_total = Column(Float, nullable=True)
    price_currency = Column(String(8), default="RUB")
    price_basis = Column(String(16), nullable=True)
    price_breakdown = Column(JSON, nullable=True)

    sign_method = Column(SAEnum(SignMethod, name="signmethod"), nullable=True)

    # ВАЖНО: обратный FK на deal_documents — с именем и use_alter в миграции,
    # а здесь явно укажем foreign_keys в relationship и post_update для разрыва цикла.
    contract_document_id = Column(
        Integer,
        ForeignKey(
            "deal_documents.id",
            name="fk_deals_contract_document_id",
            ondelete="SET NULL",
            use_alter=True,
        ),
        nullable=True,
    )

    handover_deadline_at = Column(DateTime, nullable=True)
    return_due_at = Column(DateTime, nullable=True)
    cancel_reason = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        # индексы для быстрого листинга
        Index("ix_deals_owner_created", "owner_id", "created_at"),
        Index("ix_deals_renter_created", "renter_id", "created_at"),
        Index("ix_deals_status_created", "status", "created_at"),
        Index(
            "ix_deals_chat_updated",
            "chat_id",
            "updated_at",
            "created_at",
            "id",
        ),
    )

    # === Relationships ===

    # 1) Коллекция документов сделки.
    # ЯВНО указываем, что это связь по deal_documents.deal_id,
    # иначе SQLAlchemy видит два пути и ругается.
    documents = relationship(
        "DealDocument",
        back_populates="deal",
        foreign_keys="DealDocument.deal_id",
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="selectin",
    )

    # 2) Один «главный» документ по ссылке deals.contract_document_id
    contract_document = relationship(
        "DealDocument",
        foreign_keys="[Deal.contract_document_id]",
        post_update=True,   # помогает при циклических зависимостях
        lazy="joined",
        uselist=False,
    )

    price_offers = relationship(
        "DealPriceOffer",
        back_populates="deal",
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="selectin",
    )


class DealDocument(Base):
    __tablename__ = "deal_documents"

    id = Column(Integer, primary_key=True)
    # ВАЖНО: эта FK — та, по которой строится Deal.documents
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False)

    type = Column(String(32), nullable=False)  # CONTRACT / AMENDMENT / HANDOVER_ACT / RETURN_ACT
    version = Column(Integer, default=1)
    file_path = Column(String(512), nullable=False)
    sign_method = Column(SAEnum(SignMethod, name="signmethod"), nullable=False)
    is_signed_owner = Column(Boolean, default=False)
    is_signed_renter = Column(Boolean, default=False)
    signed_at_owner = Column(DateTime, nullable=True)
    signed_at_renter = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    # ЯВНО указываем foreign_keys, чтобы не путать с deals.contract_document_id
    deal = relationship(
        "Deal",
        back_populates="documents",
        foreign_keys="[DealDocument.deal_id]",
    )


class DealEvent(Base):
    __tablename__ = "deal_events"

    id = Column(Integer, primary_key=True)
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    type = Column(SAEnum(DealEventType, name="dealeventtype"), nullable=False)
    payload = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


# --- NEW: Offers for negotiation (торг по цене) ---
class DealPriceOffer(Base):
    __tablename__ = "deal_price_offers"

    id = Column(Integer, primary_key=True)
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False, index=True)

    proposed_price_total = Column(Float, nullable=False)
    currency = Column(String(8), default="RUB")

    # "owner" | "renter"
    created_by_role = Column(String(16), nullable=False)

    # "pending" | "accepted" | "rejected" | "withdrawn"
    status = Column(String(16), nullable=False, default="pending", index=True)

    comment = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        Index("ix_deal_price_offers_deal_status_created", "deal_id", "status", "created_at"),
    )

    deal = relationship(
        "Deal",
        back_populates="price_offers",
        lazy="selectin",
    )



class DealAmendment(Base):
    __tablename__ = "deal_amendments"

    id = Column(Integer, primary_key=True)
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False)
    requested_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    new_start_at = Column(DateTime, nullable=True)
    new_end_at = Column(DateTime, nullable=True)
    reason = Column(Text, nullable=True)
    document_id = Column(Integer, ForeignKey("deal_documents.id", ondelete="SET NULL"), nullable=True)
    status = Column(String(24), default="PROPOSED")
    created_at = Column(DateTime, default=datetime.utcnow)


class DealMedia(Base):
    __tablename__ = "deal_media"

    id = Column(Integer, primary_key=True)
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False)
    phase = Column(SAEnum(MediaPhase, name="mediaphase"), nullable=False)
    path = Column(String(512), nullable=False)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class DealDispute(Base):
    __tablename__ = "deal_disputes"

    id = Column(Integer, primary_key=True)
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False)
    opened_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(String(24), default="OPEN")
    support_chat_id = Column(Integer, ForeignKey("chats.id", ondelete="SET NULL"), nullable=True)
    reason = Column(Text, nullable=False)
    resolution = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class DealRating(Base):
    __tablename__ = "deal_ratings"

    id = Column(Integer, primary_key=True)
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False)
    from_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    to_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    stars = Column(Integer, nullable=False)
    comment = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint("deal_id", "from_user_id", name="uq_deal_rater_once"),
        Index("ix_deal_ratings_to_created", "to_user_id", "created_at"),
        Index("ix_deal_ratings_from_created", "from_user_id", "created_at"),
    )


class ItemRating(Base):
    __tablename__ = "item_ratings"

    id = Column(Integer, primary_key=True)
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False)
    item_id = Column(Integer, ForeignKey("items.id", ondelete="CASCADE"), nullable=False)
    from_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    stars = Column(Integer, nullable=False)
    comment = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint("deal_id", name="uq_item_rating_once_per_deal"),
        Index("ix_item_ratings_item_created", "item_id", "created_at"),
        Index("ix_item_ratings_from_created", "from_user_id", "created_at"),
    )



class ItemUnavailability(Base):
    __tablename__ = "item_unavailability"

    id = Column(Integer, primary_key=True)
    item_id = Column(Integer, ForeignKey("items.id", ondelete="CASCADE"), nullable=False, index=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    blocked_from = Column(DateTime, nullable=False, index=True)
    blocked_to = Column(DateTime, nullable=False, index=True)
    reason = Column(String(255), nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        Index("ix_item_unavailability_item_range", "item_id", "blocked_from", "blocked_to"),
    )


class ItemBooking(Base):
    __tablename__ = "item_bookings"

    id = Column(Integer, primary_key=True)
    item_id = Column(Integer, ForeignKey("items.id", ondelete="CASCADE"), nullable=False)
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="SET NULL"), nullable=True)  # null до подписания
    hold_from = Column(DateTime, nullable=False)
    hold_to = Column(DateTime, nullable=False)
    status = Column(String(16), default="HOLD_TEMP")  # HOLD_TEMP / CONFIRMED / RELEASED
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint("item_id", "hold_from", "hold_to", "status", name="uq_item_slot_status"),
    )


class EdoWallet(Base):
    __tablename__ = "edo_wallet"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    credits = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class DealBilling(Base):
    __tablename__ = "deal_billing"

    id = Column(Integer, primary_key=True)
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="CASCADE"), unique=True, nullable=False)
    edo_paid = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


# --------- NEW: Планировщик задач для таймаутов/автодействий ----------
class ScheduledJob(Base):
    __tablename__ = "scheduled_jobs"

    id = Column(Integer, primary_key=True)
    deal_id = Column(Integer, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False)
    job_type = Column(String(64), nullable=False)  # host_response_timeout / signing_deadline / rental_autostart / return_deadline / host_return_confirm_timeout
    run_at = Column(DateTime, nullable=False)
    payload = Column(JSON, nullable=False, default={})
    created_at = Column(DateTime, default=datetime.utcnow)
    done_at = Column(DateTime, nullable=True)

    __table_args__ = (
        Index("ix_jobs_due", "run_at"),
        Index("ix_jobs_deal_type", "deal_id", "job_type"),
    )
