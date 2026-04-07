import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useGeolocation } from '@/hooks/useGeolocation';
import ImageCarousel from '../../components/ImageCarousel';
import Map from '../../components/Map';
import { toggleFavorite } from '../../lib/favorites';
import type { Item } from '../../lib/types';
import { api } from '../../lib/api';
import ItemRatingInline from '../../components/ItemRatingInline';
import FiltersModal from '../../components/FiltersModal';

const FILTERS_STORAGE_KEY = 'itemsListFilters_v1';

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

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
    import('../../lib/yamap').then(({ loadYMaps }) => {
      loadYMaps(key)
        .then((ymaps) => ymaps.geocode([coords.latitude, coords.longitude]))
        .then((res: any) => {
          const first = res.geoObjects.get(0);
          if (first) setAddress(first.getAddressLine());
        })
        .catch(() => {});
    });
  }, [coords]);

  if (permission === 'denied') {
    return <div className="text-xs text-gray-400">Доступ к геолокации запрещён</div>;
  }

  if (!coords) {
    return <div className="text-xs text-gray-400">Определяем местоположение...</div>;
  }

  return <div className="text-xs text-gray-500">{address || 'Ваше местоположение'}</div>;
}

function ItemSkeletonCard() {
  return (
    <div className="rounded-xl bg-white border border-gray-100 overflow-hidden animate-pulse">
      <div className="aspect-[4/3] bg-gray-100" />
      <div className="p-3 space-y-2">
        <div className="h-4 bg-gray-100 rounded w-3/4" />
        <div className="h-3 bg-gray-100 rounded w-1/2" />
        <div className="h-3 bg-gray-100 rounded w-2/3" />
      </div>
    </div>
  );
}

export default function ItemsList() {
  useEffect(() => {
    document.title = 'Каталог — Прокат';
  }, []);

  const { coords, permission } = useGeolocation(false);
  const hasGeo = Boolean(coords);
  const geoDisabled = permission === 'denied';

  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [city, setCity] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const debouncedSearch = useDebouncedValue(search, 400);
  const [sort, setSort] = useState<'recent' | 'price_asc' | 'price_desc'>('recent');
  const [sortByDistance, setSortByDistance] = useState<boolean>(false);
  const [radius, setRadius] = useState<number>(25);
  const [unlimitedRadius, setUnlimitedRadius] = useState<boolean>(false);
  const [filters, setFilters] = useState<{
    section_id?: number;
    category_id?: number;
    subcategory_id?: number;
    min?: number;
    max?: number;
  }>({});
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [favorites, setFavorites] = useState<number[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Загрузка сохранённых фильтров
  useEffect(() => {
    try {
      const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.city === 'string') setCity(parsed.city);
      if (parsed.filters) setFilters(parsed.filters);
      if (parsed.sort === 'recent' || parsed.sort === 'price_asc' || parsed.sort === 'price_desc') setSort(parsed.sort);
      if (typeof parsed.radius === 'number') setRadius(parsed.radius);
      if (typeof parsed.unlimitedRadius === 'boolean') setUnlimitedRadius(parsed.unlimitedRadius);
      if (parsed.viewMode === 'list' || parsed.viewMode === 'map') setViewMode(parsed.viewMode);
    } catch {}
  }, []);

  // Сохранение фильтров
  useEffect(() => {
    localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify({ city, filters, sort, radius, unlimitedRadius, viewMode }));
  }, [city, filters, sort, radius, unlimitedRadius, viewMode]);

  // Избранное
  useEffect(() => {
    import('../../lib/favorites').then((m) => m.getFavorites?.()).then(setFavorites).catch(() => {});
  }, []);

  const handleToggleFavorite = async (id: number) => {
    try {
      const active = await toggleFavorite(id);
      setFavorites((prev) => (active ? [...prev, id] : prev.filter((x) => x !== id)));
    } catch {}
  };

  // Загрузка товаров
  useEffect(() => {
    const qs = new URLSearchParams();
    if (debouncedSearch) qs.set('q', debouncedSearch);
    if (city) qs.set('city', city);
    if (filters.section_id) qs.set('section_id', String(filters.section_id));
    if (filters.category_id) qs.set('category_id', String(filters.category_id));
    if (filters.subcategory_id) qs.set('subcategory_id', String(filters.subcategory_id));
    if (typeof filters.min === 'number') qs.set('price_min', String(filters.min));
    if (typeof filters.max === 'number') qs.set('price_max', String(filters.max));

    if (sortByDistance && coords) {
      qs.set('lat', String(coords.latitude));
      qs.set('lon', String(coords.longitude));
      qs.set('sort', 'distance');
      if (!unlimitedRadius && radius) qs.set('radius_km', String(radius));
    } else {
      qs.set('sort', sort);
    }

    setLoading(true);
    setError(null);
    api.get('/items', { params: Object.fromEntries(qs.entries()) })
      .then(({ data }) => {
        const arr = Array.isArray(data) ? data : (data?.items ?? []);
        setItems(arr.filter((it: any) => it.status === 'published' || it.status == null));
      })
      .catch((e) => {
        setItems([]);
        setError(e?.message || 'Не удалось загрузить каталог');
      })
      .finally(() => setLoading(false));
  }, [debouncedSearch, city, filters, sort, sortByDistance, coords?.latitude, coords?.longitude, radius, unlimitedRadius]);

  const handleResetFilters = () => {
    setCity('');
    setFilters({});
    setSort('recent');
    setSortByDistance(false);
    setRadius(25);
    setUnlimitedRadius(false);
  };

  const getBestPrice = (item: Item) => {
    const prices = [];
    if (item.price_hour) prices.push({ value: item.price_hour, label: 'час' });
    if (item.price_day) prices.push({ value: item.price_day, label: 'сутки' });
    if (item.price_month) prices.push({ value: item.price_month, label: 'мес' });
    if (prices.length === 0) return null;
    return prices.reduce((a, b) => a.value < b.value ? a : b);
  };

  const activeFiltersCount = useMemo(() => {
    let n = 0;
    if (filters.section_id) n++;
    if (filters.category_id) n++;
    if (filters.subcategory_id) n++;
    if (typeof filters.min === 'number') n++;
    if (typeof filters.max === 'number') n++;
    if (city) n++;
    return n;
  }, [filters, city]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 space-y-4">
      
      {/* Панель управления — компактная */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Кнопка фильтров */}
        <button
          onClick={() => setFiltersOpen(true)}
          className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-200 bg-white text-sm hover:bg-gray-50 transition"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
          </svg>
          Фильтры
          {activeFiltersCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#6959FD] text-white text-[9px] flex items-center justify-center">
              {activeFiltersCount}
            </span>
          )}
        </button>

        {/* Сортировка */}
        <div className="flex items-center gap-0.5 bg-gray-100 rounded-full p-0.5">
          <button
            onClick={() => { setSort('recent'); setSortByDistance(false); }}
            className={`px-3 py-1 rounded-full text-xs transition ${
              sort === 'recent' && !sortByDistance ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'
            }`}
          >
            Новые
          </button>
          <button
            onClick={() => { setSort('price_asc'); setSortByDistance(false); }}
            className={`px-3 py-1 rounded-full text-xs transition ${
              sort === 'price_asc' && !sortByDistance ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'
            }`}
          >
            Дешевле
          </button>
          <button
            onClick={() => { setSort('price_desc'); setSortByDistance(false); }}
            className={`px-3 py-1 rounded-full text-xs transition ${
              sort === 'price_desc' && !sortByDistance ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'
            }`}
          >
            Дороже
          </button>
        </div>

        {/* Рядом со мной */}
        <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gray-100 text-xs">
          <input
            type="checkbox"
            checked={sortByDistance}
            disabled={geoDisabled}
            onChange={(e) => setSortByDistance(e.target.checked)}
            className="w-3.5 h-3.5"
          />
          <span>Рядом</span>
        </label>

        {/* Переключатель списка/карты */}
        <div className="flex rounded-full bg-gray-100 p-0.5 ml-auto">
          <button
            onClick={() => setViewMode('list')}
            className={`px-3 py-1 rounded-full text-xs transition ${
              viewMode === 'list' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'
            }`}
          >
            Список
          </button>
          <button
            onClick={() => setViewMode('map')}
            className={`px-3 py-1 rounded-full text-xs transition ${
              viewMode === 'map' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'
            }`}
          >
            Карта
          </button>
        </div>
      </div>

      {/* Статус геолокации (маленький) */}
      {sortByDistance && (
        <div className="flex items-center gap-1 text-xs">
          <CurrentAddress coords={coords} permission={permission} />
        </div>
      )}

      {/* Результаты */}
      <div className="flex justify-between items-center">
        <div className="text-xs text-gray-500">
          Найдено <span className="font-medium text-gray-900">{items.length}</span>
        </div>
        {!loading && items.length > 0 && activeFiltersCount > 0 && (
          <button onClick={handleResetFilters} className="text-xs text-[#6959FD] hover:underline">
            Сбросить всё
          </button>
        )}
      </div>

      {/* Ошибка */}
      {error && (
        <div className="bg-red-50 border border-red-100 rounded-xl p-3 text-red-600 text-xs">
          {error}
          <button onClick={() => window.location.reload()} className="ml-2 underline">Обновить</button>
        </div>
      )}

      {/* Загрузка */}
      {loading && (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <ItemSkeletonCard key={i} />
          ))}
        </div>
      )}

      {/* Пусто */}
      {!loading && items.length === 0 && !error && (
        <div className="text-center py-12">
          <p className="text-gray-400 text-sm">Ничего не найдено</p>
          <button onClick={handleResetFilters} className="text-xs text-[#6959FD] hover:underline mt-2">
            Сбросить фильтры
          </button>
        </div>
      )}

      {/* Список товаров */}
      {!loading && items.length > 0 && viewMode === 'list' && (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <AnimatePresence mode="popLayout">
            {items.map((it, idx) => {
              const photos = (it.photos || [])
                .filter((p: any) => p.type === 'CARD' || p.is_main)
                .slice(0, 8)
                .map((p: any) => ({ id: p.id, path: p.path }));
              const distance = hasGeo && typeof (it as any).distance_km === 'number'
                ? (it as any).distance_km < 0.5 ? 'рядом' : `${(it as any).distance_km.toFixed(1)} км`
                : null;
              const isFav = favorites.includes(it.id);
              const bestPrice = getBestPrice(it);

              return (
                <motion.div
                  key={it.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: idx * 0.02 }}
                >
                  <Link to={`/items/${it.id}`} className="group block bg-white rounded-xl border border-gray-100 overflow-hidden hover:shadow-md transition">
                    <div className="relative">
                      <ImageCarousel photos={photos} className="w-full aspect-[4/3]" rounded="rounded-xl rounded-b-none" />
                      {it.condition && (
                        <span className="absolute left-2 top-2 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[9px]">
                          {it.condition === 'new' ? 'Новый' : 'Б/у'}
                        </span>
                      )}
                      <button
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleToggleFavorite(it.id); }}
                        className={`absolute right-2 top-2 w-7 h-7 rounded-full flex items-center justify-center transition ${
                          isFav ? 'bg-rose-500 text-white' : 'bg-white/80 text-gray-400 hover:text-rose-500'
                        }`}
                      >
                        {isFav ? '❤️' : '🤍'}
                      </button>
                    </div>
                    <div className="p-2.5">
                      <h3 className="font-medium text-xs text-gray-900 line-clamp-1">
                        {it.title}
                      </h3>
                      <div className="flex items-center gap-1 mt-0.5">
                        <span className="text-[9px] text-gray-500">★ 4.6</span>
                        <span className="text-[9px] text-gray-400">· 76 отзывов</span>
                        {distance && <span className="text-[9px] text-gray-400 ml-auto">{distance}</span>}
                      </div>
                      {it.address && (
                        <p className="text-[9px] text-gray-400 line-clamp-1 mt-0.5">{it.address}</p>
                      )}
                      
                      {/* Цены */}
                      {bestPrice && (
                        <div className="flex items-baseline gap-0.5 bg-emerald-50 px-1.5 py-0.5 rounded-lg mt-1.5 w-fit">
                          <span className="text-[8px] text-emerald-600 font-medium">от</span>
                          <span className="text-xs font-bold text-emerald-700">
                            {bestPrice.value.toLocaleString()} ₽
                          </span>
                          <span className="text-[8px] text-emerald-500">/{bestPrice.label}</span>
                        </div>
                      )}
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Карта */}
      {!loading && items.length > 0 && viewMode === 'map' && (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <Map items={items} height={500} />
        </div>
      )}

      {/* Модалка фильтров */}
      <FiltersModal
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onChange={setFilters}
        city={city}
        onCityChange={setCity}
        onReset={handleResetFilters}
      />
    </div>
  );
}