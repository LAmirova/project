from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, Request
from jinja2 import BaseLoader, Environment
from sqlalchemy import and_, desc, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from weasyprint import HTML

from app.db.models import (
    Chat,
    ChatParticipant,
    ChatType,
    Item,
    PassportData,
    Template,
    TemplateVariable,
    User,
)
from app.db.models_deals import (
    Deal,
    DealDocument,
    DealEvent,
    DealEventType,
    DealPriceOffer,
    DealStatus,
    ItemBooking,
    ItemUnavailability,
    MediaPhase,
    ScheduledJob,
    SignMethod,
    TariffType,
)

DEFAULT_CONTRACT_TEMPLATE_NAME = "Договор аренды по умолчанию"
DEALS_DIR = os.path.join("uploads", "deals")
os.makedirs(DEALS_DIR, exist_ok=True)

HOURS_IN_DAY = 24
DAYS_IN_MONTH = 30
HOURS_IN_MONTH = HOURS_IN_DAY * DAYS_IN_MONTH

T_HOST_RESPONSE_HOURS = 24
T_SIGNING_DEADLINE_HOURS = 24
GRACE_RENTAL_START_MIN = 120
T_HOST_RETURN_CONFIRM_HOURS = 24


async def get_or_create_private_chat(
    session: AsyncSession, item_id: int, owner_id: int, renter_id: int
) -> int:
    res = await session.execute(
        select(Chat).where(Chat.type == ChatType.PRIVATE, Chat.item_id == item_id)
    )
    chats = res.scalars().all()
    for ch in chats:
        parts_res = await session.execute(
            select(ChatParticipant).where(ChatParticipant.chat_id == ch.id)
        )
        parts = {p.user_id for p in parts_res.scalars().all()}
        if {owner_id, renter_id}.issubset(parts):
            return ch.id
    new_chat = Chat(type=ChatType.PRIVATE, item_id=item_id)
    session.add(new_chat)
    await session.flush()
    session.add_all(
        [
            ChatParticipant(chat_id=new_chat.id, user_id=owner_id),
            ChatParticipant(chat_id=new_chat.id, user_id=renter_id),
        ]
    )
    return new_chat.id


def duration_hours(start_at: datetime, end_at: datetime) -> float:
    if end_at <= start_at:
        raise HTTPException(status_code=422, detail="end_at must be after start_at")
    return (end_at - start_at).total_seconds() / 3600.0


def calc_price_for_item(item: Item, start_at: datetime, end_at: datetime) -> Dict[str, Any]:
    hours = duration_hours(start_at, end_at)
    if item.price_month:
        total = (hours / HOURS_IN_MONTH) * float(item.price_month)
        basis = "MONTHLY"
    elif item.price_day:
        total = (hours / HOURS_IN_DAY) * float(item.price_day)
        basis = "DAILY"
    elif item.price_hour:
        total = hours * float(item.price_hour)
        basis = "HOURLY"
    else:
        raise HTTPException(422, "У предмета не заданы тарифы")
    return {
        "total": round(total, 2),
        "basis": basis,
        "breakdown": {
            "hours": hours,
            "price_hour": item.price_hour,
            "price_day": item.price_day,
            "price_month": item.price_month,
        },
    }


async def has_active_overlap(
    db: AsyncSession, item_id: int, start_at: datetime, end_at: datetime
) -> bool:
    q1 = await db.execute(
        select(ItemBooking.id)
        .where(
            ItemBooking.item_id == item_id,
            ItemBooking.status.in_(["HOLD_TEMP", "CONFIRMED"]),
            and_(ItemBooking.hold_from < end_at, ItemBooking.hold_to > start_at),
        )
        .limit(1)
    )
    if q1.scalar_one_or_none() is not None:
        return True

    q2 = await db.execute(
        select(ItemUnavailability.id)
        .where(
            ItemUnavailability.item_id == item_id,
            and_(
                ItemUnavailability.blocked_from < end_at,
                ItemUnavailability.blocked_to > start_at,
            ),
        )
        .limit(1)
    )
    return q2.scalar_one_or_none() is not None


async def schedule_job(
    db: AsyncSession,
    deal_id: int,
    job_type: str,
    run_at: datetime,
    payload: Optional[Dict[str, Any]] = None,
) -> None:
    db.add(
        ScheduledJob(
            deal_id=deal_id, job_type=job_type, run_at=run_at, payload=payload or {}
        )
    )


async def cancel_job(db: AsyncSession, deal_id: int, job_type: str) -> None:
    await db.execute(
        update(ScheduledJob)
        .where(
            ScheduledJob.deal_id == deal_id,
            ScheduledJob.job_type == job_type,
            ScheduledJob.done_at.is_(None),
        )
        .values(done_at=datetime.utcnow())
    )


async def get_pending_offer(db: AsyncSession, deal_id: int) -> Optional[DealPriceOffer]:
    res = await db.execute(
        select(DealPriceOffer)
        .where(DealPriceOffer.deal_id == deal_id, DealPriceOffer.status == "pending")
        .order_by(desc(DealPriceOffer.created_at), desc(DealPriceOffer.id))
        .limit(1)
    )
    return res.scalars().first()


async def get_latest_offer(db: AsyncSession, deal_id: int) -> Optional[DealPriceOffer]:
    res = await db.execute(
        select(DealPriceOffer)
        .where(DealPriceOffer.deal_id == deal_id)
        .order_by(desc(DealPriceOffer.created_at), desc(DealPriceOffer.id))
        .limit(1)
    )
    return res.scalars().first()


def passport_complete(pd: Optional[PassportData]) -> bool:
    if not pd:
        return False
    required_fields = [
        "series_number",
        "last_name",
        "first_name",
        "middle_name",
        "birth_date",
        "birth_place",
        "gender",
        "issue_date",
        "issue_authority",
        "division_code",
    ]
    for field_name in required_fields:
        value = getattr(pd, field_name, None)
        if value is None:
            return False
        if isinstance(value, str) and not value.strip():
            return False
    return True


def passport_to_dict(pd: Optional[PassportData]) -> dict:
    if not pd:
        return {}
    return {col.name: getattr(pd, col.name) for col in PassportData.__table__.columns}


def normalize_tariff(value: str) -> TariffType:
    if not isinstance(value, str):
        raise HTTPException(status_code=422, detail="tariff_type must be a string")
    x = value.strip().lower()
    aliases = {
        "hour": "hourly",
        "hours": "hourly",
        "hourly": "hourly",
        "day": "daily",
        "days": "daily",
        "daily": "daily",
        "month": "monthly",
        "months": "monthly",
        "monthly": "monthly",
    }
    norm = aliases.get(x, x)
    try:
        return TariffType(norm)
    except Exception:
        allowed = ", ".join(t.value for t in TariffType)
        raise HTTPException(
            status_code=422,
            detail=f"Invalid tariff_type: {value!r}. Allowed: {allowed}",
        )


def first_key(d: Dict[str, Any], *keys: str) -> Any:
    for key in keys:
        if key in d and d[key] not in (None, ""):
            return d[key]
    return None


def parse_iso(dt: str) -> datetime:
    raw = str(dt).strip()
    obj = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    if obj.tzinfo is not None:
        obj = obj.astimezone(timezone.utc).replace(tzinfo=None)
    return obj


def flatten_possible_wrappers(payload: dict) -> dict:
    out = dict(payload)
    for key in ("deal", "data", "payload"):
        inner = out.get(key)
        if isinstance(inner, dict):
            out = {**out, **inner}
    return out


async def load_any_payload(request: Request) -> dict:
    payload: dict = {}
    try:
        raw = await request.body()
        if raw:
            try:
                parsed = json.loads(raw.decode("utf-8"))
                if isinstance(parsed, dict):
                    payload.update(parsed)
            except Exception:
                pass
    except Exception:
        pass

    if not payload:
        try:
            form = await request.form()
            if form:
                payload.update(dict(form))
        except Exception:
            pass

    if not payload:
        q = dict(request.query_params)
        if q:
            payload.update(q)

    return flatten_possible_wrappers(payload)


def deal_docs_dir(deal_id: int) -> str:
    path = os.path.join(DEALS_DIR, str(deal_id), "documents")
    os.makedirs(path, exist_ok=True)
    return path


def media_path(deal_id: int, phase: MediaPhase, filename: str) -> str:
    base = os.path.join(DEALS_DIR, str(deal_id), "media", phase.value)
    os.makedirs(base, exist_ok=True)
    return os.path.join(base, filename)


def render_contract_html(
    deal: Deal,
    item: Item,
    owner: User,
    renter: User,
    owner_pd: Optional[PassportData],
    renter_pd: Optional[PassportData],
    html_src: str,
    variables: List[TemplateVariable],
) -> str:
    env = Environment(loader=BaseLoader(), autoescape=False)
    data = {
        "deal": {
            "id": deal.id,
            "start_at": deal.start_at.strftime("%d.%m.%Y %H:%M") if deal.start_at else "",
            "end_at": deal.end_at.strftime("%d.%m.%Y %H:%M") if deal.end_at else "",
            "price": deal.price_total,
            "currency": deal.price_currency,
            "basis": deal.price_basis,
        },
        "item": {
            "id": item.id,
            "title": item.title,
            "description": item.description,
            "address": item.address,
            "condition": getattr(item.condition, "value", str(item.condition)),
            "brand": item.brand,
            "serial_number": item.serial_number,
        },
        "owner": {
            "id": owner.id,
            "phone": owner.phone,
            "passport": passport_to_dict(owner_pd),
        },
        "renter": {
            "id": renter.id,
            "phone": renter.phone,
            "passport": passport_to_dict(renter_pd),
        },
    }
    tmpl = env.from_string(html_src)
    return tmpl.render(**data)


async def generate_contract_for_deal(
    db: AsyncSession,
    deal: Deal,
    template: Template,
    item: Item,
    owner: User,
    renter: User,
    owner_pd: Optional[PassportData],
    renter_pd: Optional[PassportData],
) -> None:
    html = render_contract_html(
        deal=deal,
        item=item,
        owner=owner,
        renter=renter,
        owner_pd=owner_pd,
        renter_pd=renter_pd,
        html_src=template.html_content,
        variables=template.variables or [],
    )

    os.makedirs(deal_docs_dir(deal.id), exist_ok=True)
    pdf_path = os.path.join(deal_docs_dir(deal.id), f"contract_{deal.id}_v1.pdf")
    HTML(string=html).write_pdf(pdf_path)

    doc = DealDocument(
        deal_id=deal.id,
        type="CONTRACT",
        version=1,
        file_path=pdf_path,
        sign_method=SignMethod.MANUAL,
    )
    db.add(doc)
    await db.flush()
    deal.contract_document_id = doc.id
    deal.status = DealStatus.CONTRACT_DRAFTED
    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=deal.owner_id,
            type=DealEventType.CONTRACT_GENERATED,
            payload={"path": pdf_path},
        )
    )


async def get_default_contract_template(db: AsyncSession) -> Template:
    t_res = await db.execute(
        select(Template).where(Template.name == DEFAULT_CONTRACT_TEMPLATE_NAME)
    )
    template = t_res.scalars().first()
    if not template:
        raise HTTPException(
            400, "Шаблон договора не найден (см. DEFAULT_CONTRACT_TEMPLATE_NAME)"
        )
    return template


async def load_passport_data(db: AsyncSession, user_id: int) -> Optional[PassportData]:
    return (
        await db.execute(select(PassportData).where(PassportData.user_id == user_id))
    ).scalars().first()
