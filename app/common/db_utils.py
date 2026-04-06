from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession


async def commit_and_refresh(db: AsyncSession, obj) -> None:
    await db.flush()
    await db.commit()
    await db.refresh(obj)
