import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGeolocation } from '@/hooks/useGeolocation';
import ImageCarousel from '../../components/ImageCarousel';
import Filters from '../../components/Filters';
import Map from '../../components/Map';
import { loadYMaps } from '../../lib/yamap';
import { isFavorite, toggleFavorite } from '../../lib/favorites';
import type { Item } from '../../lib/types';
import { api } from '../../lib/api';

// ✅ рейтинг на карточке
import ItemRatingInline from '../../components/ItemRatingInline';

const FILTERS_STORAGE_KEY = 'itemsListFilters_v1';

// Закрытое тестирование: показываем только одну секцию (инструменты)
const QUICK_FILTERS = [{ id: 'tools', label: 'Инструменты', sectionId: 1 }] as const;

// ---- debounce-хук ----
function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);

  return debounced;
}

// ---- блок с текущим адресом (опциональный, но полезный UX) ----
type CurrentAddressProps = {
  coords: { latitude: number; longitude: number } | null | undefined;
  permission: string | null | undefined;
};

function CurrentAddress({ coords, permission }: CurrentAddressProps) {
  const [address, setAddress] = useState<string>('');

  useEffect(() => {
    if (!coords) return;

    const key = (import.meta as any).env?.VITE_YANDEX_MAPS_API_KEY || '';
    if (!key) return;

    loadYMaps(key)
      .then((ymaps) => ymaps.geocode([coords.latitude, coords.longitude]))
      .then((res: any) => {
        const first = res.geoObjects.get(0);
        if (first) {
          setAddress(first.getAddressLine());
        }
      })
      .catch(() => {
        // геокодинг — лишь улучшение UX
      });
  }, [coords]);

  if (permission === 'denied') {
    return (
      <div className="text-sm text-yellow-800 bg-yellow-50 border border-yellow-100 rounded-2xl px-3 py-2">
        Доступ к геолокации запрещён в настройках браузера.
      </div>
    );
  }

  if (!coords) {
    if (permission === 'prompt') {
      return (
        <div className="text-sm text-gray-500">
          Разрешите доступ к геолокации, чтобы видеть объявления рядом с вами.
        </div>
      );
    }

    return <div className="text-sm text-gray-500">Идёт определение местоположения…</div>;
  }

  return (
    <div className="text-sm text-gray-600">📍 {address || 'Моё местоположение определено'}</div>
  );
}

// ---- скелетон-карточка ----
function ItemSkeletonCard() {
  return (
    <div className="flex flex-col rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden animate-pulse">
      <div className="aspect-[4/3] bg-gray-200" />
      <div className="flex flex-col flex-1 p-4 gap-3">
        <div className="h-4 bg-gray-200 rounded w-3/4" />
        <div className="h-3 bg-gray-200 rounded w-1/2" />
        <div className="mt-auto space-y-2 pt-2">
          <div className="h-3 bg-gray-200 rounded w-2/3" />
          <div className="h-3 bg-gray-200 rounded w-1/3" />
        </div>
      </div>
    </div>
  );
}

export default function ItemsList() {
  useEffect(() => {
    document.title = 'Каталог — АрендаСити';
  }, []);

  // Геолокация
  const { coords, permission } = useGeolocation(false);
  const hasGeo = Boolean(coords);
  const geoDisabled = permission === 'denied';

  // Данные
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Поиск / город
  const [city, setCity] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const debouncedSearch = useDebouncedValue(search, 400);

  // Сортировка и радиус
  const [sortByDistance, setSortByDistance] = useState<boolean>(true);
  const [radius, setRadius] = useState<number>(25);
  const [unlimitedRadius, setUnlimitedRadius] = useState<boolean>(false);

  const [filters, setFilters] = useState<{
    section_id?: number;
    category_id?: number;
    subcategory_id?: number;
    min?: number;
    max?: number;
  }>({});

  const [sort, setSort] = useState<'distance' | 'price_asc' | 'price_desc' | 'recent'>('distance');

  // Вид: список / карта
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  // Избранное
  const [favorites, setFavorites] = useState<number[]>([]);

  // Быстрые чипы
  const [quickFilter, setQuickFilter] = useState<string | null>(null);

  // Модалка фильтров
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Синхронизация sortByDistance с sort
  useEffect(() => {
    setSort(sortByDistance ? 'distance' : 'recent');
  }, [sortByDistance]);

  const activeFiltersCount = useMemo(() => {
    let n = 0;
    if (filters.section_id) n++;
    if (filters.category_id) n++;
    if (filters.subcategory_id) n++;
    if (typeof filters.min === 'number') n++;
    if (typeof filters.max === 'number') n++;

    if (sort === 'distance') {
      n++; // режим "рядом со мной"
      if (!unlimitedRadius) n++; // ограничение радиуса
    }
    return n;
  }, [
    filters.section_id,
    filters.category_id,
    filters.subcategory_id,
    filters.min,
    filters.max,
    sort,
    unlimitedRadius,
  ]);

  // Восстановление из localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FILTERS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as any;

      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.search === 'string') setSearch(parsed.search);
        if (typeof parsed.city === 'string') setCity(parsed.city);
        if (parsed.filters && typeof parsed.filters === 'object') {
          setFilters(parsed.filters);
        }
        if (
          parsed.sort === 'distance' ||
          parsed.sort === 'price_asc' ||
          parsed.sort === 'price_desc' ||
          parsed.sort === 'recent'
        ) {
          setSort(parsed.sort);
          setSortByDistance(parsed.sort === 'distance');
        }
        if (typeof parsed.radius === 'number') setRadius(parsed.radius);
        if (typeof parsed.unlimitedRadius === 'boolean') {
          setUnlimitedRadius(parsed.unlimitedRadius);
        }
        if (parsed.viewMode === 'list' || parsed.viewMode === 'map') {
          setViewMode(parsed.viewMode);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // Сохранение в localStorage
  useEffect(() => {
    const state = {
      search,
      city,
      filters,
      sort,
      radius,
      unlimitedRadius,
      viewMode,
    };
    try {
      window.localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [search, city, filters, sort, radius, unlimitedRadius, viewMode]);

  // Инициализация избранного
  useEffect(() => {
    isFavorite(0);
    import('../../lib/favorites')
      .then((m) => m.getFavorites?.())
      .then((list) => {
        if (Array.isArray(list)) setFavorites(list);
      })
      .catch(() => {});
  }, []);

  const handleToggleFavorite = async (id: number) => {
    try {
      const active = await toggleFavorite(id);
      setFavorites((prev) => (active ? [...prev, id] : prev.filter((x) => x !== id)));
    } catch {
      // ignore
    }
  };

  // Загрузка объявлений
  useEffect(() => {
    const qs = new URLSearchParams();

    if (debouncedSearch) qs.set('q', debouncedSearch);
    if (city) qs.set('city', city);

    if (filters.section_id) qs.set('section_id', String(filters.section_id));
    if (filters.category_id) qs.set('category_id', String(filters.category_id));
    if (filters.subcategory_id) qs.set('subcategory_id', String(filters.subcategory_id));
    if (typeof filters.min === 'number') qs.set('price_min', String(filters.min));
    if (typeof filters.max === 'number') qs.set('price_max', String(filters.max));

    if (sort === 'distance' && coords) {
      qs.set('lat', String(coords.latitude));
      qs.set('lon', String(coords.longitude));
      qs.set('sort', 'distance');

      if (!unlimitedRadius && radius) {
        qs.set('radius_km', String(radius));
      }
    } else {
      qs.set('sort', sort);
    }

    setLoading(true);
    setError(null);
    api
      .get('/items', { params: Object.fromEntries(qs.entries()) as any })
      .then(({ data }) => {
        const arr: Item[] = Array.isArray(data) ? (data as any) : ((data as any)?.items ?? []);
        const onlyPublished = arr.filter(
          (it: any) => it.status === 'published' || it.status == null,
        );
        setItems(onlyPublished);
      })
      .catch((e: any) => {
        setItems([]);
        setError(e?.message || 'Не удалось загрузить каталог');
      })
      .finally(() => setLoading(false));
  }, [
    debouncedSearch,
    city,
    filters.section_id,
    filters.category_id,
    filters.subcategory_id,
    filters.min,
    filters.max,
    sort,
    coords?.latitude,
    coords?.longitude,
    radius,
    unlimitedRadius,
  ]);

  const handleResetFilters = () => {
    setSearch('');
    setCity('');
    setFilters({});
    setSort('distance');
    setSortByDistance(true);
    setRadius(25);
    setUnlimitedRadius(false);
    setQuickFilter(null);
  };

  return (
    <div className="space-y-4">
      {/* статус гео (информативно, но не шумит) */}
      {sort === 'distance' && <CurrentAddress coords={coords} permission={permission} />}

      {/* Верхняя панель поиска/сортировки */}
      <div className="card p-3 md:p-4 space-y-3">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              🔍
            </span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Что хотите арендовать?"
              className="input pl-9 pr-9"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-2 text-lg leading-none text-gray-400 hover:text-gray-600 focus-visible"
                aria-label="Очистить поиск"
              >
                ×
              </button>
            )}
          </div>

          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Город"
            className="input"
          />

          <select
            value={sort}
            onChange={(e) => {
              const val = e.target.value as 'distance' | 'price_asc' | 'price_desc' | 'recent';
              setSort(val);
              setSortByDistance(val === 'distance');
            }}
            className="input"
          >
            <option value="distance">Сначала ближайшие</option>
            <option value="recent">Сначала новые</option>
            <option value="price_asc">Сначала дешевле</option>
            <option value="price_desc">Сначала дороже</option>
          </select>
        </div>

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2">
            {QUICK_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setQuickFilter((prev) => (prev === f.id ? null : f.id));
                  setFilters((prev) => ({
                    ...prev,
                    section_id: quickFilter === f.id ? undefined : f.sectionId,
                    category_id: undefined,
                    subcategory_id: undefined,
                  }));
                }}
                className={`px-3 py-1 rounded-full text-sm border transition focus-visible ${
                  quickFilter === f.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-800 border-gray-200 hover:border-blue-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className="btn-secondary focus-visible"
            >
              ⚙ Фильтры
              {activeFiltersCount > 0 && (
                <span className="ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">
                  {activeFiltersCount}
                </span>
              )}
            </button>

            <label className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-blue-500">
              <input
                type="checkbox"
                className="accent-blue-600"
                checked={sort === 'distance'}
                disabled={geoDisabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSortByDistance(checked);
                  setSort(checked ? 'distance' : 'recent');
                }}
              />
              <span className="whitespace-nowrap">
                Рядом со мной
                <span className="ml-2 text-xs text-gray-500">
                  {geoDisabled ? 'Разрешите доступ' : !hasGeo ? 'Определяем…' : ''}
                </span>
              </span>
            </label>

            <div className="inline-flex rounded-full border border-gray-200 bg-white p-1 text-sm">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1 rounded-full transition focus-visible ${
                  viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                Списком
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`px-3 py-1 rounded-full transition focus-visible ${
                  viewMode === 'map' ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                На карте
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Модалка фильтров */}
      {filtersOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
          role="dialog"
          aria-modal="true"
        >
          <button
            className="absolute inset-0 bg-black/40"
            onClick={() => setFiltersOpen(false)}
            aria-label="Закрыть фильтры"
          />
          <div className="card relative w-full md:max-w-3xl rounded-t-2xl md:rounded-2xl p-4">
            <div className="flex items-center justify-between gap-3 pb-3">
              <div className="text-base font-semibold">Фильтры</div>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="btn-secondary focus-visible"
              >
                Закрыть
              </button>
            </div>

            <div className="space-y-4">
              <Filters
                onChange={(v) =>
                  setFilters((prev) => ({
                    ...prev,
                    ...v,
                  }))
                }
              />

              {/* Радиус — только здесь, чтобы не шумел на первом экране */}
              <div className="card p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-medium">По расстоянию</div>
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="accent-blue-600"
                      checked={sort === 'distance'}
                      disabled={geoDisabled}
                      onChange={(e) => {
                        const v = e.target.checked;
                        setSortByDistance(v);
                        setSort(v ? 'distance' : 'recent');
                      }}
                    />
                    <span>Рядом со мной</span>
                  </label>
                </div>

                {geoDisabled ? (
                  <div className="mt-2 text-sm text-gray-600">
                    Доступ к геолокации запрещён в настройках браузера.
                  </div>
                ) : sort !== 'distance' ? (
                  <div className="mt-2 text-sm text-gray-600">
                    Включите «Рядом со мной», чтобы использовать радиус и сортировку по расстоянию.
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-gray-700">Радиус</span>
                      <span className="font-medium">
                        {unlimitedRadius ? 'без ограничений' : `${radius} км`}
                      </span>
                    </div>

                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={radius}
                      onChange={(e) => setRadius(Number(e.target.value))}
                      disabled={unlimitedRadius || !coords}
                      className="w-full accent-blue-600"
                    />

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-500">
                        {!hasGeo ? 'Идёт определение местоположения…' : ''}
                      </span>

                      <button
                        type="button"
                        onClick={() => setUnlimitedRadius((v) => !v)}
                        className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                          unlimitedRadius
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-blue-400'
                        }`}
                      >
                        {unlimitedRadius ? 'Без ограничений' : 'Ограничить радиус'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="rounded-xl border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  Сбросить всё
                </button>

                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Применить
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Контент */}
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm text-gray-600">
          Найдено: <span className="font-medium">{items.length}</span>
        </div>
        {!loading && items.length === 0 && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
          >
            Сбросить фильтры
          </button>
        )}
      </div>

      {error && (
        <div className="card p-4 flex items-center justify-between gap-3">
          <div className="text-sm text-red-700">{error}</div>
          <button className="btn" type="button" onClick={() => window.location.reload()}>
            Обновить
          </button>
        </div>
      )}

      {loading && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <ItemSkeletonCard key={i} />
          ))}
        </div>
      )}

      {!loading && items.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center text-gray-500 gap-4">
          <div className="text-lg font-medium">По вашему запросу ничего не найдено</div>
          <div className="text-sm max-w-md">
            Попробуйте изменить параметры поиска или расширить радиус, чтобы увидеть больше
            вариантов.
          </div>
        </div>
      )}

      {!loading && items.length > 0 && (
        <div className="min-h-[300px]">
          {viewMode === 'list' && (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {items.map((it) => {
                const photos =
                  (it.photos || [])
                    .filter((p: any) => p.type === 'CARD' || p.is_main)
                    .sort(
                      (a: any, b: any) =>
                        (a.is_main ? -1 : 0) - (b.is_main ? -1 : 0) ||
                        (a.position || 0) - (b.position || 0),
                    )
                    .slice(0, 8)
                    .map((p: any) => ({ id: p.id, path: p.path })) ?? [];

                const distance =
                  hasGeo && typeof (it as any).distance_km === 'number'
                    ? (it as any).distance_km < 0.5
                      ? 'рядом'
                      : (it as any).distance_km.toFixed(1) + ' км'
                    : null;

                const isFav = favorites.includes(it.id);

                return (
                  <Link
                    to={`/items/${it.id}`}
                    key={it.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition  hover:shadow-sm"
                  >
                    <div className="relative">
                      <ImageCarousel
                        photos={photos}
                        className="w-full aspect-[4/3]"
                        rounded="rounded-2xl rounded-b-none"
                      />
                      {(it as any).condition && (
                        <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-medium text-white">
                          {(it as any).condition === 'new' ? 'Новая' : 'Б/у'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleToggleFavorite(it.id);
                        }}
                        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white text-lg leading-none text-red-500 shadow-sm transition hover:bg-white"
                        aria-label="Добавить в избранное"
                      >
                        {isFav ? '♥' : '♡'}
                      </button>
                    </div>

                    <div className="flex flex-col flex-1 p-4">
                      <div className="mb-2 flex items-start justify-between gap-3">
                        <div className="line-clamp-2 text-sm font-medium text-gray-900">
                          {it.title}
                        </div>
                        {distance && (
                          <div className="shrink-0 text-xs text-gray-500">{distance}</div>
                        )}
                      </div>

                      <ItemRatingInline itemId={it.id} className="mb-2" />

                      {(it as any).address && (
                        <div className="mb-2 text-xs text-gray-500 line-clamp-1">
                          {(it as any).address}
                        </div>
                      )}

                      <div className="mt-auto pt-2 text-sm font-medium text-gray-900 flex flex-wrap gap-x-3 gap-y-1">
                        {(it as any).price_day != null && (
                          <span>{(it as any).price_day} ₽/день</span>
                        )}
                        {(it as any).price_hour != null && (
                          <span className="text-gray-700">{(it as any).price_hour} ₽/час</span>
                        )}
                        {(it as any).price_month != null && (
                          <span className="text-gray-700">{(it as any).price_month} ₽/мес</span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {viewMode === 'map' && (
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
              <Map items={items} height={500} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
