from __future__ import annotations
from datetime import datetime, timedelta
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from ..db.models import Subscription

def _now():
    return datetime.utcnow()

async def get_active_until(session: AsyncSession, user_id: int) -> datetime | None:
    # The project stores subscription history as multiple rows per user.
    # Always take the latest one. Without LIMIT, scalar_one_or_none() may raise
    # MultipleResultsFound.
    q = (
        select(Subscription.active_until)
        .where(Subscription.user_id == user_id)
        .order_by(Subscription.active_until.desc())
        .limit(1)
    )
    res = await session.execute(q)
    return res.scalar_one_or_none()

async def is_active(session: AsyncSession, user_id: int) -> bool:
    au = await get_active_until(session, user_id)
    return bool(au and au > _now())

async def grant_days(session: AsyncSession, user_id: int, days: int):
    days = int(days)
    now = _now()
    current = await get_active_until(session, user_id)
    start = current if current and current > now else now
    new_until = start + timedelta(days=days)
    sub = Subscription(user_id=user_id, active_until=new_until)
    session.add(sub)
    await session.commit()
    return new_until

async def revoke(session: AsyncSession, user_id: int):
    await session.execute(delete(Subscription).where(Subscription.user_id==user_id))
    await session.commit()
