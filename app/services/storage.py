from __future__ import annotations

import os
import uuid
from typing import Tuple
from pathlib import Path

from fastapi import UploadFile

BASE_DIR = os.getenv("UPLOADS_DIR", "uploads")


async def ensure_uploads_dir() -> str:
    os.makedirs(BASE_DIR, exist_ok=True)
    return BASE_DIR


async def save_upload(file: UploadFile, subdir: str | None = None) -> Tuple[str, str]:
    """Save an UploadFile to disk and return (filesystem_path, public_path).

    public_path is what you can store in DB (e.g., 'uploads/<name>').
    """
    root = await ensure_uploads_dir()
    if subdir:
        root = os.path.join(root, subdir)
        os.makedirs(root, exist_ok=True)

    ext = os.path.splitext(file.filename or "")[1].lower()
    name = f"{uuid.uuid4().hex}{ext}"
    fs_path = os.path.join(root, name)

    content = await file.read()
    with open(fs_path, "wb") as f:
        f.write(content)

    public_path = Path(fs_path).as_posix()
    if public_path.startswith("./"):
        public_path = public_path[2:]
    return fs_path, public_path
