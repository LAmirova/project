from __future__ import annotations

from typing import List

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.pydantic_compat import model_validate_compat
from app.db.models import Category, Section, Subcategory

try:
    from pydantic import ConfigDict

    class ORMBase(BaseModel):
        model_config = ConfigDict(from_attributes=True)
except Exception:
    class ORMBase(BaseModel):
        class Config:
            orm_mode = True


class SectionOut(ORMBase):
    id: int
    name: str


class CategoryOut(ORMBase):
    id: int
    name: str
    section_id: int


class SubcategoryOut(ORMBase):
    id: int
    name: str
    category_id: int


class SectionCreate(ORMBase):
    name: str


class CategoryCreate(ORMBase):
    name: str
    section_id: int


class SubcategoryCreate(ORMBase):
    name: str
    category_id: int


class SubNode(ORMBase):
    id: int
    name: str


class CatNode(ORMBase):
    id: int
    name: str
    subcategories: List[SubNode] = []


class SecNode(ORMBase):
    id: int
    name: str
    categories: List[CatNode] = []


async def list_sections_admin(db: AsyncSession, q: str | None):
    stmt = select(Section).order_by(Section.name)
    if q:
        stmt = stmt.where(Section.name.ilike(f"%{q}%"))
    return (await db.execute(stmt)).scalars().all()


async def create_section_admin(db: AsyncSession, payload: SectionCreate):
    exists = (await db.execute(select(Section).where(Section.name == payload.name))).scalar_one_or_none()
    if exists:
        raise HTTPException(409, detail="Раздел с таким именем уже существует")
    section = Section(name=payload.name)
    db.add(section)
    await db.flush()
    return section


async def list_categories_admin(db: AsyncSession, section_id: int, q: str | None):
    if not await db.get(Section, section_id):
        raise HTTPException(404, detail="Раздел не найден")
    stmt = select(Category).where(Category.section_id == section_id).order_by(Category.name)
    if q:
        stmt = stmt.where(Category.name.ilike(f"%{q}%"))
    return (await db.execute(stmt)).scalars().all()


async def create_category_admin(db: AsyncSession, payload: CategoryCreate):
    section = await db.get(Section, payload.section_id)
    if not section:
        raise HTTPException(404, detail="Раздел не найден")

    duplicate = (
        await db.execute(
            select(Category).where(
                Category.section_id == payload.section_id,
                Category.name == payload.name,
            )
        )
    ).scalar_one_or_none()
    if duplicate:
        raise HTTPException(409, detail="Категория с таким именем уже существует в разделе")

    category = Category(name=payload.name, section_id=payload.section_id)
    db.add(category)
    await db.flush()
    return category


async def list_subcategories_admin(db: AsyncSession, category_id: int, q: str | None):
    if not await db.get(Category, category_id):
        raise HTTPException(404, detail="Категория не найдена")
    stmt = select(Subcategory).where(Subcategory.category_id == category_id).order_by(Subcategory.name)
    if q:
        stmt = stmt.where(Subcategory.name.ilike(f"%{q}%"))
    return (await db.execute(stmt)).scalars().all()


async def create_subcategory_admin(db: AsyncSession, payload: SubcategoryCreate):
    category = await db.get(Category, payload.category_id)
    if not category:
        raise HTTPException(404, detail="Категория не найдена")

    duplicate = (
        await db.execute(
            select(Subcategory).where(
                Subcategory.category_id == payload.category_id,
                Subcategory.name == payload.name,
            )
        )
    ).scalar_one_or_none()
    if duplicate:
        raise HTTPException(409, detail="Подкатегория с таким именем уже существует в категории")

    subcategory = Subcategory(name=payload.name, category_id=payload.category_id)
    db.add(subcategory)
    await db.flush()
    return subcategory


async def public_sections_list(db: AsyncSession):
    return (await db.execute(select(Section).order_by(Section.name))).scalars().all()


async def public_categories_list(db: AsyncSession, section_id: int):
    stmt = select(Category).where(Category.section_id == section_id).order_by(Category.name)
    return (await db.execute(stmt)).scalars().all()


async def public_subcategories_list(db: AsyncSession, category_id: int):
    stmt = select(Subcategory).where(Subcategory.category_id == category_id).order_by(Subcategory.name)
    return (await db.execute(stmt)).scalars().all()


async def public_tree_list(db: AsyncSession):
    sections = (await db.execute(select(Section).order_by(Section.name))).scalars().all()
    categories = (await db.execute(select(Category).order_by(Category.name))).scalars().all()
    subs = (await db.execute(select(Subcategory).order_by(Subcategory.name))).scalars().all()

    cats_by_section: dict[int, list[Category]] = {}
    for category in categories:
        cats_by_section.setdefault(category.section_id, []).append(category)

    subs_by_cat: dict[int, list[Subcategory]] = {}
    for subcategory in subs:
        subs_by_cat.setdefault(subcategory.category_id, []).append(subcategory)

    out: list[SecNode] = []
    for section in sections:
        cat_nodes: list[CatNode] = []
        for category in cats_by_section.get(section.id, []):
            sub_nodes = [model_validate_compat(SubNode, sub) for sub in subs_by_cat.get(category.id, [])]
            cat_nodes.append(CatNode(id=category.id, name=category.name, subcategories=sub_nodes))
        out.append(SecNode(id=section.id, name=section.name, categories=cat_nodes))
    return out
