// src/pages/favorites/Favorites.tsx
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import ImageCarousel from '../../components/ImageCarousel';
import { clearFavorites, getFavorites, toggleFavoriteSync } from '../../lib/favorites';
import type { Item } from '../../lib/types';
import { api } from '../../lib/api';

import ItemRatingInline from '../../components/ItemRatingInline';

function FavoriteSkeletonCard() {
  return (
    <div className="card overflow-hidden">
      <div className="aspect-[4/3] bg-slate-200 animate-pulse" />
      <div className="p-4 space-y-2">
        <div className="h-4 w-2/3 bg-slate-200 animate-pulse rounded" />
        <div className="h-4 w-1/3 bg-slate-200 animate-pulse rounded" />
        <div className="h-4 w-1/2 bg-slate-200 animate-pulse rounded" />
      </div>
    </div>
  );
}

export default function Favorites() {
  const favoriteIds = useMemo(() => getFavorites(), []);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedFavorites = useMemo(
    () => Array.from(new Set(favoriteIds)).filter((x) => Number.isFinite(x)),
    [favoriteIds],
  );

  const reload = async () => {
    if (normalizedFavorites.length === 0) {
      setItems([]);
      setError(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const { data } = await api.get('/items', {
        params: { ids: normalizedFavorites.join(',') },
      });

      const arr: Item[] = Array.isArray(data) ? data : ((data as any)?.items ?? []);
      setItems(arr);
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить избранное');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedFavorites.join(',')]);

  const onToggle = (id: number) => {
    toggleFavoriteSync(id);
    // optimistic UI: remove immediately
    setItems((prev) => prev.filter((x) => x.id !== id));
  };

  return (
    <div className="min-h-app p-safe space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-2xl font-semibold">Избранное</div>
          <div className="text-sm text-gray-600">Сохранённые товары для быстрого доступа</div>
        </div>
        {normalizedFavorites.length > 0 && (
          <button
            className="btn-secondary"
            onClick={() => {
              clearFavorites();
              setItems([]);
            }}
          >
            Очистить
          </button>
        )}
      </div>

      {error && (
        <div className="card p-4 flex items-center justify-between gap-3">
          <div className="text-sm text-red-700">{error}</div>
          <button className="btn" onClick={reload}>
            Повторить
          </button>
        </div>
      )}

      {loading && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <FavoriteSkeletonCard key={i} />
          ))}
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="card p-6 text-center">
          <div className="font-medium">Пока пусто</div>
          <div className="text-sm text-gray-600 mt-1">
            Добавляйте товары в избранное, чтобы вернуться к ним позже.
          </div>
          <div className="mt-4">
            <Link className="btn" to="/items">
              Перейти в каталог
            </Link>
          </div>
        </div>
      )}

      {!loading && items.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => {
            const photos = ((it as any).photos ?? []) as Array<any>;
            const cover = photos?.[0]?.path ?? (it as any).cover_path ?? null;

            const price =
              it.price_day != null
                ? it.price_day
                : it.price_hour != null
                  ? it.price_hour
                  : it.price_month != null
                    ? it.price_month
                    : null;

            const period =
              it.price_day != null
                ? 'сутки'
                : it.price_hour != null
                  ? 'час'
                  : it.price_month != null
                    ? 'месяц'
                    : '';

            return (
              <div key={it.id} className="card overflow-hidden">
                <div className="relative">
                  <ImageCarousel photos={cover ? [{ path: cover }] : []} className="aspect-[4/3]" />
                  <button
                    className="absolute top-3 right-3 btn-ghost bg-white"
                    onClick={() => onToggle(it.id)}
                    aria-label="Удалить из избранного"
                  >
                    Удалить
                  </button>
                </div>

                <div className="p-4 space-y-2">
                  <Link to={`/items/${it.id}`} className="font-medium line-clamp-2">
                    {(it as any).title ?? (it as any).name ?? `Товар #${it.id}`}
                  </Link>

                  <div className="flex items-center justify-between text-sm">
                    <div className="font-semibold">
                      {price != null ? `${price} ₽` : 'Цена по запросу'}{' '}
                      {period ? <span className="text-gray-600">/ {period}</span> : null}
                    </div>
                    <ItemRatingInline itemId={it.id} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
