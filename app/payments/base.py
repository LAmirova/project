from __future__ import annotations
from dataclasses import dataclass

@dataclass
class PaymentLink:
    url: str
    provider: str
    external_id: str | None = None

class PaymentProvider:
    async def create_payment(
        self,
        payment_id: int,
        user_id: int,
        amount_rub: int,
        description: str,
        receipt_email: str | None = None,
    ) -> PaymentLink:
        raise NotImplementedError

    async def get_state(self, external_id: str) -> dict:
        """Optional: check payment status by provider external id."""
        raise NotImplementedError
