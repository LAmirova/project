from __future__ import annotations

import asyncio
import logging
from datetime import datetime

from sqlalchemy import select, update

from app.db.base import async_session
from app.db.models_deals import Deal, DealEvent, DealEventType, DealStatus, ItemBooking, ScheduledJob
from app.services.realtime import publish_event

logger = logging.getLogger(__name__)
DEAL_SCHEDULER_INTERVAL_SECONDS = 15


def _deal_status_str(deal: Deal) -> str:
    return deal.status.value if hasattr(deal.status, "value") else str(deal.status)


async def _release_booking_hold(db, deal: Deal) -> None:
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


async def _notify_scheduler_deal_change(deal: Deal, job_type: str, extra: dict | None = None) -> None:
    base = {
        "deal_id": deal.id,
        "status": _deal_status_str(deal),
        "source": "scheduler",
        "job_type": job_type,
    }
    if extra:
        base = {**base, **extra}

    await publish_event({"type": "deal_updated", **base})
    await publish_event({"type": "deal_settlement_updated", **base})


async def process_deal_job(db, job: ScheduledJob) -> None:
    deal: Deal | None = await db.get(Deal, job.deal_id)
    if not deal:
        return

    now = datetime.utcnow()

    if job.job_type == "host_response_timeout" and deal.status == DealStatus.AWAIT_OWNER_DECISION:
        deal.status = DealStatus.CANCELLED_BEFORE_SIGN
        deal.cancel_reason = "host_no_response"
        db.add(
            DealEvent(
                deal_id=deal.id,
                type=DealEventType.CANCELLED,
                payload={
                    "reason": "host_no_response",
                    "by": "system_timeout",
                    "job": job.job_type,
                },
            )
        )
        await _release_booking_hold(db, deal)
        await _notify_scheduler_deal_change(deal, job.job_type, {"cancel_reason": deal.cancel_reason})
        return

    if job.job_type == "signing_deadline" and deal.status == DealStatus.WAITING_SIGNATURE:
        deal.status = DealStatus.CANCELLED_BEFORE_SIGN
        deal.cancel_reason = "signing_timeout"
        db.add(
            DealEvent(
                deal_id=deal.id,
                type=DealEventType.CANCELLED,
                payload={
                    "reason": "signing_timeout",
                    "by": "system_timeout",
                    "job": job.job_type,
                },
            )
        )
        await _release_booking_hold(db, deal)
        await _notify_scheduler_deal_change(deal, job.job_type, {"cancel_reason": deal.cancel_reason})
        return

    if job.job_type == "rental_autostart" and deal.status == DealStatus.PRE_HANDOVER:
        deal.status = DealStatus.IN_RENT
        deal.agreed_start_at = now
        deal.return_due_at = deal.agreed_end_at or deal.end_at
        db.add(
            DealEvent(
                deal_id=deal.id,
                type=DealEventType.RENT_TIMER_STARTED,
                payload={
                    "autostart": True,
                    "scheduled_start": now.isoformat(),
                },
            )
        )
        await db.execute(
            update(ScheduledJob)
            .where(
                ScheduledJob.deal_id == deal.id,
                ScheduledJob.job_type == "return_deadline",
                ScheduledJob.done_at.is_(None),
            )
            .values(done_at=now)
        )
        db.add(
            ScheduledJob(
                deal_id=deal.id,
                job_type="return_deadline",
                run_at=deal.return_due_at,
                payload={},
            )
        )
        await _notify_scheduler_deal_change(
            deal,
            job.job_type,
            {
                "autostart": True,
                "return_due_at": deal.return_due_at.isoformat() if deal.return_due_at else None,
            },
        )
        return

    if job.job_type == "return_deadline" and deal.status == DealStatus.IN_RENT:
        deal.status = DealStatus.WAITING_RETURN
        db.add(
            DealEvent(
                deal_id=deal.id,
                type=DealEventType.RETURN_DUE,
                payload={
                    "scheduled_end": (deal.agreed_end_at or deal.end_at).isoformat(),
                    "by": "system_deadline",
                },
            )
        )
        await _notify_scheduler_deal_change(deal, job.job_type, {"return_stage": "waiting_return"})
        return

    if job.job_type == "host_return_confirm_timeout" and deal.status == DealStatus.WAITING_RETURN:
        deal.status = DealStatus.RETURN_CHECK
        db.add(
            DealEvent(
                deal_id=deal.id,
                type=DealEventType.RETURN_DUE,
                payload={
                    "reason": "host_return_confirm_timeout",
                    "by": "system_timeout",
                },
            )
        )
        await _notify_scheduler_deal_change(deal, job.job_type, {"return_stage": "return_check"})


async def run_deal_scheduler(stop_event: asyncio.Event) -> None:
    logger.info("Deal scheduler started")
    while not stop_event.is_set():
        try:
            async with async_session() as db:
                now = datetime.utcnow()
                res = await db.execute(
                    select(ScheduledJob).where(
                        ScheduledJob.done_at.is_(None),
                        ScheduledJob.run_at <= now,
                    )
                )
                jobs = res.scalars().all()
                for job in jobs:
                    await process_deal_job(db, job)
                    job.done_at = now
                if jobs:
                    await db.commit()
        except Exception:
            logger.exception("Deal scheduler tick failed")
        await asyncio.sleep(DEAL_SCHEDULER_INTERVAL_SECONDS)
    logger.info("Deal scheduler stopped")
