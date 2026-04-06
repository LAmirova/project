from __future__ import annotations

from typing import Optional

from pydantic import BaseModel


class SignSessionCreate(BaseModel):
    target_phone: str
    deal_id: Optional[int] = None
    deal_document_id: Optional[int] = None


class SignSendCodeIn(BaseModel):
    token: str


class SignVerifyIn(BaseModel):
    token: str
    code: str


class SignFinalizeIn(BaseModel):
    token: str


class DealSignSessionIn(BaseModel):
    role: str
