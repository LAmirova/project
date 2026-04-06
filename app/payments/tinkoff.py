from __future__ import annotations

import hashlib
from typing import Any

import httpx

from ..config import settings
from .base import PaymentProvider, PaymentLink


class TinkoffAcquiringProvider(PaymentProvider):
    """T‑Bank (Tinkoff) internet-acquiring via securepay.tinkoff.ru API."""

    INIT_URL = "https://securepay.tinkoff.ru/v2/Init"
    GET_STATE_URL = "https://securepay.tinkoff.ru/v2/GetState"

    def __init__(self) -> None:
        if not settings.TINKOFF_TERMINAL_KEY or not settings.TINKOFF_PASSWORD:
            raise RuntimeError("TINKOFF_TERMINAL_KEY / TINKOFF_PASSWORD are not set")

    @staticmethod
    def _make_token(payload: dict[str, Any], password: str) -> str:
        """Create Token as per docs: flat root fields + Password, sorted, concat values, sha256."""
        flat: dict[str, str] = {}
        for k, v in payload.items():
            if k == "Token":
                continue
            if v is None:
                continue
            if isinstance(v, (dict, list)):
                continue
            flat[k] = str(v)
        flat["Password"] = password
        concat = "".join(flat[k] for k in sorted(flat.keys()))
        return hashlib.sha256(concat.encode("utf-8")).hexdigest()

    async def create_payment(
        self,
        payment_id: int,
        user_id: int,
        amount_rub: int,
        description: str,
        receipt_email: str | None = None,
    ) -> PaymentLink:
        amount_kop = int(amount_rub) * 100
        order_id = f"TURBO-{payment_id}"

        body: dict[str, Any] = {
            "TerminalKey": settings.TINKOFF_TERMINAL_KEY,
            "Amount": amount_kop,
            "OrderId": order_id,
            "Description": description,
            # URL'ы можно оставить пустыми, но многие ЛК требуют их заполнить
            "SuccessURL": settings.SUCCESS_URL or "https://example.com/success",
            "FailURL": settings.FAIL_URL or "https://example.com/fail",
            # Удобно хранить телеграм-id в данных платежа
            "DATA": {"tg_user_id": str(user_id), "internal_payment_id": str(payment_id)},
        }
        # В Token вложенные объекты (DATA) не участвуют
        body["Token"] = self._make_token(body, settings.TINKOFF_PASSWORD)

        async with httpx.AsyncClient(timeout=25) as client:
            r = await client.post(self.INIT_URL, json=body)
            r.raise_for_status()
            data = r.json()

        if not data.get("Success"):
            # Example fields: Message, Details, ErrorCode
            raise RuntimeError(f"Tinkoff Init failed: {data.get('Message')} ({data.get('ErrorCode')})")

        return PaymentLink(
            url=data.get("PaymentURL"),
            provider="tinkoff",
            external_id=str(data.get("PaymentId")) if data.get("PaymentId") is not None else None,
        )

    async def get_state(self, external_id: str) -> dict:
        body: dict[str, Any] = {
            "TerminalKey": settings.TINKOFF_TERMINAL_KEY,
            "PaymentId": external_id,
        }
        body["Token"] = self._make_token(body, settings.TINKOFF_PASSWORD)
        async with httpx.AsyncClient(timeout=25) as client:
            r = await client.post(self.GET_STATE_URL, json=body)
            r.raise_for_status()
            return r.json()
