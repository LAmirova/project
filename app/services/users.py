from __future__ import annotations
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from ..db.models import User

async def upsert_user(session: AsyncSession, user_id: int, username: str | None, first_name: str | None, referrer_id: int | None = None):
    res = await session.execute(select(User).where(User.id == user_id))
    u = res.scalar_one_or_none()
    if u is None:
        u = User(id=user_id, username=username, first_name=first_name, referrer_id=referrer_id)
        session.add(u)
    else:
        # update basics
        u.username = username
        u.first_name = first_name
        # set referrer only once
        if u.referrer_id is None and referrer_id and referrer_id != user_id:
            u.referrer_id = referrer_id
    await session.commit()
    return u

async def get_user(session: AsyncSession, user_id: int) -> User | None:
    res = await session.execute(select(User).where(User.id == user_id))
    return res.scalar_one_or_none()

async def add_balance(session: AsyncSession, user_id: int, amount_rub: int):
    await session.execute(update(User).where(User.id==user_id).values(balance_rub=User.balance_rub + int(amount_rub)))
    await session.commit()

async def deduct_balance(session: AsyncSession, user_id: int, amount_rub: int):
    # safe clamp
    u = await get_user(session, user_id)
    if not u:
        return
    new_bal = max(0, int(u.balance_rub) - int(amount_rub))
    await session.execute(update(User).where(User.id==user_id).values(balance_rub=new_bal))
    await session.commit()

async def mark_invitee_discount_used(session: AsyncSession, user_id: int):
    await session.execute(update(User).where(User.id==user_id).values(invitee_discount_used=True))
    await session.commit()
