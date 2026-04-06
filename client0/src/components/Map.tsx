import { useEffect, useRef, useState } from 'react';
import type { Item } from '../lib/types';
import { loadYMaps } from '../lib/yamap';
import { useGeolocation } from '@/hooks/useGeolocation';
import { fileUrl } from '../lib/api';

type Props = {
  items: Item[];
  center?: [number, number]; // [lat, lon]
  zoom?: number;
  height?: number | string;
  showUserLocation?: boolean;
};

/**
 * Выбираем центр карты:
 * Yandex Maps JS API ожидает [latitude, longitude]
 */
function pickCenter(items: Item[]): [number, number] {
  for (const i of items) {
    const lat = Number((i as any).latitude);
    const lon = Number((i as any).longitude);
    if (isFinite(lat) && isFinite(lon)) {
      // [lat, lon]
      return [lat, lon];
    }
  }
  // fallback: Москва [lat, lon]
  return [55.751244, 37.618423];
}

export default function Map({ items, center, zoom = 11, height = '100%' }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const [userPlacemark, setUserPlacemark] = useState<any>(null);
  const [address, setAddress] = useState<string>('');
  const [activeItem, setActiveItem] = useState<Item | null>(null);
  const [mapZoom, setMapZoom] = useState<number>(zoom);

  const { coords, permission, error } = useGeolocation(showUserLocation);

  // Инициализация карты
  useEffect(() => {
    let mounted = true;
    const key = (import.meta as any).env?.VITE_YANDEX_MAPS_API_KEY || '';

    loadYMaps(key)
      .then((ymaps) => {
        if (!mounted || !ref.current) return;

        const initialCenter = center || pickCenter(items);

        const map = new ymaps.Map(ref.current, {
          center: initialCenter, // [lat, lon]
          zoom,
          controls: ['zoomControl', 'typeSelector', 'fullscreenControl'],
        });

        // Улучшаем внешний вид контролов
        try {
          const zoomControl = map.controls.get('zoomControl');
          zoomControl && zoomControl.options.set({ size: 'small' });
        } catch {
          // ignore
        }

        // Следим за зумом
        map.events.add('boundschange', (e: any) => {
          const newZoom = e.get('newZoom');
          if (typeof newZoom === 'number') {
            setMapZoom(newZoom);
          }
        });

        mapRef.current = map;
        updatePlacemarks(ymaps, map, items, (item) => setActiveItem(item));
      })
      .catch(console.error);

    return () => {
      mounted = false;
      try {
        if (mapRef.current) {
          mapRef.current.destroy();
          mapRef.current = null;
        }
      } catch {
        // ignore
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Обновляем маркеры при изменении items
  useEffect(() => {
    const ymaps = (window as any).ymaps;
    if (!mapRef.current || !ymaps) return;
    updatePlacemarks(ymaps, mapRef.current, items, (item) => setActiveItem(item));
  }, [items]);

  // Геолокация пользователя
  useEffect(() => {
    const ymaps = (window as any).ymaps;
    if (!ymaps || !mapRef.current || !coords) return;

    // [lat, lon] для JS API
    const pos: [number, number] = [coords.latitude, coords.longitude];

    if (!userPlacemark) {
      const placemark = new ymaps.Placemark(
        pos,
        { balloonContent: 'Вы здесь' },
        { preset: 'islands#blueCircleIcon' },
      );
      mapRef.current.geoObjects.add(placemark);
      setUserPlacemark(placemark);
    } else {
      userPlacemark.geometry.setCoordinates(pos);
    }

    // Центруем по пользователю ТОЛЬКО если нет объявлений
    const clusterer = (mapRef.current as any).__clusterer;
    if (!clusterer || clusterer.getGeoObjects().length === 0) {
      mapRef.current.setCenter(pos, 13);
    }

    // Обратное геокодирование для получения адреса
    ymaps.geocode(pos).then((res: any) => {
      const firstGeoObject = res.geoObjects.get(0);
      if (firstGeoObject) {
        const addr = firstGeoObject.getAddressLine();
        setAddress(addr);
      }
    });
  }, [coords]);

  const showMiniCard = activeItem && mapZoom >= 11;

  // Подготовка превью-фото для активной карточки
  const activePreviewPath =
    activeItem &&
    (() => {
      const photos = ((activeItem as any).photos || []) as Array<any>;
      if (!photos.length) return null;
      const cardPhotos = photos.filter((p) => p.type === 'CARD');
      const main =
        cardPhotos.find((p) => p.is_main) ||
        cardPhotos[0] ||
        photos.find((p) => p.is_main) ||
        photos[0];
      return main?.path || null;
    })();

  return (
    <div className="relative" style={{ width: '100%', height }}>
      <div ref={ref} className="w-full h-full" />

      {/* Блок с адресом пользователя */}
      {showUserLocation && address && (
        <div className="absolute top-2 right-2 bg-white shadow-sm rounded-xl p-3 text-sm text-gray-800 z-10">
          📍 <span className="font-medium">{address}</span>
        </div>
      )}

      {error && (
        <div className="absolute top-2 right-2 bg-red-100 text-red-700 rounded p-2 z-10">
          {error}
        </div>
      )}

      {permission === 'denied' && (
        <div className="absolute top-2 right-2 bg-yellow-100 text-yellow-800 rounded p-2 z-10">
          Доступ к геолокации запрещён
        </div>
      )}

      {/* Мини-карточка объявления при выборе маркера */}
      {showMiniCard && activeItem && (
        <div className="absolute left-1/2 bottom-3 z-10 w-full max-w-md -translate-x-1/2 px-3">
          <div className="flex flex-row gap-3 rounded-2xl bg-white shadow-sm border border-gray-200 overflow-hidden">
            {activePreviewPath && (
              <div className="h-24 w-28 shrink-0 overflow-hidden bg-gray-100">
                <img
                  src={fileUrl(activePreviewPath)}
                  alt={activeItem.title}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              </div>
            )}
            <div className="flex flex-col flex-1 pt-3 pr-3 pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="text-sm font-semibold text-gray-900 line-clamp-2">
                  {activeItem.title}
                </div>
                <button
                  type="button"
                  className="text-gray-400 hover:text-gray-600"
                  onClick={() => setActiveItem(null)}
                >
                  ×
                </button>
              </div>
              {activeItem.address && (
                <div className="mt-1 text-xs text-gray-500 line-clamp-2">{activeItem.address}</div>
              )}
              <div className="mt-auto pt-2 flex items-center justify-between gap-3">
                <div className="text-sm font-medium text-gray-900 flex flex-wrap gap-x-2 gap-y-1">
                  {(activeItem as any).price_day != null && (
                    <span>{(activeItem as any).price_day} ₽/день</span>
                  )}
                  {(activeItem as any).price_hour != null && (
                    <span className="text-gray-700">{(activeItem as any).price_hour} ₽/час</span>
                  )}
                  {(activeItem as any).price_month != null && (
                    <span className="text-gray-700">{(activeItem as any).price_month} ₽/мес</span>
                  )}
                </div>
                <a
                  href={`/items/${activeItem.id}`}
                  className="shrink-0 inline-flex items-center justify-center rounded-full bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  Открыть
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Создаём и размещаем плейсмарки объявлений.
 * Используем кластеризатор, чтобы карта выглядела аккуратно при большом числе объявлений.
 * Подсвечиваем активный маркер синим цветом.
 */
function updatePlacemarks(ymaps: any, map: any, items: Item[], onSelect?: (item: Item) => void) {
  placemarksCleanup(map);

  // Инициализируем (или переиспользуем) кластеризатор
  let clusterer = (map as any).__clusterer;
  if (!clusterer) {
    clusterer = new ymaps.Clusterer({
      preset: 'islands#invertedRedClusterIcons',
      groupByCoordinates: false,
      clusterDisableClickZoom: false,
      clusterOpenBalloonOnClick: true,
    });
    map.geoObjects.add(clusterer);
    (map as any).__clusterer = clusterer;
  } else {
    clusterer.removeAll();
  }

  const geos: any[] = [];
  for (const it of items) {
    const lat = Number((it as any).latitude);
    const lon = Number((it as any).longitude);
    if (!isFinite(lat) || !isFinite(lon)) continue;

    // [lat, lon] для JS API
    const coords: [number, number] = [lat, lon];

    const pm = new ymaps.Placemark(
      coords,
      {
        balloonContentBody: `
        <div style="font-size:13px;line-height:1.3">
          <div style="font-weight:600;margin-bottom:4px">${escapeHtml(
            (it as any).title || 'Без названия',
          )}</div>
          <div style="color:#666;margin-bottom:6px">${escapeHtml((it as any).address || '')}</div>
          <a href="/items/${(it as any).id}" style="font-size:12px">Открыть</a>
        </div>
      `,
      },
      {
        preset: 'islands#redIcon',
      },
    );

    // Подсветка выбранного маркера и мини-карточка
    if (onSelect) {
      pm.events.add('click', () => {
        // сбрасываем предыдущий активный
        const lastActive = (map as any).__activePlacemark;
        if (lastActive && lastActive !== pm) {
          try {
            lastActive.options.set('preset', 'islands#redIcon');
          } catch {
            // ignore
          }
        }
        // делаем текущий активным
        try {
          pm.options.set('preset', 'islands#blueIcon');
        } catch {
          // ignore
        }
        (map as any).__activePlacemark = pm;

        onSelect(it);
      });
    }

    geos.push(pm);
  }

  if (geos.length) {
    clusterer.add(geos);

    const bounds = clusterer.getBounds();
    if (bounds) {
      map.setBounds(bounds, { checkZoomRange: true, zoomMargin: 30 });
    }
  }
}

function placemarksCleanup(map: any) {
  const clusterer = (map as any).__clusterer;
  if (clusterer) {
    try {
      clusterer.removeAll();
    } catch {
      // ignore
    }
  }
  (map as any).__activePlacemark = null;
}

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (m) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;',
      })[m] as string,
  );
}
