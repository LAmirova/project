from __future__ import annotations
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from ..db.models import Proxy, ProxyAssignment
from ..config import settings

from urllib.parse import quote


def _infer_type(proxy: Proxy) -> str:
    """Infer proxy type for backward compatibility."""
    if proxy.proxy_type:
        return proxy.proxy_type
    # If we already have login/password columns - socks
    if (proxy.login or proxy.password):
        return "socks5"
    # Old DB stored 'login:pass' in secret for socks
    if proxy.secret and ":" in proxy.secret:
        return "socks5"
    return "mtproto"


def _split_cred(secret_like: str) -> tuple[str | None, str | None]:
    if not secret_like or ":" not in secret_like:
        return None, None
    user, pwd = secret_like.split(":", 1)
    user = user.strip() or None
    pwd = pwd.strip() or None
    return user, pwd

def make_proxy_link(proxy: Proxy) -> str:
    """Return Telegram connect link for proxy.

    Supported:
    - MTProto: https://t.me/proxy?server=...&port=...&secret=...
    - SOCKS5:  https://t.me/socks?server=...&port=...&user=...&pass=...
    """
    ptype = _infer_type(proxy)
    server = quote(str(proxy.server), safe="")
    port = int(proxy.port)

    if ptype == "socks5":
        user = proxy.login
        pwd = proxy.password
        # legacy: login:pass stored in secret
        if (not user or not pwd) and proxy.secret:
            u2, p2 = _split_cred(proxy.secret)
            user = user or u2
            pwd = pwd or p2
        user_q = quote(user or "", safe="")
        pwd_q = quote(pwd or "", safe="")
        return f"https://t.me/socks?server={server}&port={port}&user={user_q}&pass={pwd_q}"

    # mtproto
    secret = quote((proxy.secret or "").strip(), safe="")
    return f"https://t.me/proxy?server={server}&port={port}&secret={secret}"

async def get_user_assignment(session: AsyncSession, user_id: int) -> Proxy | None:
    q = (
        select(Proxy)
        .join(ProxyAssignment, ProxyAssignment.proxy_id == Proxy.id)
        .where(ProxyAssignment.user_id == user_id)
        .limit(1)
    )
    res = await session.execute(q)
    # If duplicates exist, we still want "first" instead of crashing.
    return res.scalars().first()

async def assign_proxy(session: AsyncSession, user_id: int) -> Proxy | None:
    # If already assigned, return it
    existing = await get_user_assignment(session, user_id)
    if existing:
        return existing

    # Find an active proxy with capacity
    # Count assignments per proxy
    q = (
        select(Proxy, func.count(ProxyAssignment.id).label("cnt"))
        .outerjoin(ProxyAssignment, ProxyAssignment.proxy_id == Proxy.id)
        .where(Proxy.is_active == True)  # noqa: E712
        .group_by(Proxy.id)
        .order_by(func.count(ProxyAssignment.id).asc(), Proxy.created_at.asc())
    )
    res = await session.execute(q)
    rows = res.all()
    for proxy, cnt in rows:
        if int(cnt) < int(proxy.max_users or settings.MAX_USERS_PER_PROXY_DEFAULT):
            session.add(ProxyAssignment(user_id=user_id, proxy_id=proxy.id))
            await session.commit()
            return proxy
    return None
