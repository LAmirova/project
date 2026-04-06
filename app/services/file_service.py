from __future__ import annotations

import logging
import mimetypes
import os
import shutil
import subprocess
import uuid
from typing import Dict, List, Optional

from fastapi import HTTPException, Request, Response, UploadFile
from fastapi.responses import JSONResponse, StreamingResponse

log = logging.getLogger(__name__)
UPLOADS_DIR = "uploads"

mimetypes.init()
mimetypes.add_type("image/png", ".png", strict=True)
mimetypes.add_type("image/jpeg", ".jpg", strict=True)
mimetypes.add_type("image/jpeg", ".jpeg", strict=True)
mimetypes.add_type("image/webp", ".webp", strict=True)
mimetypes.add_type("image/gif", ".gif", strict=True)
mimetypes.add_type("image/svg+xml", ".svg", strict=True)


def safe_join_uploads(rel_path: str) -> str:
    clean = rel_path.lstrip("/").replace("\\", "/")
    if ".." in clean:
        raise HTTPException(status_code=400, detail="invalid path")
    return os.path.join(UPLOADS_DIR, clean)


def detect_media_type_by_magic(full_path: str) -> str:
    try:
        with open(full_path, "rb") as file_obj:
            head = file_obj.read(16)
    except Exception:
        return "application/octet-stream"

    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if head.startswith(b"\xFF\xD8\xFF"):
        return "image/jpeg"
    if head.startswith(b"GIF87a") or head.startswith(b"GIF89a"):
        return "image/gif"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"

    ext = os.path.splitext(full_path)[1].lower()
    if ext == ".png":
        return "image/png"
    if ext in (".jpg", ".jpeg"):
        return "image/jpeg"
    if ext == ".webp":
        return "image/webp"
    if ext == ".gif":
        return "image/gif"
    if ext == ".svg":
        return "image/svg+xml"
    return mimetypes.guess_type(full_path)[0] or "application/octet-stream"


def build_common_headers(full_path: str, size: Optional[int] = None) -> dict:
    headers = {
        "Cache-Control": "public, max-age=604800",
        "Content-Disposition": f'inline; filename="{os.path.basename(full_path)}"',
        "Content-Transfer-Encoding": "binary",
        "Accept-Ranges": "bytes",
    }
    if size is not None:
        headers["Content-Length"] = str(size)
    return headers


def ensure_dir(path: str):
    os.makedirs(path, exist_ok=True)


def stem(name: str) -> str:
    base = os.path.basename(name)
    dot = base.rfind(".")
    return base[:dot] if dot > 0 else base


def save_upload(upload: UploadFile, to_path: str):
    ensure_dir(os.path.dirname(to_path))
    with open(to_path, "wb") as out:
        shutil.copyfileobj(upload.file, out)


def run_ffmpeg(cmd: list[str]):
    process = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    if process.returncode != 0:
        output = process.stdout.decode("utf-8", "ignore")
        raise RuntimeError(f"ffmpeg failed: {' '.join(cmd)}\n{output}")


async def head_uploaded_file(path: str, request: Request):
    del request
    full_path = safe_join_uploads(path)
    if not os.path.isfile(full_path):
        raise HTTPException(status_code=404, detail="Файл не найден")

    media_type = detect_media_type_by_magic(full_path)
    size = os.path.getsize(full_path)
    headers = build_common_headers(full_path, size)
    log.info("HEAD /uploads/%s -> %s, %d bytes", path, media_type, size)
    return Response(status_code=200, headers=headers, media_type=media_type)


async def get_uploaded_file(path: str, request: Request):
    del request
    full_path = safe_join_uploads(path)
    if not os.path.isfile(full_path):
        raise HTTPException(status_code=404, detail="Файл не найден")

    media_type = detect_media_type_by_magic(full_path)
    size = os.path.getsize(full_path)
    headers = build_common_headers(full_path, size)
    log.info("GET /uploads/%s -> %s, %d bytes", path, media_type, size)

    def iterfile():
        with open(full_path, "rb") as file_obj:
            while True:
                chunk = file_obj.read(64 * 1024)
                if not chunk:
                    break
                yield chunk

    return StreamingResponse(iterfile(), media_type=media_type, headers=headers, status_code=200)


async def upload_live(files: List[UploadFile], item_id: int | None):
    del item_id
    if not files:
        raise HTTPException(400, "no files")

    batch_id = uuid.uuid4().hex[:8]
    tmp_dir = os.path.join(UPLOADS_DIR, "live", batch_id)
    ensure_dir(tmp_dir)

    groups: Dict[str, Dict[str, str]] = {}
    for upload in files:
        name = upload.filename or uuid.uuid4().hex
        ext = os.path.splitext(name)[1].lower()
        dst = os.path.join(tmp_dir, name)
        save_upload(upload, dst)
        groups.setdefault(stem(name), {})[ext] = dst

    out_items = []
    out_dir = os.path.join(UPLOADS_DIR, "items")
    ensure_dir(out_dir)

    for _, paths in groups.items():
        mov = paths.get(".mov") or paths.get(".mp4")
        still = None
        for ext in (".heic", ".jpg", ".jpeg", ".png"):
            if ext in paths:
                still = paths[ext]
                break

        if not mov:
            if still:
                rel = os.path.relpath(still, UPLOADS_DIR).replace("\\", "/")
                out_items.append({"kind": "image", "url": f"/uploads/{rel}"})
            continue

        base = uuid.uuid4().hex[:12]
        mp4_path = os.path.join(out_dir, f"{base}.mp4")
        poster_jpg = os.path.join(out_dir, f"{base}.jpg")
        gif_path = os.path.join(out_dir, f"{base}.gif")

        run_ffmpeg(["ffmpeg", "-y", "-i", mov, "-frames:v", "1", "-q:v", "2", poster_jpg])
        run_ffmpeg(
            [
                "ffmpeg",
                "-y",
                "-stream_loop",
                "-1",
                "-t",
                "3",
                "-i",
                mov,
                "-vf",
                "fps=24,scale=720:-2:flags=lanczos",
                "-an",
                "-movflags",
                "+faststart",
                "-pix_fmt",
                "yuv420p",
                "-profile:v",
                "main",
                "-preset",
                "veryfast",
                "-crf",
                "23",
                mp4_path,
            ]
        )
        run_ffmpeg(
            [
                "ffmpeg",
                "-y",
                "-t",
                "3",
                "-i",
                mov,
                "-vf",
                "fps=12,scale=540:-1:flags=lanczos,split [a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle",
                gif_path,
            ]
        )

        mp4_rel = os.path.relpath(mp4_path, UPLOADS_DIR).replace("\\", "/")
        poster_rel = os.path.relpath(poster_jpg, UPLOADS_DIR).replace("\\", "/")
        gif_rel = os.path.relpath(gif_path, UPLOADS_DIR).replace("\\", "/")
        out_items.append(
            {
                "kind": "anim",
                "mp4_url": f"/uploads/{mp4_rel}",
                "poster_url": f"/uploads/{poster_rel}",
                "gif_url": f"/uploads/{gif_rel}",
            }
        )

    return JSONResponse({"items": out_items})
