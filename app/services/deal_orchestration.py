from __future__ import annotations

import os
from datetime import datetime, timedelta
from typing import Any

from fastapi import HTTPException, UploadFile
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Item, User
from app.db.models_deals import (
    Deal,
    DealDocument,
    DealEvent,
    DealEventType,
    DealMedia,
    DealStatus,
    ItemBooking,
    MediaPhase,
    SignMethod,
    TariffType,
)
from app.services.deal_notifications import (
    notify_deal_settlement_updated,
    notify_deal_updated,
)
from app.services.deal_support import (
    GRACE_RENTAL_START_MIN,
    T_HOST_RESPONSE_HOURS,
    T_HOST_RETURN_CONFIRM_HOURS,
    T_SIGNING_DEADLINE_HOURS,
    calc_price_for_item,
    cancel_job,
    first_key,
    generate_contract_for_deal,
    get_default_contract_template,
    get_or_create_private_chat,
    has_active_overlap,
    load_any_payload,
    load_passport_data,
    media_path,
    normalize_tariff,
    parse_iso,
    passport_complete,
    schedule_job,
)


async def create_deal_from_request(request, db: AsyncSession, user: User) -> Deal:
    payload = await load_any_payload(request)

    item_id_raw = first_key(payload, "item_id", "itemId", "item")
    start_at_raw = first_key(
        payload, "start_at", "startAt", "start", "from", "date_from", "dateFrom"
    )
    end_at_raw = first_key(
        payload, "end_at", "endAt", "end", "to", "date_to", "dateTo"
    )
    tariff_raw = first_key(payload, "tariff_type", "tariffType", "tariff")

    if not (item_id_raw and start_at_raw and end_at_raw):
        raise HTTPException(
            status_code=422,
            detail="Invalid payload: item_id, start_at, end_at are required",
        )

    try:
        item_id = int(item_id_raw)
        start_at = parse_iso(start_at_raw)
        end_at = parse_iso(end_at_raw)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Invalid payload: {exc}")

    if end_at <= start_at:
        raise HTTPException(422, detail="end_at must be after start_at")

    item = await db.get(Item, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    if item.owner_id == user.id:
        raise HTTPException(
            status_code=400,
            detail="Нельзя создать сделку аренды собственного предмета",
        )
    if await has_active_overlap(db, item.id, start_at, end_at):
        raise HTTPException(
            status_code=409,
            detail="Предмет недоступен на выбранный интервал",
        )

    def auto_tariff() -> TariffType:
        hours = (end_at - start_at).total_seconds() / 3600.0
        if item.price_month and hours >= 24 * 20:
            return TariffType.MONTHLY
        if item.price_day:
            start_is_midnight = start_at.hour == 0 and start_at.minute == 0
            end_is_end_of_day = end_at.hour == 23 and end_at.minute == 59
            if start_is_midnight and end_is_end_of_day:
                return TariffType.DAILY
            if hours >= 23.0:
                return TariffType.DAILY
        if item.price_hour:
            return TariffType.HOURLY
        if item.price_day:
            return TariffType.DAILY
        if item.price_month:
            return TariffType.MONTHLY
        return TariffType.HOURLY

    tariff = normalize_tariff(str(tariff_raw)) if tariff_raw else auto_tariff()

    price = calc_price_for_item(item, start_at, end_at)
    deal = Deal(
        item_id=item.id,
        owner_id=item.owner_id,
        renter_id=user.id,
        status=DealStatus.AWAIT_OWNER_DECISION,
        start_at=start_at,
        end_at=end_at,
        tariff=tariff,
        price_total=price["total"],
        price_currency="RUB",
        price_basis=price["basis"],
        price_breakdown=price["breakdown"],
    )
    db.add(deal)
    await db.flush()

    now = datetime.utcnow()
    db.add(
        ItemBooking(
            item_id=item.id,
            deal_id=deal.id,
            hold_from=start_at,
            hold_to=end_at,
            status="HOLD_TEMP",
            created_at=now,
        )
    )
    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=user.id,
            type=DealEventType.REQUEST,
        )
    )
    await schedule_job(
        db,
        deal.id,
        "host_response_timeout",
        now + timedelta(hours=T_HOST_RESPONSE_HOURS),
    )

    deal.chat_id = await get_or_create_private_chat(
        session=db,
        item_id=item.id,
        owner_id=item.owner_id,
        renter_id=user.id,
    )

    await db.commit()
    await db.refresh(deal)
    await notify_deal_updated(deal)
    await notify_deal_settlement_updated(deal)
    return deal


async def owner_decision_for_deal(
    db: AsyncSession,
    deal_id: int,
    accept: bool,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id != deal.owner_id:
        raise HTTPException(403, "Только владелец может принять решение")
    if deal.status not in (DealStatus.AWAIT_OWNER_DECISION, DealStatus.REQUESTED):
        raise HTTPException(409, "Нельзя принять решение на этом этапе")

    if not accept:
        deal.status = DealStatus.CANCELLED_BEFORE_SIGN
        deal.cancel_reason = "owner_rejected"
        db.add(
            DealEvent(
                deal_id=deal.id,
                actor_id=current_user.id,
                type=DealEventType.OWNER_REJECT,
            )
        )
        await db.execute(
            update(ItemBooking)
            .where(
                ItemBooking.item_id == deal.item_id,
                ItemBooking.hold_from == deal.start_at,
                ItemBooking.hold_to == deal.end_at,
                ItemBooking.status == "HOLD_TEMP",
            )
            .values(status="RELEASED", deal_id=None)
        )
        await cancel_job(db, deal.id, "host_response_timeout")
        await db.commit()
        await db.refresh(deal)
        await notify_deal_updated(deal)
        await notify_deal_settlement_updated(deal)
        return deal

    await cancel_job(db, deal.id, "host_response_timeout")
    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user.id,
            type=DealEventType.OWNER_ACCEPT,
        )
    )
    deal.chat_id = await get_or_create_private_chat(
        session=db,
        item_id=deal.item_id,
        owner_id=deal.owner_id,
        renter_id=deal.renter_id,
    )

    template = await get_default_contract_template(db)
    item = await db.get(Item, deal.item_id)
    owner = await db.get(User, deal.owner_id)
    renter = await db.get(User, deal.renter_id)
    owner_pd = await load_passport_data(db, owner.id)
    renter_pd = await load_passport_data(db, renter.id)

    owner_ok = passport_complete(owner_pd)
    renter_ok = passport_complete(renter_pd)
    if not (owner_ok and renter_ok):
        deal.status = DealStatus.KYC_REQUIRED
        db.add(
            DealEvent(
                deal_id=deal.id,
                actor_id=current_user.id,
                type=DealEventType.KYC_PROMPT,
                payload={"owner_complete": owner_ok, "renter_complete": renter_ok},
            )
        )
        await db.commit()
        await db.refresh(deal)
        await notify_deal_updated(deal)
        await notify_deal_settlement_updated(deal)
        return deal

    await generate_contract_for_deal(
        db=db,
        deal=deal,
        template=template,
        item=item,
        owner=owner,
        renter=renter,
        owner_pd=owner_pd,
        renter_pd=renter_pd,
    )
    await db.commit()
    await db.refresh(deal)
    await notify_deal_updated(deal)
    await notify_deal_settlement_updated(deal)
    return deal


async def check_kyc_and_generate_contract_for_deal(
    db: AsyncSession,
    deal_id: int,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id not in (deal.owner_id, deal.renter_id) and not getattr(
        current_user, "is_admin", False
    ):
        raise HTTPException(403, "Нет доступа")

    if getattr(deal, "contract_document_id", None):
        return deal
    if deal.status != DealStatus.KYC_REQUIRED:
        return deal

    item = await db.get(Item, deal.item_id)
    owner = await db.get(User, deal.owner_id)
    renter = await db.get(User, deal.renter_id)
    template = await get_default_contract_template(db)
    owner_pd = await load_passport_data(db, owner.id)
    renter_pd = await load_passport_data(db, renter.id)
    owner_ok = passport_complete(owner_pd)
    renter_ok = passport_complete(renter_pd)

    if not (owner_ok and renter_ok):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "passport_incomplete",
                "owner_complete": owner_ok,
                "renter_complete": renter_ok,
            },
        )

    await generate_contract_for_deal(
        db=db,
        deal=deal,
        template=template,
        item=item,
        owner=owner,
        renter=renter,
        owner_pd=owner_pd,
        renter_pd=renter_pd,
    )
    await db.commit()
    await db.refresh(deal)
    await notify_deal_updated(deal)
    await notify_deal_settlement_updated(deal)
    return deal


async def choose_sign_method_for_deal(
    db: AsyncSession,
    deal_id: int,
    sign_method_wire: Any,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id != deal.renter_id:
        raise HTTPException(403, "Только арендатор может выбрать способ подписания")
    if deal.status == DealStatus.KYC_REQUIRED:
        raise HTTPException(
            409,
            "Сначала заполните паспортные данные обеих сторон и подтвердите проверку",
        )
    if deal.status not in (DealStatus.CONTRACT_DRAFTED, DealStatus.WAITING_SIGNATURE):
        raise HTTPException(409, "Нельзя выбрать способ подписания на этом этапе")

    wire = sign_method_wire
    if isinstance(wire, str) and wire.lower() == "cloud":
        wire = SignMethod.EDO
    try:
        sign_method = wire if isinstance(wire, SignMethod) else SignMethod(wire)
    except Exception:
        raise HTTPException(422, "Неизвестный способ подписания")

    deal.sign_method = sign_method
    deal.status = DealStatus.WAITING_SIGNATURE
    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user.id,
            type=DealEventType.SIGN_STARTED,
            payload={"method": sign_method.value},
        )
    )
    await schedule_job(
        db,
        deal.id,
        "signing_deadline",
        datetime.utcnow() + timedelta(hours=T_SIGNING_DEADLINE_HOURS),
    )
    await db.commit()
    await db.refresh(deal)
    await notify_deal_updated(deal)
    await notify_deal_settlement_updated(deal)
    return deal


async def manual_upload_contract_for_deal(
    db: AsyncSession,
    deal_id: int,
    signed_file: UploadFile,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id not in (deal.owner_id, deal.renter_id):
        raise HTTPException(403, "Нет доступа")
    if deal.sign_method != SignMethod.MANUAL:
        raise HTTPException(
            409, "Для выбранного способа подписания загрузка файла не требуется"
        )
    if deal.status != DealStatus.WAITING_SIGNATURE:
        raise HTTPException(409, "Неверный статус сделки")

    doc = await db.get(DealDocument, deal.contract_document_id)
    if not doc:
        raise HTTPException(404, "Документ договора не найден")

    save_dir = os.path.dirname(doc.file_path)
    os.makedirs(save_dir, exist_ok=True)
    save_path = os.path.join(
        save_dir,
        f"signed_{'owner' if current_user.id == deal.owner_id else 'renter'}.bin",
    )
    content = await signed_file.read()
    with open(save_path, "wb") as fh:
        fh.write(content)

    if current_user.id == deal.owner_id:
        doc.is_signed_owner = True
        doc.signed_at_owner = datetime.utcnow()
    else:
        doc.is_signed_renter = True
        doc.signed_at_renter = datetime.utcnow()

    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user.id,
            type=DealEventType.MANUAL_SIGN_UPLOADED,
        )
    )

    if doc.is_signed_owner and doc.is_signed_renter:
        await db.execute(
            update(ItemBooking)
            .where(
                ItemBooking.item_id == deal.item_id,
                ItemBooking.hold_from == deal.start_at,
                ItemBooking.hold_to == deal.end_at,
                ItemBooking.status == "HOLD_TEMP",
            )
            .values(status="CONFIRMED", deal_id=deal.id)
        )
        deal.status = DealStatus.PRE_HANDOVER
        deal.handover_deadline_at = deal.start_at
        await cancel_job(db, deal.id, "signing_deadline")
        await schedule_job(
            db,
            deal.id,
            "rental_autostart",
            deal.start_at + timedelta(minutes=GRACE_RENTAL_START_MIN),
        )

    await db.commit()
    await db.refresh(deal)
    await notify_deal_updated(deal)
    await notify_deal_settlement_updated(deal)
    return deal


async def handle_edo_callback_for_deal(
    db: AsyncSession,
    deal_id: int,
    payload,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id not in (deal.owner_id, deal.renter_id) and not getattr(
        current_user, "is_admin", False
    ):
        raise HTTPException(403, "Нет доступа")
    if deal.sign_method != SignMethod.EDO:
        raise HTTPException(409, "Для этой сделки не выбран способ подписания через ЭДО")

    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=None,
            type=DealEventType.MANUAL_SIGN_UPLOADED,
            payload={
                "source": "edo_callback",
                "status": payload.status,
                "provider": payload.provider,
                "raw": payload.raw or {},
            },
        )
    )

    if payload.status == "failed":
        await db.commit()
        await db.refresh(deal)
        await notify_deal_settlement_updated(
            deal, {"edo_status": "failed", "provider": payload.provider}
        )
        return deal

    if deal.status != DealStatus.WAITING_SIGNATURE:
        raise HTTPException(
            409, "Некорректный статус сделки для завершения подписания через ЭДО"
        )

    doc = await db.get(DealDocument, deal.contract_document_id)
    if not doc:
        raise HTTPException(404, "Документ договора не найден")

    now = datetime.utcnow()
    doc.is_signed_owner = True
    doc.is_signed_renter = True
    doc.signed_at_owner = now
    doc.signed_at_renter = now

    await db.execute(
        update(ItemBooking)
        .where(
            ItemBooking.item_id == deal.item_id,
            ItemBooking.hold_from == deal.start_at,
            ItemBooking.hold_to == deal.end_at,
            ItemBooking.status == "HOLD_TEMP",
        )
        .values(status="CONFIRMED", deal_id=deal.id)
    )
    deal.status = DealStatus.PRE_HANDOVER
    deal.handover_deadline_at = deal.start_at
    await cancel_job(db, deal.id, "signing_deadline")
    await schedule_job(
        db,
        deal.id,
        "rental_autostart",
        deal.start_at + timedelta(minutes=GRACE_RENTAL_START_MIN),
    )

    await db.commit()
    await db.refresh(deal)
    payload_data = {"edo_status": "success", "provider": payload.provider}
    await notify_deal_updated(deal, payload_data)
    await notify_deal_settlement_updated(deal, payload_data)
    return deal


async def handover_decision_for_deal(
    db: AsyncSession,
    deal_id: int,
    kind: str,
    notes: str | None,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id not in (deal.owner_id, deal.renter_id):
        raise HTTPException(403, "Нет доступа")
    if deal.status not in (DealStatus.PRE_HANDOVER, DealStatus.IN_RENT):
        raise HTTPException(409, "Неверный этап")

    if kind == "decline":
        deal.status = DealStatus.CANCELLED_AFTER_SIGN
        deal.cancel_reason = notes or "handover_declined"
        db.add(
            DealEvent(
                deal_id=deal.id,
                actor_id=current_user.id,
                type=DealEventType.CANCELLED,
                payload={"reason": "handover_declined", "notes": notes},
            )
        )
        await db.execute(
            update(ItemBooking)
            .where(
                ItemBooking.item_id == deal.item_id,
                ItemBooking.hold_from == deal.start_at,
                ItemBooking.hold_to == deal.end_at,
                ItemBooking.status.in_(["HOLD_TEMP", "CONFIRMED"]),
            )
            .values(status="RELEASED", deal_id=None)
        )
        await db.commit()
        await db.refresh(deal)
        await notify_deal_updated(deal)
        await notify_deal_settlement_updated(deal)
        return deal

    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user.id,
            type=DealEventType.HANDOVER_CONFIRMED,
            payload={"notes": notes, "kind": kind},
        )
    )
    res = await db.execute(
        select(DealEvent).where(
            DealEvent.deal_id == deal.id,
            DealEvent.type == DealEventType.HANDOVER_CONFIRMED,
        )
    )
    confirms = len(list(res.scalars()))
    if confirms >= 2 and deal.status != DealStatus.IN_RENT:
        deal.status = DealStatus.IN_RENT
        deal.agreed_start_at = datetime.utcnow()
        deal.return_due_at = deal.agreed_end_at or deal.end_at
        db.add(
            DealEvent(
                deal_id=deal.id,
                actor_id=None,
                type=DealEventType.RENT_TIMER_STARTED,
            )
        )
        await schedule_job(db, deal.id, "return_deadline", deal.return_due_at)

    await db.commit()
    await db.refresh(deal)
    payload = {"handover_kind": kind}
    await notify_deal_updated(deal, payload)
    await notify_deal_settlement_updated(deal, payload)
    return deal


async def upload_return_media_for_deal(
    db: AsyncSession,
    deal_id: int,
    phase: MediaPhase,
    image: UploadFile,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id not in (deal.owner_id, deal.renter_id):
        raise HTTPException(403, "Нет доступа")
    if phase not in (MediaPhase.HANDOVER, MediaPhase.RETURN):
        raise HTTPException(422, "Invalid phase")

    path = media_path(deal.id, phase, image.filename)
    content = await image.read()
    with open(path, "wb") as fh:
        fh.write(content)
    db.add(DealMedia(deal_id=deal.id, phase=phase, path=path, uploaded_by=current_user.id))
    await db.commit()
    await db.refresh(deal)
    await notify_deal_settlement_updated(
        deal,
        {"media_phase": phase.value, "media_uploaded_by": current_user.id},
    )
    return deal


async def init_return_for_deal(
    db: AsyncSession,
    deal_id: int,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id not in (deal.owner_id, deal.renter_id):
        raise HTTPException(403, "Нет доступа")
    if deal.status not in (
        DealStatus.IN_RENT,
        DealStatus.WAITING_RETURN,
        DealStatus.RETURN_CHECK,
    ):
        raise HTTPException(409, "Неверный статус для начала возврата")

    deal.status = DealStatus.WAITING_RETURN
    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user.id,
            type=DealEventType.RETURN_DUE,
        )
    )
    await schedule_job(
        db,
        deal.id,
        "host_return_confirm_timeout",
        datetime.utcnow() + timedelta(hours=T_HOST_RETURN_CONFIRM_HOURS),
    )
    await db.commit()
    await db.refresh(deal)
    await notify_deal_updated(deal)
    await notify_deal_settlement_updated(deal)
    return deal


async def confirm_return_for_deal(
    db: AsyncSession,
    deal_id: int,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id not in (deal.owner_id, deal.renter_id):
        raise HTTPException(403, "Нет доступа")
    if deal.status not in (
        DealStatus.WAITING_RETURN,
        DealStatus.IN_RENT,
        DealStatus.RETURN_CHECK,
    ):
        raise HTTPException(409, "Неверный статус для подтверждения возврата")

    existing = await db.execute(
        select(DealEvent).where(
            DealEvent.deal_id == deal.id,
            DealEvent.actor_id == current_user.id,
            DealEvent.type == DealEventType.RETURN_CONFIRMED,
        )
    )
    if existing.scalars().first():
        raise HTTPException(409, "Вы уже подтверждали возврат")

    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user.id,
            type=DealEventType.RETURN_CONFIRMED,
        )
    )
    res = await db.execute(
        select(DealEvent.actor_id)
        .where(
            DealEvent.deal_id == deal.id,
            DealEvent.type == DealEventType.RETURN_CONFIRMED,
        )
        .distinct()
    )
    confirms = len(res.scalars().all())
    if confirms >= 2:
        deal.status = DealStatus.COMPLETED
        await cancel_job(db, deal.id, "host_return_confirm_timeout")
        await db.execute(
            update(ItemBooking)
            .where(
                ItemBooking.item_id == deal.item_id,
                ItemBooking.hold_from == deal.start_at,
                ItemBooking.hold_to == deal.end_at,
                ItemBooking.status == "CONFIRMED",
            )
            .values(status="RELEASED", deal_id=None)
        )
    else:
        deal.status = DealStatus.RETURN_CHECK

    await db.commit()
    await db.refresh(deal)
    await notify_deal_updated(deal)
    await notify_deal_settlement_updated(deal)
    return deal


async def cancel_deal_for_actor(
    db: AsyncSession,
    deal_id: int,
    reason: str,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id not in (deal.owner_id, deal.renter_id):
        raise HTTPException(403, "Нет доступа")
    if deal.status in (
        DealStatus.COMPLETED,
        DealStatus.CANCELLED_BEFORE_SIGN,
        DealStatus.CANCELLED_AFTER_SIGN,
    ):
        raise HTTPException(409, "Сделка уже завершена")

    deal.cancel_reason = reason
    deal.status = (
        DealStatus.CANCELLED_AFTER_SIGN
        if deal.contract_document_id
        else DealStatus.CANCELLED_BEFORE_SIGN
    )
    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user.id,
            type=DealEventType.CANCELLED,
            payload={"reason": reason},
        )
    )
    await db.execute(
        update(ItemBooking)
        .where(
            ItemBooking.item_id == deal.item_id,
            ItemBooking.hold_from == deal.start_at,
            ItemBooking.hold_to == deal.end_at,
            ItemBooking.status.in_(["HOLD_TEMP", "CONFIRMED"]),
        )
        .values(status="RELEASED", deal_id=None)
    )
    for job_type in [
        "host_response_timeout",
        "signing_deadline",
        "rental_autostart",
        "return_deadline",
        "host_return_confirm_timeout",
    ]:
        await cancel_job(db, deal.id, job_type)
    await db.commit()
    await db.refresh(deal)
    payload = {"cancel_reason": reason}
    await notify_deal_updated(deal, payload)
    await notify_deal_settlement_updated(deal, payload)
    return deal
