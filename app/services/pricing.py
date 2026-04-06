from __future__ import annotations
from dataclasses import dataclass
from ..config import settings

@dataclass
class PriceQuote:
    base: int
    invitee_discount: int
    balance_apply: int
    total: int

def quote_price(user_balance_rub: int, invitee_discount_available: bool) -> PriceQuote:
    base = int(settings.BASE_PRICE_RUB)
    invitee_discount = int(settings.REFERRAL_DISCOUNT_INVITEE_RUB) if invitee_discount_available else 0
    subtotal = max(0, base - invitee_discount)
    balance_apply = min(user_balance_rub, subtotal)
    total = max(0, subtotal - balance_apply)
    return PriceQuote(base=base, invitee_discount=invitee_discount, balance_apply=balance_apply, total=total)
