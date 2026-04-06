from __future__ import annotations
from aiogram import Router, F
from aiogram.types import CallbackQuery, Message
from aiogram.exceptions import TelegramBadRequest
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from sqlalchemy import select, func
from ..db.session import SessionLocal
from ..db.models import User, Payment
from ..services.subscriptions import is_active, get_active_until, grant_days
from ..services.proxy_pool import assign_proxy, make_proxy_link
from ..services.pricing import quote_price
from ..services.users import get_user, deduct_balance, add_balance, mark_invitee_discount_used
from ..utils import keyboards as kb
from ..utils import texts as tx
from ..config import settings
from ..config import offer_pdf_path, pd_policy_pdf_path, OFFER_VERSION, PD_VERSION, doc_page_url
from ..payments.factory import get_provider
from ..services.payments import mark_payment_paid
from datetime import datetime
import re

router = Router()


class PayFSM(StatesGroup):
    waiting_email = State()

async def _edit(cb, text: str, markup=None):
    try:
        await cb.message.edit_text(text, reply_markup=markup, parse_mode="HTML")
    except TelegramBadRequest as e:
        # Telegram запрещает edit без изменений — это не ошибка логики
        if "message is not modified" in str(e):
            pass
        else:
            raise

@router.callback_query(F.data == "go_home")
async def go_home(cb: CallbackQuery):
    async with SessionLocal() as session:
        u = await get_user(session, cb.from_user.id)
        active = await is_active(session, cb.from_user.id)
        quote = quote_price(user_balance_rub=0, invitee_discount_available=False)
        await _edit(cb, tx.home_text(price=quote.base), kb.kb_home(is_active=active))

@router.callback_query(F.data == "go_speed")
async def go_speed(cb: CallbackQuery):
    # quick "magic" then offer
    await cb.message.edit_text("🔎 Подбираем оптимальный сервер…\n⏳", parse_mode="HTML")
    await cb.answer()
    async with SessionLocal() as session:
        u = await get_user(session, cb.from_user.id)
        if not u:
            return
        invitee_discount_avail = bool(u.referrer_id and not u.invitee_discount_used)
        quote = quote_price(user_balance_rub=u.balance_rub, invitee_discount_available=invitee_discount_avail)
        await cb.message.edit_text(
            tx.offer_text(quote_total=quote.total, base=quote.base),
            reply_markup=kb.kb_offer(),
            parse_mode="HTML"
        )

@router.callback_query(F.data == "go_offer")
async def go_offer(cb: CallbackQuery):
    async with SessionLocal() as session:
        u = await get_user(session, cb.from_user.id)
        if not u:
            return
        invitee_discount_avail = bool(u.referrer_id and not u.invitee_discount_used)
        quote = quote_price(user_balance_rub=u.balance_rub, invitee_discount_available=invitee_discount_avail)
        await _edit(cb, tx.offer_text(quote_total=quote.total, base=quote.base), kb.kb_offer())

@router.callback_query(F.data == "go_security")
async def go_security(cb: CallbackQuery):
    await _edit(cb, tx.security_text(), kb.kb_security())

@router.callback_query(F.data == "go_why_paid")
async def go_why_paid(cb: CallbackQuery):
    await _edit(cb, tx.why_paid_text(), kb.kb_why_paid())

@router.callback_query(F.data == "go_reviews")
async def go_reviews(cb: CallbackQuery):
    await _edit(cb, tx.reviews_text(), kb.kb_reviews())

@router.callback_query(F.data == "go_faq")
async def go_faq(cb: CallbackQuery):
    await _edit(cb, tx.faq_menu_text(), kb.kb_faq_menu())

@router.callback_query(F.data.startswith("faq_"))
async def faq(cb: CallbackQuery):
    key = cb.data
    mapping = {
        "faq_safe": tx.faq_safe,
        "faq_connect": tx.faq_connect,
        "faq_pay": tx.faq_pay,
        "faq_off": tx.faq_off,
        "faq_stability": tx.faq_stability,
    }
    fn = mapping.get(key)
    if not fn:
        await cb.answer()
        return
    await _edit(cb, fn(), kb.kb_back_to_faq())

@router.callback_query(F.data == "go_legal")
async def go_legal(cb: CallbackQuery):
    # kept for backward compatibility (old buttons)
    await _edit(cb, tx.docs_text(), kb.kb_documents())


@router.callback_query(F.data == "go_docs")
async def go_docs(cb: CallbackQuery):
    await _edit(cb, tx.docs_text(), kb.kb_documents())


async def _send_doc_link(cb: CallbackQuery, url: str, title: str):
    try:
        await cb.message.answer(f"{title}\n{url}", disable_web_page_preview=False)
    except Exception:
        await cb.answer("Не удалось отправить ссылку.", show_alert=True)



@router.callback_query(F.data == "doc_offer")
async def doc_offer(cb: CallbackQuery):
    await _send_doc_link(cb, doc_page_url("offer"), f"📄 Оферта (версия {OFFER_VERSION})")
    await cb.answer()


@router.callback_query(F.data == "doc_pd")
async def doc_pd(cb: CallbackQuery):
    await _send_doc_link(cb, doc_page_url("pd_policy"), f"🔐 Политика ПД (версия {PD_VERSION})")
    await cb.answer()

@router.callback_query(F.data == "legal_offer")
async def legal_offer(cb: CallbackQuery):
    await _edit(cb, tx.legal_offer_text(), kb.kb_legal())

@router.callback_query(F.data == "legal_details")
async def legal_details(cb: CallbackQuery):
    await _edit(cb, tx.legal_details_text(), kb.kb_legal())

@router.callback_query(F.data == "go_pay")
async def go_pay(cb: CallbackQuery):
    async with SessionLocal() as session:
        u = await get_user(session, cb.from_user.id)
        if not u:
            await cb.answer()
            return
        invitee_discount_avail = bool(u.referrer_id and not u.invitee_discount_used)
        quote = quote_price(user_balance_rub=u.balance_rub, invitee_discount_available=invitee_discount_avail)
        # create payment early so we can bind consent + comment TURBO-<id>
        p = Payment(user_id=u.id, amount_rub=quote.total, status="pending", provider="manual", comment="Оплата")
        session.add(p)
        await session.commit()
        await session.refresh(p)

        await _edit(cb, tx.payment_consent_text(amount=quote.total, payment_id=p.id), kb.kb_payment_consent(p.id))

@router.callback_query(F.data.startswith("pay_doc_offer:"))
async def pay_doc_offer(cb: CallbackQuery):
    payment_id = int(cb.data.split(":", 1)[1])
    ok = await _send_doc_link(cb, doc_page_url("offer"), f"📄 Оферта (версия {OFFER_VERSION})")
    if ok:
        async with SessionLocal() as session:
            res = await session.execute(select(Payment).where(Payment.id == payment_id))
            p = res.scalar_one_or_none()
            if p and p.user_id == cb.from_user.id:
                p.offer_sent_at = datetime.utcnow()
                await session.commit()
    await cb.answer()


@router.callback_query(F.data.startswith("pay_doc_pd:"))
async def pay_doc_pd(cb: CallbackQuery):
    payment_id = int(cb.data.split(":", 1)[1])
    ok = await _send_doc_link(cb, doc_page_url("pd_policy"), f"🔐 Политика ПД (версия {PD_VERSION})")
    if ok:
        async with SessionLocal() as session:
            res = await session.execute(select(Payment).where(Payment.id == payment_id))
            p = res.scalar_one_or_none()
            if p and p.user_id == cb.from_user.id:
                p.pd_sent_at = datetime.utcnow()
                await session.commit()
    await cb.answer()


@router.callback_query(F.data.startswith("pay_accept:"))
async def pay_accept(cb: CallbackQuery, state: FSMContext):
    payment_id = int(cb.data.split(":", 1)[1])
    async with SessionLocal() as session:
        res = await session.execute(select(Payment).where(Payment.id == payment_id))
        p = res.scalar_one_or_none()
        if not p or p.user_id != cb.from_user.id or p.status != "pending":
            await cb.answer("Платёж не найден или уже закрыт.", show_alert=True)
            return
        now = datetime.utcnow()
        p.offer_version = OFFER_VERSION
        p.offer_accepted_at = now
        p.pd_version = PD_VERSION
        p.pd_accepted_at = now
        await session.commit()

    await state.set_state(PayFSM.waiting_email)
    await state.update_data(payment_id=payment_id)
    await cb.message.edit_text(tx.payment_email_request_text(), reply_markup=kb.kb_payment_email(payment_id), parse_mode="HTML")
    await cb.answer()


@router.callback_query(F.data.startswith("pay_skip_email:"))
async def pay_skip_email(cb: CallbackQuery, state: FSMContext):
    payment_id = int(cb.data.split(":", 1)[1])
    await state.clear()
    async with SessionLocal() as session:
        res = await session.execute(select(Payment).where(Payment.id == payment_id))
        p = res.scalar_one_or_none()
        if not p or p.user_id != cb.from_user.id:
            await cb.answer("Платёж не найден.", show_alert=True)
            return
        # Create provider payment link (or fallback to manual requisites)
        provider = get_provider()
        try:
            link = await provider.create_payment(
                payment_id=p.id,
                user_id=p.user_id,
                amount_rub=p.amount_rub,
                description=f"{settings.BRAND_NAME}: доступ на 30 дней",
                receipt_email=p.receipt_email,
            )
            if (link.provider == "manual") or (not (link.url or "").startswith("http")):
                raise RuntimeError("provider not configured")
            p.provider = link.provider
            p.external_id = link.external_id
            p.payment_url = link.url
            await session.commit()

            await cb.message.edit_text(
                tx.payment_acquiring_text(amount=p.amount_rub, payment_id=p.id),
                reply_markup=kb.kb_payment_acquiring(link.url, p.id),
                parse_mode="HTML",
            )
        except Exception:
            # fallback to manual requisites if something is misconfigured
            p.provider = "manual"
            await session.commit()
            await cb.message.edit_text(
                tx.payment_requisites_text(amount=p.amount_rub, payment_id=p.id),
                reply_markup=kb.kb_payment_requisites(p.id),
                parse_mode="HTML",
            )
    await cb.answer()


@router.callback_query(F.data.startswith("pay_cancel:"))
async def pay_cancel(cb: CallbackQuery, state: FSMContext):
    payment_id = int(cb.data.split(":", 1)[1])
    await state.clear()
    async with SessionLocal() as session:
        res = await session.execute(select(Payment).where(Payment.id == payment_id))
        p = res.scalar_one_or_none()
        if p and p.user_id == cb.from_user.id and p.status == "pending":
            p.status = "canceled"
            await session.commit()
    await cb.answer()
    # back to offer
    async with SessionLocal() as session:
        u = await get_user(session, cb.from_user.id)
        invitee_discount_avail = bool(u and u.referrer_id and not u.invitee_discount_used)
        quote = quote_price(user_balance_rub=u.balance_rub if u else 0, invitee_discount_available=invitee_discount_avail)
        await _edit(cb, tx.offer_text(quote_total=quote.total, base=quote.base), kb.kb_offer())


@router.message(PayFSM.waiting_email)
async def pay_email_message(message: Message, state: FSMContext):
    data = await state.get_data()
    payment_id = int(data.get("payment_id"))
    email = (message.text or "").strip()
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        await message.reply("Похоже, это не email. Пришлите email ещё раз или нажмите “Пропустить”.")
        return
    async with SessionLocal() as session:
        res = await session.execute(select(Payment).where(Payment.id == payment_id))
        p = res.scalar_one_or_none()
        if not p or p.user_id != message.from_user.id:
            await message.reply("Платёж не найден. Нажмите “Подключиться” ещё раз.")
            await state.clear()
            return
        p.receipt_email = email
        await session.commit()
        # Same as skip flow: create acquiring link (or fallback)
        provider = get_provider()
        try:
            link = await provider.create_payment(
                payment_id=p.id,
                user_id=p.user_id,
                amount_rub=p.amount_rub,
                description=f"{settings.BRAND_NAME}: доступ на 30 дней",
                receipt_email=p.receipt_email,
            )
            if (link.provider == "manual") or (not (link.url or "").startswith("http")):
                raise RuntimeError("provider not configured")
            p.provider = link.provider
            p.external_id = link.external_id
            p.payment_url = link.url
            await session.commit()
            await message.answer(
                tx.payment_acquiring_text(amount=p.amount_rub, payment_id=p.id),
                reply_markup=kb.kb_payment_acquiring(link.url, p.id),
                parse_mode="HTML",
            )
        except Exception:
            p.provider = "manual"
            await session.commit()
            await message.answer(
                tx.payment_requisites_text(amount=p.amount_rub, payment_id=p.id),
                reply_markup=kb.kb_payment_requisites(p.id),
                parse_mode="HTML",
            )
    await state.clear()


@router.callback_query(F.data.startswith("pay_paid:"))
async def pay_paid(cb: CallbackQuery):
    payment_id = int(cb.data.split(":", 1)[1])
    async with SessionLocal() as session:
        res = await session.execute(select(Payment).where(Payment.id == payment_id))
        p = res.scalar_one_or_none()
        if not p or p.user_id != cb.from_user.id:
            await cb.answer("Платёж не найден.", show_alert=True)
            return
        u = await get_user(session, cb.from_user.id)

        from aiogram import Bot
        from aiogram.types import InlineKeyboardMarkup, InlineKeyboardButton
        bot: Bot = cb.bot
        user_line = f"@{u.username}" if u and u.username else f"id={p.user_id}"
        admin_text = (
            f"💳 <b>Пользователь нажал “Я оплатил”</b>\n"
            f"Платёж ID: <code>{p.id}</code>\n"
            f"Пользователь: {user_line}\n"
            f"Сумма: <b>{p.amount_rub} ₽</b>\n"
            f"Комментарий: <code>TURBO-{p.id}</code>\n\n"
            f"Команды:\n"
            f"/markpaid {p.id}\n"
            f"/checksent {p.id}\n"
        )
        markup = InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="🚀 Выдать прокси", callback_data=f"admin_give_proxy:{p.id}")],
            [InlineKeyboardButton(text="🧾 Отметить чек отправлен", callback_data=f"admin_checksent:{p.id}")],
        ])
        for admin_id in settings.admin_id_list():
            try:
                await bot.send_message(admin_id, admin_text, parse_mode="HTML", reply_markup=markup)
            except Exception:
                pass

    await cb.message.edit_text(
        "✅ Отлично. Мы уведомили администратора.\n"
        "Как только оплата будет подтверждена — доступ активируется.\n\n"
        f"💬 Поддержка: {settings.SUPPORT_USERNAME}",
        parse_mode="HTML",
        reply_markup=None,
    )
    await cb.answer()

@router.callback_query(F.data == "pay_check")
@router.callback_query(F.data.startswith("pay_check:"))
async def pay_check(cb: CallbackQuery):
    # either explicit payment_id or the latest payment
    payment_id: int | None = None
    if cb.data.startswith("pay_check:"):
        try:
            payment_id = int(cb.data.split(":", 1)[1])
        except Exception:
            payment_id = None

    async with SessionLocal() as session:
        if payment_id is None:
            res = await session.execute(
                select(Payment).where(Payment.user_id == cb.from_user.id).order_by(Payment.created_at.desc())
            )
            p = res.scalars().first()
        else:
            res = await session.execute(select(Payment).where(Payment.id == payment_id))
            p = res.scalar_one_or_none()

        if not p or p.user_id != cb.from_user.id:
            await cb.answer("Платёж не найден.", show_alert=True)
            return

        if p.status == "paid":
            au = await get_active_until(session, cb.from_user.id)
            await _edit(cb, tx.paid_success_text(au), kb.kb_paid_ready())
            await cb.answer()
            return

        # If provider payment exists — query provider
        if p.provider == "tinkoff" and p.external_id:
            provider = get_provider()
            try:
                st = await provider.get_state(p.external_id)
            except Exception:
                await cb.answer("Не удалось проверить оплату. Попробуйте позже.", show_alert=True)
                return

            # Basic validation
            success = str(st.get("Success")).lower() == "true"
            status = (st.get("Status") or "").upper()
            amount_ok = True
            try:
                amount_ok = int(st.get("Amount")) == int(p.amount_rub) * 100
            except Exception:
                pass

            if success and amount_ok and status in ("CONFIRMED", "AUTHORIZED"):
                await mark_payment_paid(session, p)
                au = await get_active_until(session, cb.from_user.id)
                await _edit(cb, tx.paid_success_text(au), kb.kb_paid_ready())
                await cb.answer("✅ Оплата подтверждена!")
                return

            await cb.answer("Оплата пока не завершена. Если уже оплатили — подождите 1–2 минуты и проверьте снова.", show_alert=True)
            return

        # Fallback (manual): not confirmed
        await cb.answer("Оплата ещё не подтверждена. Если оплатили — напишите в поддержку.", show_alert=True)

@router.callback_query(F.data == "connect_proxy")
async def connect_proxy(cb: CallbackQuery):
    async with SessionLocal() as session:
        active = await is_active(session, cb.from_user.id)
        if not active:
            await cb.answer("Подписка не активна. Сначала оплатите/продлите.", show_alert=True)
            return
        proxy = await assign_proxy(session, cb.from_user.id)
        if not proxy:
            await cb.answer("Сейчас нет свободных прокси. Напишите в поддержку.", show_alert=True)
            return
        link = make_proxy_link(proxy)
        await _edit(cb, tx.connect_text(), kb.kb_connect(proxy_link=link))

@router.callback_query(F.data == "post_connect")
async def post_connect(cb: CallbackQuery):
    await _edit(cb, tx.post_connect_text(), kb.kb_cabinet())

@router.callback_query(F.data == "go_cabinet")
async def go_cabinet(cb: CallbackQuery):
    async with SessionLocal() as session:
        u = await get_user(session, cb.from_user.id)
        au = await get_active_until(session, cb.from_user.id)
        bal = int(u.balance_rub) if u else 0
        await _edit(cb, tx.cabinet_text(au, bal), kb.kb_cabinet())

@router.callback_query(F.data == "cabinet_status")
async def cabinet_status(cb: CallbackQuery):
    async with SessionLocal() as session:
        u = await get_user(session, cb.from_user.id)
        au = await get_active_until(session, cb.from_user.id)
        bal = int(u.balance_rub) if u else 0
        await _edit(cb, tx.cabinet_text(au, bal), kb.kb_cabinet())

@router.callback_query(F.data == "go_renew")
async def go_renew(cb: CallbackQuery):
    async with SessionLocal() as session:
        u = await get_user(session, cb.from_user.id)
        invitee_discount_avail = False  # only first purchase
        quote = quote_price(user_balance_rub=u.balance_rub if u else 0, invitee_discount_available=invitee_discount_avail)
        # for renew we reuse the same pay entrypoint
        # show consent flow (creates a payment)
        p = Payment(user_id=cb.from_user.id, amount_rub=quote.total, status="pending", provider="manual", comment="Продление по реквизитам")
        session.add(p)
        await session.commit()
        await session.refresh(p)
        await _edit(cb, tx.payment_consent_text(amount=quote.total, payment_id=p.id), kb.kb_payment_consent(p.id))

@router.callback_query(F.data == "renew_pay_link")
async def renew_pay_link(cb: CallbackQuery):
    # backward compatibility: route to consent screen
    await go_renew(cb)

@router.callback_query(F.data == "go_ref")
async def go_ref(cb: CallbackQuery):
    async with SessionLocal() as session:
        u = await get_user(session, cb.from_user.id)
        if not u:
            await cb.answer()
            return
        ref_link = f"https://t.me/{(await cb.bot.get_me()).username}?start=ref_{u.id}"
        await _edit(cb, tx.ref_text(ref_link=ref_link, inviter_bonus=settings.REFERRAL_DISCOUNT_INVITER_RUB), kb.kb_ref())

@router.callback_query(F.data == "ref_stats")
async def ref_stats(cb: CallbackQuery):
    async with SessionLocal() as session:
        u = await get_user(session, cb.from_user.id)
        if not u:
            await cb.answer()
            return
        # invited count = users with referrer_id = u.id
        invited = (await session.execute(select(func.count(User.id)).where(User.referrer_id==u.id))).scalar_one()
        # paid invited = invited users who have at least one paid payment
        paid = (await session.execute(
            select(func.count(func.distinct(Payment.user_id)))
            .join(User, User.id==Payment.user_id)
            .where(User.referrer_id==u.id, Payment.status=="paid")
        )).scalar_one()
        await _edit(cb, tx.ref_stats_text(int(invited), int(paid), int(u.balance_rub)), kb.kb_ref())
