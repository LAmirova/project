from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin_user
from app.db.base import get_db
from app.db.models import User
from app.db.schemas import TemplateCreate, TemplateResponse, TemplateUpdate
from app.services.template_service import create_template
from app.services.template_service import delete_template
from app.services.template_service import get_template
from app.services.template_service import list_templates
from app.services.template_service import render_template_pdf
from app.services.template_service import update_template

router = APIRouter(prefix="/admin/templates", tags=["Admin/Templates"])


@router.get("", response_model=List[TemplateResponse])
async def admin_list_templates(
    q: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await list_templates(db=db, q=q)


@router.post("", response_model=TemplateResponse, status_code=status.HTTP_201_CREATED)
async def admin_create_template(
    payload: TemplateCreate,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await create_template(db=db, payload=payload)


@router.get("/{template_id}", response_model=TemplateResponse)
async def admin_get_template(
    template_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await get_template(db=db, template_id=template_id)


@router.put("/{template_id}", response_model=TemplateResponse)
async def admin_update_template(
    template_id: int,
    payload: TemplateUpdate,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await update_template(db=db, template_id=template_id, payload=payload)


@router.delete("/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_template(
    template_id: int,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await delete_template(db=db, template_id=template_id)


@router.post("/{template_id}/render_pdf")
async def admin_render_pdf(
    template_id: int,
    data: Optional[Dict[str, Any]] = None,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(get_current_admin_user),
):
    return await render_template_pdf(db=db, template_id=template_id, data=data)
