from __future__ import annotations

import enum
from datetime import datetime

from sqlalchemy import JSON, Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy import Enum as SAEnum

from app.db.base import Base


class SigningStatus(str, enum.Enum):
    PENDING = "pending"
    OTP_SENT = "otp_sent"
    VERIFIED = "verified"
    SIGNED = "signed"
    CANCELED = "canceled"
    EXPIRED = "expired"


class SigningSession(Base):
    __tablename__ = "signing_sessions"

    id = Column(Integer, primary_key=True)
    token = Column(String(64), unique=True, index=True, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    target_phone = Column(String(20), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_hash = Column(String(64), nullable=False)
    otp_hash = Column(String(128), nullable=True)
    otp_expires_at = Column(DateTime, nullable=True)
    status = Column(
        SAEnum(
            SigningStatus,
            name="signingstatus",
            values_callable=lambda enum_cls: [e.value for e in enum_cls],
        ),
        default=SigningStatus.PENDING,
        nullable=False,
    )
    created_at = Column(DateTime, default=datetime.utcnow)
    signed_at = Column(DateTime, nullable=True)
    signer_ip = Column(String(64), nullable=True)
    user_agent = Column(Text, nullable=True)
    audit_id = Column(String(64), nullable=True)
    meta = Column(JSON, nullable=True)
    deal_id = Column(Integer, ForeignKey("deals.id"), nullable=True)
    deal_document_id = Column(Integer, ForeignKey("deal_documents.id"), nullable=True)


class SignedDocument(Base):
    __tablename__ = "signed_documents"

    id = Column(Integer, primary_key=True)
    session_id = Column(Integer, ForeignKey("signing_sessions.id"), unique=True, nullable=False)
    file_hash = Column(String(64), nullable=False)
    signed_pdf_path = Column(String(512), nullable=False)
    audit_pdf_path = Column(String(512), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
