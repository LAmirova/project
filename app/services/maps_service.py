from __future__ import annotations

import asyncio
import time
from math import asin, cos, radians, sin, sqrt
from typing import Dict, List, Optional, Tuple

import httpx
from fastapi import HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.models import Item

settings = get_settings()


class YandexConfig(BaseModel):
    geocoder_enabled: bool
    suggest_enabled: bool
    routing_enabled: bool


class SuggestItem(BaseModel):
    text: str
    subtitle: Optional[str] = None


class SuggestResponse(BaseModel):
    items: List[SuggestItem]


class GeocodeResult(BaseModel):
    address: str
    latitude: float
    longitude: float
    city: Optional[str] = None


class Marker(BaseModel):
    id: int
    title: str
    address: str
    position: Optional[List[float]] = Field(default=None, description="[lat, lon] if geocoded")
    distance_km: Optional[float] = None


_GEO_CACHE: Dict[str, Tuple[float, float, Optional[str], float]] = {}
_GEO_TTL_SEC = 7 * 24 * 3600


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_radius_km = 6371.0
    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2) ** 2
    return 2 * earth_radius_km * asin(sqrt(a))


def _pick_text(value) -> str:
    if isinstance(value, dict):
        text = value.get("text")
        return text if isinstance(text, str) else ""
    return value if isinstance(value, str) else (str(value) if value is not None else "")


async def _fetch_json(url: str, params: dict, timeout: float):
    async with httpx.AsyncClient(timeout=timeout) as client:
        response = await client.get(url, params=params)
    if response.status_code != 200:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    return response.json()


async def geocode_address_cached(address: str) -> Optional[Tuple[float, float, Optional[str]]]:
    now = time.time()
    cached = _GEO_CACHE.get(address)
    if cached and (now - cached[3] < _GEO_TTL_SEC):
        return cached[0], cached[1], cached[2]

    if not settings.YANDEX_GEOCODER_API_KEY or not settings.YANDEX_GEOCODER_URL:
        return None

    params = {
        "apikey": settings.YANDEX_GEOCODER_API_KEY,
        "geocode": address,
        "format": "json",
        "lang": "ru_RU",
        "results": 1,
    }
    try:
        data = await _fetch_json(settings.YANDEX_GEOCODER_URL, params=params, timeout=8.0)
        feature = data["response"]["GeoObjectCollection"]["featureMember"][0]["GeoObject"]
        pos = feature["Point"]["pos"].split()
        lon, lat = float(pos[0]), float(pos[1])
        components = (
            feature.get("metaDataProperty", {})
            .get("GeocoderMetaData", {})
            .get("Address", {})
            .get("Components", [])
        )
        city = next(
            (c["name"] for c in components if c.get("kind") in ("locality", "area", "province", "district")),
            None,
        )
        _GEO_CACHE[address] = (lat, lon, city, now)
        return lat, lon, city
    except Exception:
        return None


async def maps_config() -> YandexConfig:
    return YandexConfig(
        geocoder_enabled=bool(settings.YANDEX_GEOCODER_API_KEY),
        suggest_enabled=bool(settings.YANDEX_SUGGEST_API_KEY),
        routing_enabled=bool(settings.YANDEX_ROUTING_API_KEY),
    )


async def maps_suggest(
    q: str,
    lang: str,
    results: int,
    lat: Optional[float],
    lon: Optional[float],
    raw: int,
):
    if not settings.YANDEX_SUGGEST_API_KEY or not settings.YANDEX_SUGGEST_URL:
        raise HTTPException(status_code=503, detail="Suggest API key not configured")

    params = {
        "apikey": settings.YANDEX_SUGGEST_API_KEY,
        "text": q,
        "lang": lang,
        "results": results,
    }
    if lat is not None and lon is not None:
        params["ll"] = f"{lon},{lat}"

    data = await _fetch_json(settings.YANDEX_SUGGEST_URL, params=params, timeout=8.0)
    if raw == 1:
        return data

    raw_items = data.get("results") or data.get("suggestions") or data.get("items") or []
    items: List[SuggestItem] = []
    for item in raw_items:
        title = _pick_text(item.get("title") or item.get("name"))
        subtitle = _pick_text(item.get("subtitle") or item.get("description") or item.get("address"))
        if title:
            items.append(SuggestItem(text=title, subtitle=subtitle or None))
    return SuggestResponse(items=items)


async def maps_geocode(address: str, lang: str, raw: int):
    if not settings.YANDEX_GEOCODER_API_KEY or not settings.YANDEX_GEOCODER_URL:
        raise HTTPException(status_code=503, detail="Geocoder API key not configured")

    params = {
        "apikey": settings.YANDEX_GEOCODER_API_KEY,
        "geocode": address,
        "lang": lang,
        "format": "json",
    }
    data = await _fetch_json(settings.YANDEX_GEOCODER_URL, params=params, timeout=8.0)
    if raw == 1:
        return JSONResponse(content=data)

    try:
        feature = data["response"]["GeoObjectCollection"]["featureMember"][0]["GeoObject"]
        pos = feature["Point"]["pos"].split()
        lon, lat = float(pos[0]), float(pos[1])
        metadata = feature.get("metaDataProperty", {}).get("GeocoderMetaData", {})
        pretty = metadata.get("text") or feature.get("name") or address
        components = metadata.get("Address", {}).get("Components", [])
        city = next(
            (c["name"] for c in components if c.get("kind") in ("locality", "area", "province", "district")),
            None,
        )
    except Exception as exc:
        raise HTTPException(status_code=404, detail="Адрес не найден") from exc

    return GeocodeResult(address=pretty, latitude=lat, longitude=lon, city=city)


async def maps_reverse(lat: float, lon: float, lang: str, raw: int):
    if raw == 1:
        if not settings.YANDEX_GEOCODER_API_KEY or not settings.YANDEX_GEOCODER_URL:
            raise HTTPException(status_code=503, detail="Geocoder API key not configured")
        params = {
            "apikey": settings.YANDEX_GEOCODER_API_KEY,
            "geocode": f"{lon},{lat}",
            "lang": lang,
            "format": "json",
            "kind": "house",
        }
        data = await _fetch_json(settings.YANDEX_GEOCODER_URL, params=params, timeout=8.0)
        return JSONResponse(content=data)
    return await maps_geocode(address=f"{lon},{lat}", lang=lang, raw=0)


async def maps_markers(
    db: AsyncSession,
    q: Optional[str],
    city: Optional[str],
    lat: Optional[float],
    lon: Optional[float],
    radius_km: Optional[float],
    limit: int,
) -> List[Marker]:
    stmt = select(Item).limit(limit)
    if q:
        stmt = stmt.where(Item.title.ilike(f"%{q}%"))
    if city:
        stmt = stmt.where(Item.address.ilike(f"%{city}%"))

    rows = (await db.execute(stmt)).scalars().all()

    async def to_marker(item: Item) -> Marker:
        marker = Marker(id=item.id, title=item.title, address=item.address, position=None, distance_km=None)
        geo = await geocode_address_cached(item.address or "")
        if geo:
            item_lat, item_lon, _ = geo
            marker.position = [item_lat, item_lon]
            if lat is not None and lon is not None:
                marker.distance_km = round(_haversine_km(lat, lon, item_lat, item_lon), 2)
        return marker

    markers = await asyncio.gather(*[to_marker(item) for item in rows])
    if radius_km is not None:
        markers = [m for m in markers if m.distance_km is not None and m.distance_km <= radius_km]
    if lat is not None and lon is not None:
        markers.sort(key=lambda m: m.distance_km if m.distance_km is not None else 1e9)
    return markers


async def maps_route(waypoints: str, mode: str, lang: str):
    if not settings.YANDEX_ROUTING_API_KEY or not settings.YANDEX_ROUTING_URL:
        raise HTTPException(status_code=503, detail="Routing API key not configured")

    params = {
        "apikey": settings.YANDEX_ROUTING_API_KEY,
        "waypoints": waypoints,
        "lang": lang,
        "mode": mode,
    }
    return await _fetch_json(settings.YANDEX_ROUTING_URL, params=params, timeout=15.0)
