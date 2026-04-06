from aiogram import Router
from .start import router as start_router
from .callbacks import router as cb_router
from .admin import router as admin_router
from .support import router as support_router

router = Router()
router.include_router(start_router)
router.include_router(cb_router)
router.include_router(admin_router)
router.include_router(support_router)
