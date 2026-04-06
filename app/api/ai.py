from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin_user
from app.db.base import get_db
from app.db.models import User
from app.services.ai_admin import classify_item as classify_item_service
from app.services.ai_admin import propose_categories as propose_categories_service

router = APIRouter(prefix="/admin/ai", tags=["Admin/AI"])


@router.post("/classify/{item_id}")
async def ai_classify(item_id: int, db: AsyncSession = Depends(get_db), _admin: User = Depends(get_current_admin_user)):
    return await classify_item_service(item_id=item_id, db=db)


@router.post("/propose_categories/{item_id}")
async def ai_propose_categories(
    item_id: int, db: AsyncSession = Depends(get_db), _admin: User = Depends(get_current_admin_user)
):
    return await propose_categories_service(item_id=item_id, db=db)
