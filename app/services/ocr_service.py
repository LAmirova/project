# app/services/ocr_service.py
from __future__ import annotations

import asyncio
import logging
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np

try:
    import cv2  # noqa: F401
except Exception:
    cv2 = None  # type: ignore

logger = logging.getLogger(__name__)


def _ensure_legacy_path_added() -> None:
    """
    Ищем каталог RussianDocsOCR и добавляем в sys.path.
    Можно задать явный путь через переменную окружения RUSSIAN_DOC_OCR_PATH.
    """
    env_path = os.getenv("RUSSIAN_DOC_OCR_PATH", "").strip()
    if env_path:
        p = Path(env_path).resolve()
        if p.is_dir() and str(p) not in sys.path:
            sys.path.insert(0, str(p))
        return

    here = Path(__file__).resolve()
    # проверяем несколько уровней над app/services
    for up in [here.parent, here.parent.parent, here.parent.parent.parent]:
        candidate = up / "RussianDocsOCR"
        if candidate.is_dir():
            to_add = str(candidate.resolve())
            if to_add not in sys.path:
                sys.path.insert(0, to_add)
            return

    # запасной вариант: app/RussianDocsOCR
    for up in [here.parent.parent, here.parent.parent.parent]:
        candidate = up / "app" / "RussianDocsOCR"
        if candidate.is_dir():
            to_add = str(candidate.resolve())
            if to_add not in sys.path:
                sys.path.insert(0, to_add)
            return
    # если не нашли — импорт ниже упадёт с понятной ошибкой


def _import_pipeline():
    """
    Нормализованный импорт Pipeline с учётом разных раскладок репозитория.
    Предпочтительно: `from document_processing import Pipeline`.
    """
    # 1) как в README в корне RussianDocsOCR
    try:
        from document_processing import Pipeline  # type: ignore
        return Pipeline
    except Exception:
        pass
    # 2) если RussianDocsOCR оформлен как пакет
    try:
        from RussianDocsOCR.document_processing import Pipeline  # type: ignore
        return Pipeline
    except Exception:
        pass
    # 3) старая вложенная раскладка
    try:
        from RussianDocsOCR.russian_docs_ocr.document_processing import Pipeline  # type: ignore
        return Pipeline
    except Exception as e:
        raise ImportError(
            "Не удалось импортировать Pipeline из RussianDocsOCR. "
            "Укажите путь к каталогу через переменную окружения RUSSIAN_DOC_OCR_PATH "
            "или положите RussianDocsOCR рядом с корнем проекта."
        ) from e


class OCRService:
    """
    Обёртка над RussianDocsOCR Pipeline.

    По документации Pipeline вызывается как функция:
        result = pipeline(img_path=<path_or_np.ndarray>, ...)
    """

    def __init__(self, enabled: bool = True, device: str = "cpu") -> None:
        self.enabled = enabled
        self.device = device
        self._pipeline = None
        self._executor: Optional[ThreadPoolExecutor] = None

        if not enabled:
            logger.info("OCR disabled by settings")
            return

        if cv2 is None:
            logger.error("OpenCV (cv2) не установлен. Установите: pip install opencv-python-headless")
            self.enabled = False
            return

        try:
            _ensure_legacy_path_added()
            Pipeline = _import_pipeline()

            logger.info("DEVICE: %s", device)
            # по доке: model_format ∈ {'ONNX','OpenVINO','CoreML'}
            self._pipeline = Pipeline(model_format="ONNX", device=device)
            self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="ocr")
        except Exception as e:
            logger.error("Failed to init RussianDocsOCR Pipeline: %s", e, exc_info=True)
            self.enabled = False

    def _ensure_ready(self) -> None:
        if not self.enabled or self._pipeline is None:
            raise RuntimeError(
                "OCRService отключён или не инициализирован. "
                "Проверьте наличие каталога RussianDocsOCR или задайте RUSSIAN_DOC_OCR_PATH."
            )

    @staticmethod
    def _decode_image(image_bytes: bytes):
        import cv2 as _cv2
        if not image_bytes:
            raise ValueError("Пустой файл изображения")
        arr = np.frombuffer(image_bytes, dtype=np.uint8)
        img = _cv2.imdecode(arr, _cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("Не удалось прочитать изображение (cv2.imdecode вернул None)")
        return img

    async def _call_pipeline_async(
        self,
        img: np.ndarray,
        *,
        get_doc_borders: bool = True,
        find_text_fields: bool = True,
        ocr: bool = True,
        check_quality: bool = False,
        low_quality: bool = True,
        img_size: int = 1500,
    ) -> Any:
        """
        Вызов инстанса Pipeline как функции (согласно документации к RussianDocsOCR).
        """
        pipeline = self._pipeline
        assert pipeline is not None

        def _run():
            return pipeline(
                img_path=img,  # допускается np.ndarray
                get_doc_borders=get_doc_borders,
                find_text_fields=find_text_fields,
                ocr=ocr,
                check_quality=check_quality,
                low_quality=low_quality,
                img_size=img_size,
            )

        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(self._executor, _run)

    async def ocr_passport_main(self, image_bytes: bytes) -> Dict[str, Any]:
        """
        Распознать главную страницу паспорта РФ.
        Возвращает {"ocr": <dict>, "doctype": <str>} либо бросает ValueError.
        """
        self._ensure_ready()
        img = self._decode_image(image_bytes)

        result = await self._call_pipeline_async(
            img,
            get_doc_borders=True,
            find_text_fields=True,
            ocr=True,
            check_quality=False,
            low_quality=True,
            img_size=1500,
        )

        # нормализуем результат
        ocr = getattr(result, "ocr", None) if not isinstance(result, dict) else result.get("ocr")
        doctype = getattr(result, "doctype", None) if not isinstance(result, dict) else result.get("doctype")
        doctype_s = (doctype or "").lower()

        if not ocr or ("passport" not in doctype_s and "паспорт" not in doctype_s):
            raise ValueError("Не удалось распознать данные паспорта или документ не является паспортом.")

        return {"ocr": ocr, "doctype": doctype_s}

    async def aclose(self) -> None:
        if self._executor:
            self._executor.shutdown(wait=False, cancel_futures=True)
            self._executor = None
