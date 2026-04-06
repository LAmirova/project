from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Category, Item, Section


async def items_by_category_stats(db: AsyncSession):
    result = await db.execute(
        select(Category.name, func.count(Item.id))
        .join(Item, Item.category_id == Category.id)
        .group_by(Category.name)
    )
    return [{"category": name, "count": count} for name, count in result.all()]


async def items_by_section_stats(db: AsyncSession):
    result = await db.execute(
        select(Section.name, func.count(Item.id))
        .join(Item, Item.section_id == Section.id)
        .group_by(Section.name)
    )
    return [{"section": name, "count": count} for name, count in result.all()]


async def items_by_status_stats(db: AsyncSession):
    result = await db.execute(select(Item.status, func.count(Item.id)).group_by(Item.status))
    return [{"status": status.value, "count": count} for status, count in result.all()]


async def average_prices_by_category_stats(db: AsyncSession):
    result = await db.execute(
        select(
            Category.name,
            func.avg(Item.price_hour),
            func.avg(Item.price_day),
            func.avg(Item.price_month),
        )
        .join(Item, Item.category_id == Category.id)
        .group_by(Category.name)
    )
    return [
        {
            "category": name,
            "avg_price_hour": avg_hour,
            "avg_price_day": avg_day,
            "avg_price_month": avg_month,
        }
        for name, avg_hour, avg_day, avg_month in result.all()
    ]
