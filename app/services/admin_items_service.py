from __future__ import annotations

from typing import Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.common.db_utils import commit_and_refresh
from app.db.models import (
    Category,
    Item,
    ItemCondition,
    ItemStatus,
    ModerationQueue,
    ModerationStatus,
    Section,
    Subcategory,
)


async def list_items_for_admin(
    db: AsyncSession,
    search_query: Optional[str],
    section_id: Optional[int],
    category_id: Optional[int],
    subcategory_id: Optional[int],
    min_price: Optional[float],
    max_price: Optional[float],
    condition: Optional[ItemCondition],
    status: Optional[ItemStatus],
    moderation_status: Optional[str],
    tags: Optional[str],
    sort_by: Optional[str],
    order_by: Optional[str],
    skip: int,
    limit: int,
):
    query = select(Item).options(
        selectinload(Item.photos),
        selectinload(Item.section),
        selectinload(Item.category),
        selectinload(Item.subcategory),
    )

    if search_query:
        pattern = f"%{search_query}%"
        query = query.where(
            (Item.title.ilike(pattern))
            | (Item.description.ilike(pattern))
            | (Item.address.ilike(pattern))
            | (Item.brand.ilike(pattern))
            | (Item.damage_description.ilike(pattern))
        )
    if section_id:
        query = query.where(Item.section_id == section_id)
    if category_id:
        query = query.where(Item.category_id == category_id)
    if subcategory_id:
        query = query.where(Item.subcategory_id == subcategory_id)
    if min_price is not None:
        query = query.where(
            (Item.price_hour >= min_price)
            | (Item.price_day >= min_price)
            | (Item.price_month >= min_price)
        )
    if max_price is not None:
        query = query.where(
            (Item.price_hour <= max_price)
            | (Item.price_day <= max_price)
            | (Item.price_month <= max_price)
        )
    if condition:
        query = query.where(Item.condition == condition)
    if status:
        query = query.where(Item.status == status)
    if moderation_status:
        try:
            status_value = ModerationStatus(moderation_status.lower())
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=f"Invalid moderation_status: {moderation_status}") from exc
        query = query.where(Item.moderation_status == status_value)
    if tags:
        for tag in tags.split(","):
            query = query.where(Item.tags.like(f"%{tag.strip()}%"))

    sortable_fields = {"created_at", "views_count", "price_hour", "price_day", "price_month"}
    if sort_by in sortable_fields:
        sort_column = getattr(Item, sort_by)
        query = query.order_by(sort_column.asc() if order_by == "asc" else sort_column.desc())
    else:
        query = query.order_by(Item.created_at.desc())

    result = await db.execute(query.offset(skip).limit(limit))
    return result.scalars().all()


async def resolve_taxonomy(
    db: AsyncSession,
    section_id: int | None,
    category_id: int | None,
    subcategory_id: int | None,
):
    section = category = subcategory = None

    if subcategory_id:
        subcategory = await db.get(Subcategory, subcategory_id)
        if not subcategory:
            raise HTTPException(404, detail="Подкатегория не найдена")
        category = await db.get(Category, subcategory.category_id)
        if not category:
            raise HTTPException(500, detail="Нарушена целостность: у подкатегории нет категории")
        section = await db.get(Section, category.section_id)
        if not section:
            raise HTTPException(500, detail="Нарушена целостность: у категории нет раздела")
        if category_id and category_id != category.id:
            raise HTTPException(422, detail="category_id не согласован с subcategory_id")
        if section_id and section_id != section.id:
            raise HTTPException(422, detail="section_id не согласован с subcategory_id")
    elif category_id:
        category = await db.get(Category, category_id)
        if not category:
            raise HTTPException(404, detail="Категория не найдена")
        section = await db.get(Section, category.section_id)
        if not section:
            raise HTTPException(500, detail="Нарушена целостность: у категории нет раздела")
        if section_id and section_id != section.id:
            raise HTTPException(422, detail="section_id не согласован с category_id")
    elif section_id:
        section = await db.get(Section, section_id)
        if not section:
            raise HTTPException(404, detail="Раздел не найден")

    return section, category, subcategory


async def set_item_taxonomy(
    db: AsyncSession,
    item_id: int,
    section_id: int | None,
    category_id: int | None,
    subcategory_id: int | None,
):
    item = await db.get(Item, item_id)
    if not item:
        raise HTTPException(404, detail="Объявление не найдено")

    section, category, subcategory = await resolve_taxonomy(db, section_id, category_id, subcategory_id)

    item.section_id = section.id if section else None
    item.category_id = category.id if category else None
    item.subcategory_id = subcategory.id if subcategory else None
    item.status = ItemStatus.MODERATION

    queue = (
        await db.execute(select(ModerationQueue).where(ModerationQueue.item_id == item.id))
    ).scalar_one_or_none()
    if not queue:
        queue = ModerationQueue(item_id=item.id, status=ModerationStatus.PENDING)
        db.add(queue)
    elif queue.status not in (ModerationStatus.APPROVED, ModerationStatus.REJECTED):
        queue.status = ModerationStatus.PENDING

    await commit_and_refresh(db, item)
    return {
        "ok": True,
        "item_id": item.id,
        "section_id": item.section_id,
        "category_id": item.category_id,
        "subcategory_id": item.subcategory_id,
    }


async def approve_item_for_admin(db: AsyncSession, item_id: int):
    item = await db.get(Item, item_id)
    if not item:
        raise HTTPException(404, detail="Объявление не найдено")
    if not item.section_id or not item.category_id or not item.subcategory_id:
        raise HTTPException(422, detail="Назначьте раздел/категорию/подкатегорию перед одобрением")

    item.status = ItemStatus.PUBLISHED
    item.moderation_status = ModerationStatus.APPROVED
    queue = (
        await db.execute(select(ModerationQueue).where(ModerationQueue.item_id == item.id))
    ).scalar_one_or_none()
    if queue:
        queue.status = ModerationStatus.APPROVED

    await commit_and_refresh(db, item)
    return {"ok": True}


async def reject_item_for_admin(db: AsyncSession, item_id: int, reason: str):
    item = await db.get(Item, item_id)
    if not item:
        raise HTTPException(404, detail="Объявление не найдено")

    normalized_reason = (reason or "").strip()
    if not normalized_reason:
        raise HTTPException(422, detail="Требуется указать причину отклонения")

    item.status = ItemStatus.ARCHIVED
    item.moderation_status = ModerationStatus.REJECTED
    item.rejection_reason = normalized_reason

    queue = (
        await db.execute(select(ModerationQueue).where(ModerationQueue.item_id == item.id))
    ).scalar_one_or_none()
    if queue:
        queue.status = ModerationStatus.REJECTED

    await db.commit()
    return {"ok": True}
