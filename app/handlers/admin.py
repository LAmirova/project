from __future__ import annotations
from aiogram import Router
from aiogram.filters import Command
from aiogram.types import Message, CallbackQuery
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from sqlalchemy import select, func, update
from ..config import settings
from ..db.session import SessionLocal
from ..db.models import Proxy, Payment, User
from ..services.subscriptions import grant_days, revoke
from ..services.users import add_balance, mark_invitee_discount_used, deduct_balance, get_user
from ..services.proxy_pool import assign_proxy, make_proxy_link
from aiogram.types import InlineKeyboardMarkup, InlineKeyboardButton
from datetime import datetime

router = Router()


class AdminFSM(StatesGroup):
    waiting_proxies = State()

def is_admin(user_id: int) -> bool:
    return user_id in settings.admin_id_list()


def _parse_proxy_line(raw: str) -> tuple[dict | None, str | None]:
    """Parse proxy input.

    Supported formats:
    1) MTProto (legacy):
       server port secret [max_users]

    2) SOCKS5 (recommended for your case):
       login:password@server:port

    3) SOCKS5 (spaces):
       server port login password [max_users]
    """
    raw = (raw or "").strip()
    if not raw:
        return None, "пустая строка"

    default_max = int(settings.MAX_USERS_PER_PROXY_DEFAULT)

    # Format 2: login:pass@host:port
    if "@" in raw and " " not in raw:
        try:
            creds, hostport = raw.split("@", 1)
            login, password = creds.split(":", 1)
            server, port_s = hostport.rsplit(":", 1)
            port = int(port_s)
            return {
                "proxy_type": "socks5",
                "server": server.strip(),
                "port": port,
                "login": login.strip(),
                "password": password.strip(),
                "secret": "",  # keep non-null for old SQLite schema
                "max_users": default_max,
            }, None
        except Exception:
            return None, "ожидаю формат login:password@server:port"

    parts = raw.split()

    # Format 3: server port login password [max_users]
    if len(parts) >= 4:
        server = parts[0]
        try:
            port = int(parts[1])
        except Exception:
            return None, "port не число"
        # If 4th token is a number => this is likely mtproto secret + max_users
        if len(parts) >= 4 and parts[3].isdigit() and len(parts) == 4:
            # server port secret max_users
            return {
                "proxy_type": "mtproto",
                "server": server,
                "port": port,
                "login": None,
                "password": None,
                "secret": parts[2],
                "max_users": int(parts[3]),
            }, None

        # socks5 spaces
        login = parts[2]
        password = parts[3]
        max_users = int(parts[4]) if len(parts) >= 5 and parts[4].isdigit() else default_max
        return {
            "proxy_type": "socks5",
            "server": server,
            "port": port,
            "login": login,
            "password": password,
            "secret": "",  # keep non-null for old SQLite schema
            "max_users": max_users,
        }, None

    # Format 1: server port secret [max_users]
    if len(parts) >= 3:
        server = parts[0]
        try:
            port = int(parts[1])
        except Exception:
            return None, "port не число"
        secret = parts[2]
        max_users = int(parts[3]) if len(parts) >= 4 and parts[3].isdigit() else default_max
        return {
            "proxy_type": "mtproto",
            "server": server,
            "port": port,
            "login": None,
            "password": None,
            "secret": secret,
            "max_users": max_users,
        }, None

    return None, "нужно минимум 3 поля (или login:pass@server:port)"

@router.message(Command("addproxy"))
async def addproxy(message: Message):
    if not is_admin(message.from_user.id):
        return
    # everything after command
    raw = (message.text or "").split(maxsplit=1)
    if len(raw) < 2:
        await message.reply(
            "Использование:\n"
            "• /addproxy server port secret [max_users]  (MTProto)\n"
            "• /addproxy login:password@server:port     (SOCKS5)"
        )
        return

    data, err = _parse_proxy_line(raw[1])
    if not data:
        await message.reply(f"❌ Некорректно: {err}")
        return

    async with SessionLocal() as session:
        p = Proxy(
            server=data["server"],
            port=data["port"],
            proxy_type=data["proxy_type"],
            login=data["login"],
            password=data["password"],
            secret=data["secret"],
            max_users=data["max_users"],
            is_active=True,
        )
        session.add(p)
        await session.commit()
        await message.reply(
            f"✅ Добавлен прокси ID={p.id} {p.proxy_type or 'mtproto'} {p.server}:{p.port} max_users={p.max_users}"
        )

@router.message(Command("proxies"))
async def proxies(message: Message):
    if not is_admin(message.from_user.id):
        return
    async with SessionLocal() as session:
        res = await session.execute(select(Proxy).order_by(Proxy.created_at.desc()))
        proxies = res.scalars().all()
        if not proxies:
            await message.reply("Прокси нет. Добавьте: /addproxy ...")
            return
        lines = ["🧩 <b>Прокси пул</b>:"]
        for p in proxies:
            # count assignments
            cnt = (await session.execute(select(func.count()).select_from(User).join(
                __import__("app.db.models", fromlist=["ProxyAssignment"]).ProxyAssignment,
                __import__("app.db.models", fromlist=["ProxyAssignment"]).ProxyAssignment.user_id == User.id,
                isouter=True
            ))).scalar_one()  # not accurate; keep simple for now
            ptype = p.proxy_type or ("socks5" if (p.login or p.password or (p.secret and ":" in p.secret)) else "mtproto")
            if ptype == "socks5":
                user = p.login or ""
                pwd = "***" if (p.password or (p.secret and ":" in p.secret)) else ""
                lines.append(f"ID={p.id} SOCKS5 {p.server}:{p.port} {user}:{pwd} max={p.max_users} active={p.is_active}")
            else:
                sec = (p.secret or "")
                sec_short = (sec[:6] + "…") if len(sec) > 6 else sec
                lines.append(f"ID={p.id} MTPROTO {p.server}:{p.port} secret={sec_short} max={p.max_users} active={p.is_active}")
        markup = InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text="➕ Добавить прокси", callback_data="admin_addproxy")]
        ])
        await message.reply("\n".join(lines), parse_mode="HTML", reply_markup=markup)


@router.callback_query(lambda c: c.data == "admin_addproxy")
async def admin_addproxy(cb: CallbackQuery, state: FSMContext):
    if not is_admin(cb.from_user.id):
        await cb.answer("Нет доступа", show_alert=True)
        return
    await state.set_state(AdminFSM.waiting_proxies)
    await cb.message.answer(
        "Отправьте один или несколько прокси, по одному на строку:\n"
        "<code>server port secret [max_users]</code>  — MTProto\n"
        "<code>login:password@server:port</code>     — SOCKS5\n"
        "<code>server port login password [max_users]</code> — SOCKS5\n\n"
        "Примеры:\n"
        "<code>37.139.34.162 443 9f3c... 10</code>\n"
        "<code>user123:pass123@193.169.218.227:59101</code>",
        parse_mode="HTML",
    )
    await cb.answer()


@router.message(AdminFSM.waiting_proxies)
async def admin_addproxy_lines(message: Message, state: FSMContext):
    if not is_admin(message.from_user.id):
        await state.clear()
        return
    lines = [ln.strip() for ln in (message.text or "").splitlines() if ln.strip()]
    if not lines:
        await message.reply("Пусто. Пришлите строки с прокси или /cancel")
        return
    added = 0
    errors: list[str] = []
    async with SessionLocal() as session:
        for ln in lines:
            data, err = _parse_proxy_line(ln)
            if not data:
                errors.append(f"❌ {ln} ({err})")
                continue
            session.add(Proxy(
                server=data["server"],
                port=data["port"],
                proxy_type=data["proxy_type"],
                login=data["login"],
                password=data["password"],
                secret=data["secret"],
                max_users=data["max_users"],
                is_active=True,
            ))
            added += 1
        await session.commit()

    await state.clear()
    text = [f"✅ Добавлено прокси: <b>{added}</b>"]
    if errors:
        text.append("\nОшибки:")
        text.extend(errors[:10])
        if len(errors) > 10:
            text.append(f"… и ещё {len(errors)-10}")
    await message.reply("\n".join(text), parse_mode="HTML")

@router.message(Command("users"))
async def users(message: Message):
    if not is_admin(message.from_user.id):
        return
    async with SessionLocal() as session:
        cnt = (await session.execute(select(func.count(User.id)))).scalar_one()
        await message.reply(f"👥 Пользователей в базе: {cnt}")

@router.message(Command("grant"))
async def grant(message: Message):
    if not is_admin(message.from_user.id):
        return
    parts = message.text.split()
    if len(parts) < 3:
        await message.reply("Использование: /grant <user_id> <days>")
        return
    user_id = int(parts[1])
    days = int(parts[2])
    async with SessionLocal() as session:
        until = await grant_days(session, user_id, days)
        await assign_proxy(session, user_id)
        await message.reply(f"✅ Выдан доступ пользователю {user_id} до {until} (UTC)")

@router.message(Command("revoke"))
async def revoke_cmd(message: Message):
    if not is_admin(message.from_user.id):
        return
    parts = message.text.split()
    if len(parts) < 2:
        await message.reply("Использование: /revoke <user_id>")
        return
    user_id = int(parts[1])
    async with SessionLocal() as session:
        await revoke(session, user_id)
        await message.reply(f"🛑 Подписка пользователя {user_id} удалена")

@router.message(Command("markpaid"))
async def markpaid(message: Message):
    if not is_admin(message.from_user.id):
        return
    parts = message.text.split()
    if len(parts) < 2:
        await message.reply("Использование: /markpaid <payment_id>")
        return
    payment_id = int(parts[1])
    async with SessionLocal() as session:
        res = await session.execute(select(Payment).where(Payment.id==payment_id))
        p = res.scalar_one_or_none()
        if not p:
            await message.reply("Платёж не найден.")
            return
        if p.status == "paid":
            await message.reply("Уже отмечен как paid.")
            return
        # mark paid
        p.status = "paid"
        await session.commit()

        # apply subscription 30 days
        until = await grant_days(session, p.user_id, 30)

        # handle referral bonuses
        u = await get_user(session, p.user_id)
        if u and u.referrer_id:
            # inviter bonus
            await add_balance(session, u.referrer_id, settings.REFERRAL_DISCOUNT_INVITER_RUB)
            # invitee one-time discount used
            await mark_invitee_discount_used(session, u.id)

        await message.reply(f"✅ Платёж {payment_id} отмечен как paid. Доступ до {until} (UTC).")


@router.message(Command("checksent"))
async def checksent(message: Message):
    if not is_admin(message.from_user.id):
        return
    parts = message.text.split()
    if len(parts) < 2:
        await message.reply("Использование: /checksent <payment_id>")
        return
    payment_id = int(parts[1])
    async with SessionLocal() as session:
        res = await session.execute(select(Payment).where(Payment.id == payment_id))
        p = res.scalar_one_or_none()
        if not p:
            await message.reply("Платёж не найден.")
            return
        p.receipt_sent_at = datetime.utcnow()
        await session.commit()
        await message.reply(f"✅ Отмечено: чек отправлен для платежа {payment_id}.")


@router.callback_query(lambda c: c.data and c.data.startswith("admin_checksent:"))
async def admin_checksent_cb(cb: CallbackQuery):
    if not is_admin(cb.from_user.id):
        await cb.answer("Нет доступа", show_alert=True)
        return
    payment_id = int(cb.data.split(":", 1)[1])
    async with SessionLocal() as session:
        res = await session.execute(select(Payment).where(Payment.id == payment_id))
        p = res.scalar_one_or_none()
        if not p:
            await cb.answer("Платёж не найден", show_alert=True)
            return
        p.receipt_sent_at = datetime.utcnow()
        await session.commit()
    await cb.answer("✅ Чек отмечен как отправленный")


@router.callback_query(lambda c: c.data and c.data.startswith("admin_give_proxy:"))
async def admin_give_proxy(cb: CallbackQuery):
    if not is_admin(cb.from_user.id):
        await cb.answer("Нет доступа", show_alert=True)
        return
    payment_id = int(cb.data.split(":", 1)[1])
    async with SessionLocal() as session:
        res = await session.execute(select(Payment).where(Payment.id == payment_id))
        p = res.scalar_one_or_none()
        if not p:
            await cb.answer("Платёж не найден", show_alert=True)
            return
        if p.status != "paid":
            p.status = "paid"
            await session.commit()

        until = await grant_days(session, p.user_id, 30)
        proxy = await assign_proxy(session, p.user_id)

        # referral bonuses
        u = await get_user(session, p.user_id)
        if u and u.referrer_id:
            await add_balance(session, u.referrer_id, settings.REFERRAL_DISCOUNT_INVITER_RUB)
            await mark_invitee_discount_used(session, u.id)

        # send user message with connect link (proactive)
        if proxy:
            link = make_proxy_link(proxy)
            user_markup = InlineKeyboardMarkup(inline_keyboard=[
                [InlineKeyboardButton(text="🔌 Подключить в Telegram", url=link)],
                [InlineKeyboardButton(text="👤 Кабинет", callback_data="go_cabinet")],
            ])
            try:
                await cb.bot.send_message(
                    p.user_id,
                    (
                        "🎉 <b>Оплата подтверждена!</b>\n"
                        f"Доступ активирован до: <b>{until.strftime('%d.%m.%Y %H:%M (UTC)')}</b>\n\n"
                        "Нажмите кнопку ниже, чтобы подключить прокси."
                    ),
                    parse_mode="HTML",
                    reply_markup=user_markup,
                )
            except Exception:
                pass

    await cb.answer("🚀 Доступ выдан")

@router.message(Command("balance"))
async def balance(message: Message):
    if not is_admin(message.from_user.id):
        return
    parts = message.text.split()
    if len(parts) < 3:
        await message.reply("Использование: /balance <user_id> <amount_rub> (может быть отрицательным)")
        return
    user_id = int(parts[1])
    amount = int(parts[2])
    async with SessionLocal() as session:
        if amount >= 0:
            await add_balance(session, user_id, amount)
        else:
            await deduct_balance(session, user_id, abs(amount))
        await message.reply("✅ Баланс обновлён.")
