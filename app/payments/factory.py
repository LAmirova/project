from __future__ import annotations
from ..config import settings
from .manual import ManualPaymentProvider
from .base import PaymentProvider
from .tinkoff import TinkoffAcquiringProvider

def get_provider() -> PaymentProvider:
    if not settings.PAYMENTS_ENABLED:
        return ManualPaymentProvider()
    provider = (settings.PAYMENT_PROVIDER or "").lower().strip()
    if provider in ("tinkoff", "tbank", "t-business", "t_business"):
        return TinkoffAcquiringProvider()
    return ManualPaymentProvider()
