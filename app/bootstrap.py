from __future__ import annotations

import mimetypes
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles


def configure_mimetypes() -> None:
    mimetypes.init()
    mimetypes.add_type("image/png", ".png", strict=True)
    mimetypes.add_type("image/jpeg", ".jpg", strict=True)
    mimetypes.add_type("image/jpeg", ".jpeg", strict=True)
    mimetypes.add_type("image/webp", ".webp", strict=True)
    mimetypes.add_type("image/gif", ".gif", strict=True)
    mimetypes.add_type("image/svg+xml", ".svg", strict=True)


def configure_static_files(app: FastAPI) -> None:
    os.makedirs("uploads", exist_ok=True)
    app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")


def configure_cors(app: FastAPI) -> None:
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"^(https?://([a-z0-9-]+\.)*tuna\.am(:\d+)?|https?://(localhost|127\.0\.0\.1)(:\d+)?)$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition"],
    )
