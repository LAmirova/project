from __future__ import annotations

from typing import List

from fastapi import APIRouter, File, Form, Request, UploadFile

from app.services.file_service import get_uploaded_file as get_uploaded_file_service
from app.services.file_service import head_uploaded_file as head_uploaded_file_service
from app.services.file_service import upload_live as upload_live_service

router = APIRouter(tags=["Files"])


@router.head("/uploads/{path:path}")
async def head_uploaded_file(path: str, request: Request):
    return await head_uploaded_file_service(path=path, request=request)


@router.get("/uploads/{path:path}")
async def get_uploaded_file(path: str, request: Request):
    return await get_uploaded_file_service(path=path, request=request)


@router.post("/files/live")
async def upload_live(
    files: List[UploadFile] = File(...),
    item_id: int | None = Form(None),
):
    return await upload_live_service(files=files, item_id=item_id)
