from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import get_db
from app.services.maps_service import GeocodeResult, Marker, SuggestResponse, YandexConfig
from app.services.maps_service import maps_config as maps_config_service
from app.services.maps_service import maps_geocode as maps_geocode_service
from app.services.maps_service import maps_markers as maps_markers_service
from app.services.maps_service import maps_reverse as maps_reverse_service
from app.services.maps_service import maps_route as maps_route_service
from app.services.maps_service import maps_suggest as maps_suggest_service

router = APIRouter(prefix="/maps", tags=["maps"])


@router.get("/config", response_model=YandexConfig)
async def maps_config():
    return await maps_config_service()


@router.get("/suggest", response_model=SuggestResponse)
async def maps_suggest(
    q: str = Query(..., min_length=1, description="User typed text"),
    lang: str = Query("ru_RU"),
    results: int = Query(10, ge=1, le=20),
    lat: Optional[float] = Query(None, description="Широта для bias"),
    lon: Optional[float] = Query(None, description="Долгота для bias"),
    raw: int = Query(0, description="=1 чтобы вернуть сырой ответ Яндекса"),
):
    return await maps_suggest_service(q=q, lang=lang, results=results, lat=lat, lon=lon, raw=raw)


@router.get("/geocode", response_model=GeocodeResult)
async def maps_geocode(
    address: str = Query(..., description="Address text"),
    lang: str = Query("ru_RU"),
    raw: int = Query(0, description="=1 чтобы вернуть сырой ответ Яндекса"),
):
    return await maps_geocode_service(address=address, lang=lang, raw=raw)


@router.get("/reverse", response_model=GeocodeResult)
async def maps_reverse(
    lat: float = Query(...),
    lon: float = Query(...),
    lang: str = Query("ru_RU"),
    raw: int = Query(0),
):
    return await maps_reverse_service(lat=lat, lon=lon, lang=lang, raw=raw)


@router.get("/markers", response_model=List[Marker])
async def maps_markers(
    q: Optional[str] = Query(None, description="Фильтр по заголовку"),
    city: Optional[str] = Query(None, description="Фильтр по городу (по подстроке в address)"),
    lat: Optional[float] = Query(None, description="Широта пользователя (WGS84)"),
    lon: Optional[float] = Query(None, description="Долгота пользователя (WGS84)"),
    radius_km: Optional[float] = Query(None, ge=0.1, le=1000, description="Радиус отбора, км"),
    limit: int = Query(200, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
):
    return await maps_markers_service(
        db=db,
        q=q,
        city=city,
        lat=lat,
        lon=lon,
        radius_km=radius_km,
        limit=limit,
    )


@router.get("/route")
async def maps_route(
    waypoints: str = Query(..., description="Pipe-separated 'lat,lon|lat,lon' (min 2 points)"),
    mode: str = Query("auto", description="auto|pedestrian|bicycle|truck"),
    lang: str = Query("ru_RU"),
):
    return await maps_route_service(waypoints=waypoints, mode=mode, lang=lang)
