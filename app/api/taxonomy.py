from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin_user
from app.db.base import get_db
from app.db.models import User
from app.services.taxonomy_service import CategoryCreate
from app.services.taxonomy_service import CategoryOut
from app.services.taxonomy_service import SecNode
from app.services.taxonomy_service import SectionCreate
from app.services.taxonomy_service import SectionOut
from app.services.taxonomy_service import SubcategoryCreate
from app.services.taxonomy_service import SubcategoryOut
from app.services.taxonomy_service import create_category_admin
from app.services.taxonomy_service import create_section_admin
from app.services.taxonomy_service import create_subcategory_admin
from app.services.taxonomy_service import list_categories_admin
from app.services.taxonomy_service import list_sections_admin
from app.services.taxonomy_service import list_subcategories_admin
from app.services.taxonomy_service import public_categories_list
from app.services.taxonomy_service import public_sections_list
from app.services.taxonomy_service import public_subcategories_list
from app.services.taxonomy_service import public_tree_list

router = APIRouter(prefix="/admin/taxonomy", tags=["Admin/Taxonomy"])


@router.get("/sections", response_model=list[SectionOut])
async def list_sections(
    q: str | None = Query(None, description="Поиск по названию"),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await list_sections_admin(db=db, q=q)


@router.post("/sections", response_model=SectionOut, status_code=201)
async def create_section(
    payload: SectionCreate,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await create_section_admin(db=db, payload=payload)


@router.get("/categories", response_model=list[CategoryOut])
async def list_categories(
    section_id: int = Query(..., description="ID раздела"),
    q: str | None = Query(None, description="Поиск по названию"),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await list_categories_admin(db=db, section_id=section_id, q=q)


@router.post("/categories", response_model=CategoryOut, status_code=201)
async def create_category(
    payload: CategoryCreate,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await create_category_admin(db=db, payload=payload)


@router.get("/subcategories", response_model=list[SubcategoryOut])
async def list_subcategories(
    category_id: int = Query(..., description="ID категории"),
    q: str | None = Query(None, description="Поиск по названию"),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await list_subcategories_admin(db=db, category_id=category_id, q=q)


@router.post("/subcategories", response_model=SubcategoryOut, status_code=201)
async def create_subcategory(
    payload: SubcategoryCreate,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await create_subcategory_admin(db=db, payload=payload)


public_router = APIRouter(prefix="/taxonomy", tags=["Taxonomy"])


@public_router.get("/sections", response_model=list[SectionOut])
async def public_sections(db: AsyncSession = Depends(get_db)):
    return await public_sections_list(db=db)


@public_router.get("/categories", response_model=list[CategoryOut])
async def public_categories(
    section_id: int = Query(..., description="ID раздела"),
    db: AsyncSession = Depends(get_db),
):
    return await public_categories_list(db=db, section_id=section_id)


@public_router.get("/subcategories", response_model=list[SubcategoryOut])
async def public_subcategories(
    category_id: int = Query(..., description="ID категории"),
    db: AsyncSession = Depends(get_db),
):
    return await public_subcategories_list(db=db, category_id=category_id)


@public_router.get("/tree", response_model=list[SecNode])
async def public_tree(db: AsyncSession = Depends(get_db)):
    return await public_tree_list(db=db)
