from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..db.models import Payment
from .subscriptions import grant_days
from .users import add_balance, mark_invitee_discount_used, get_user
from .proxy_pool import assign_proxy


async def mark_payment_paid(session: AsyncSession, payment: Payment) -> None:
    """Idempotently mark payment paid and apply business effects."""
    if payment.status == "paid":
        return

    payment.status = "paid"
    await session.commit()

    # subscription 30 days
    await grant_days(session, payment.user_id, 30)
    await assign_proxy(session, payment.user_id)

    # referral bonuses (only on first purchase of invitee)
    u = await get_user(session, payment.user_id)
    if u and u.referrer_id:
        await add_balance(session, u.referrer_id, settings.REFERRAL_DISCOUNT_INVITER_RUB)
        await mark_invitee_discount_used(session, u.id)


async def get_payment(session: AsyncSession, payment_id: int) -> Payment | None:
    res = await session.execute(select(Payment).where(Payment.id == payment_id))
    return res.scalar_one_or_none()
