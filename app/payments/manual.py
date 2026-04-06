from __future__ import annotations
from .base import PaymentProvider, PaymentLink

class ManualPaymentProvider(PaymentProvider):
    async def create_payment(self, payment_id: int, user_id: int, amount_rub: int, description: str, receipt_email: str | None = None) -> PaymentLink:
        # No real payment yet; return placeholder url
        return PaymentLink(url="(эквайринг в процессе подключения)", provider="manual", external_id=None)

    async def get_state(self, external_id: str) -> dict:
        return {"Status": "UNKNOWN", "Success": False}
