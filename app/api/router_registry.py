from __future__ import annotations

from fastapi import FastAPI

from app.api import admin_items
from app.api import admin_stats
from app.api import auth
from app.api import billing
from app.api import chats
from app.api import deals
from app.api import files
from app.api import items
from app.api import maps
from app.api import moderation
from app.api import notifications
from app.api import signing
from app.api import taxonomy
from app.api import templates
from app.api import users


def include_api_routers(app: FastAPI) -> None:
    app.include_router(files.router, prefix="/api")
    app.include_router(auth.router, prefix="/api", tags=["Auth"])
    app.include_router(users.router, prefix="/api")
    app.include_router(items.router, prefix="/api")
    app.include_router(templates.router, prefix="/api")
    app.include_router(maps.router, prefix="/api")
    app.include_router(chats.router, prefix="/api")
    app.include_router(moderation.router, prefix="/api")
    app.include_router(billing.router, prefix="/api")
    app.include_router(admin_items.router, prefix="/api")
    app.include_router(admin_stats.router, prefix="/api")
    app.include_router(taxonomy.router, prefix="/api")
    app.include_router(taxonomy.public_router, prefix="/api")
    app.include_router(deals.router, prefix="/api")
    app.include_router(signing.router, prefix="/api")
    app.include_router(notifications.router, prefix="/api")
