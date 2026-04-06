from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import HTTPException, Response, status
from jinja2 import BaseLoader, Environment
from sqlalchemy import desc, exists, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from weasyprint import HTML

from app.db.models import Template, TemplateVariable
from app.db.schemas import TemplateCreate, TemplateResponse, TemplateUpdate, TemplateVariableDef

env = Environment(loader=BaseLoader(), autoescape=True)
env.filters.update(
    {
        "upper": lambda s: (s or "").upper(),
        "lower": lambda s: (s or "").lower(),
        "trim": lambda s: (s or "").strip(),
    }
)


def template_to_response_obj(template: Template) -> TemplateResponse:
    return TemplateResponse(
        id=template.id,
        name=template.name,
        html_content=template.html_content,
        meta_json=template.meta_json or {},
        created_at=template.created_at,
        updated_at=template.updated_at,
        variables=[
            TemplateVariableDef(
                name=variable.name,
                vtype=variable.vtype,
                description=variable.description or None,
                required=bool(variable.required),
            )
            for variable in (template.variables or [])
        ],
    )


async def load_template(db: AsyncSession, template_id: int) -> Template:
    result = await db.execute(
        select(Template).options(selectinload(Template.variables)).where(Template.id == template_id)
    )
    template = result.scalars().first()
    if not template:
        raise HTTPException(status_code=404, detail="Шаблон не найден")
    return template


async def replace_variables(db: AsyncSession, template: Template, variables: List[TemplateVariableDef]):
    await db.execute(text("DELETE FROM template_variables WHERE template_id = :tid"), {"tid": template.id})
    for variable in (variables or []):
        db.add(
            TemplateVariable(
                template_id=template.id,
                name=variable.name,
                vtype=variable.vtype,
                description=variable.description or "",
                required=bool(variable.required),
                default=None,
            )
        )
    await db.flush()


async def list_templates(db: AsyncSession, q: Optional[str]):
    stmt = select(Template).options(selectinload(Template.variables))
    if q:
        stmt = stmt.where(Template.name.ilike(f"%{q}%"))
    stmt = stmt.order_by(desc(Template.updated_at))
    items = (await db.execute(stmt)).scalars().all()
    return [template_to_response_obj(template) for template in items]


async def create_template(db: AsyncSession, payload: TemplateCreate) -> TemplateResponse:
    name = (payload.name or "").strip()
    if not name:
        raise HTTPException(status_code=422, detail="Имя шаблона не может быть пустым")

    exists_query = await db.execute(select(exists().where(Template.name == name)))
    if exists_query.scalar():
        raise HTTPException(status_code=400, detail="Шаблон с таким именем уже существует")

    template = Template(name=name, html_content=payload.html_content, meta_json=payload.meta_json or {})
    db.add(template)
    await db.flush()
    await replace_variables(db, template, payload.variables or [])
    await db.commit()
    await db.refresh(template)
    return template_to_response_obj(template)


async def get_template(db: AsyncSession, template_id: int) -> TemplateResponse:
    template = await load_template(db, template_id)
    return template_to_response_obj(template)


async def update_template(db: AsyncSession, template_id: int, payload: TemplateUpdate) -> TemplateResponse:
    template = await load_template(db, template_id)

    if payload.name is not None:
        new_name = payload.name.strip()
        if not new_name:
            raise HTTPException(status_code=422, detail="Имя шаблона не может быть пустым")
        if new_name != template.name:
            exists_query = await db.execute(
                select(exists().where(Template.name == new_name).where(Template.id != template.id))
            )
            if exists_query.scalar():
                raise HTTPException(status_code=400, detail="Другое имя уже занято")
            template.name = new_name

    if payload.html_content is not None:
        template.html_content = payload.html_content
    if payload.meta_json is not None:
        template.meta_json = payload.meta_json
    if payload.variables is not None:
        await replace_variables(db, template, payload.variables)

    await db.flush()
    await db.commit()
    await db.refresh(template)
    return template_to_response_obj(template)


async def delete_template(db: AsyncSession, template_id: int):
    template = await load_template(db, template_id)
    await db.delete(template)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def resolve_dotpath(data: Any, path: str) -> Any:
    current = data
    for part in (path or "").split("."):
        if part == "":
            return None
        if isinstance(current, dict):
            current = current.get(part)
        else:
            current = getattr(current, part, None)
        if current is None:
            return None
    return current


def validate_required_variables(variables: List[TemplateVariableDef], data: Dict[str, Any]) -> List[str]:
    missing: List[str] = []
    required_defs = [variable for variable in (variables or []) if getattr(variable, "required", False)]
    if not required_defs:
        return missing

    for variable in required_defs:
        value = resolve_dotpath(data, variable.name)
        if value is None or (isinstance(value, str) and value.strip() == ""):
            missing.append(variable.name)

    seen = set()
    unique_missing = []
    for name in missing:
        if name not in seen:
            unique_missing.append(name)
            seen.add(name)
    return unique_missing


async def render_template_pdf(
    db: AsyncSession,
    template_id: int,
    data: Optional[Dict[str, Any]],
):
    template = await load_template(db, template_id)
    incoming = data or {}
    missing = validate_required_variables(
        [
            TemplateVariableDef(
                name=variable.name,
                vtype=variable.vtype,
                description=variable.description or None,
                required=bool(variable.required),
            )
            for variable in (template.variables or [])
        ],
        incoming,
    )
    if missing:
        raise HTTPException(
            status_code=422,
            detail={"message": "Отсутствуют обязательные переменные", "missing": missing},
        )

    try:
        rendered_html = env.from_string(template.html_content).render(**incoming)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Ошибка Jinja: {exc}") from exc

    a4_html = (
        '<!doctype html><html><head><meta charset="utf-8">'
        '<style>@page { size: A4; margin: 10mm; }</style></head><body>'
        f"{rendered_html}</body></html>"
    )
    try:
        pdf_bytes = HTML(string=a4_html, base_url=".").write_pdf()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Ошибка PDF: {exc}") from exc

    filename = f"template_{template_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
