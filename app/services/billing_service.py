from __future__ import annotations

import uuid
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas import PackageBuyIn, PaymentOut

MOCK_PROVIDER = "yookassa"
EDO_PACKAGE_PREFIX = "edo-"
EDO_PACKAGE_PRICE = 99.0
EDO_DEAL_PRICE = 149.0


def build_mock_payment(amount: Optional[float] = None) -> PaymentOut:
    payment_id = uuid.uuid4().hex
    return PaymentOut(
        id=payment_id,
        status="pending",
        confirmation_url=f"https://example.com/mock-payment/{payment_id}",
        amount=amount,
        currency="RUB",
        provider=MOCK_PROVIDER,
    )


def calculate_package_amount(payload: PackageBuyIn) -> float:
    package_code = (payload.package_code or "").strip().lower()
    if package_code.startswith(EDO_PACKAGE_PREFIX):
        return EDO_PACKAGE_PRICE * max(1, payload.quantity)
    return 0.0


async def buy_package(
    payload: PackageBuyIn,
    db: AsyncSession,
    current_user,
) -> PaymentOut:
    del db, current_user
    return build_mock_payment(amount=calculate_package_amount(payload))


async def pay_deal_edo(
    deal_id: int,
    db: AsyncSession,
    current_user,
) -> PaymentOut:
    del deal_id, db, current_user
    return build_mock_payment(amount=EDO_DEAL_PRICE)
