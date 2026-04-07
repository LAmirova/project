// src/pages/favorites/Favorites.tsx
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import ImageCarousel from '../../components/ImageCarousel';
import { clearFavorites, getFavorites, toggleFavoriteSync } from '../../lib/favorites';
import type { Item } from '../../lib/types';
import { api } from '../../lib/api';
import ItemRatingInline from '../../components/ItemRatingInline';

function FavoriteSkeletonCard() {
  return (
    <div className="rounded-2xl overflow-hidden bg-white border border-gray-100 shadow-sm">
      <div className="aspect-[4/3] bg-gradient-to-br from-gray-100 to-gray-200 animate-pulse" />
      <div className="p-4 space-y-3">
        <div className="h-5 bg-gray-200 animate-pulse rounded-lg w-3/4" />
        <div className="h-4 bg-gray-200 animate-pulse rounded-lg w-1/3" />
        <div className="flex justify-between items-center">
          <div className="h-4 bg-gray-200 animate-pulse rounded-lg w-1/4" />
          <div className="h-3 bg-gray-200 animate-pulse rounded-lg w-1/5" />
        </div>
      </div>
    </div>
  );
}

export default function Favorites() {
  const favoriteIds = useMemo(() => getFavorites(), []);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<number | null>(null);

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
  }, [normalizedFavorites.join(',')]);

  const onToggle = async (id: number) => {
    setRemovingId(id);
    await new Promise(resolve => setTimeout(resolve, 300));
    toggleFavoriteSync(id);
    setItems((prev) => prev.filter((x) => x.id !== id));
    setRemovingId(null);
  };

  const handleClearAll = () => {
    if (window.confirm('Вы уверены, что хотите очистить весь список избранного?')) {
      clearFavorites();
      setItems([]);
    }
  };

  // ИСПРАВЛЕНО: правильное отображение счётчика
  const savedCount = items.length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-50 py-8">
      <div className="container-base">
        
        {/* Шапка с анимацией */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 pb-4 border-b border-gray-100"
        >
          <div>
            <h1 className="text-3xl md:text-4xl font-black bg-gradient-to-r from-gray-900 to-gray-600 bg-clip-text text-transparent">
              Избранное
            </h1>
            <p className="text-gray-500 mt-1 text-sm">
              {savedCount === 0 
                ? 'Сохраняйте товары, чтобы не потерять' 
                : `${savedCount} ${savedCount === 1 ? 'сохранённый товар' : savedCount < 5 ? 'сохранённых товара' : 'сохранённых товаров'}`}
            </p>
          </div>
          
          {savedCount > 0 && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleClearAll}
              className="px-5 py-2.5 rounded-xl border border-red-200 bg-white text-red-500 text-sm font-medium hover:bg-red-50 hover:border-red-300 transition-all duration-200 flex items-center gap-2 shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              Очистить всё
            </motion.button>
          )}
        </motion.div>

        {/* Ошибка */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl bg-red-50 border border-red-200 p-4 mb-6 flex items-center justify-between"
            >
              <div className="flex items-center gap-3 text-red-700 text-sm">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {error}
              </div>
              <button onClick={reload} className="px-4 py-2 rounded-xl bg-red-100 text-red-700 text-sm font-medium hover:bg-red-200 transition">
                Повторить
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Загрузка */}
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <FavoriteSkeletonCard key={i} />
            ))}
          </div>
        )}

        {/* Пустое состояние — красиво */}
        {!loading && !error && items.length === 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center justify-center py-20 text-center"
          >
            <div className="w-32 h-32 mb-6 rounded-full bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center">
              <svg className="w-16 h-16 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
            </div>
            <h3 className="text-xl font-semibold text-gray-700 mb-2">Здесь пока пусто</h3>
            <p className="text-gray-400 mb-6 max-w-sm">
              Добавляйте товары в избранное, нажимая на сердечко, и они появятся здесь
            </p>
            <Link to="/items" className="px-6 py-3 rounded-xl bg-[#6959FD] text-white font-medium hover:bg-[#4B3DB0] transition-all shadow-md hover:shadow-lg">
              Перейти в каталог
            </Link>
          </motion.div>
        )}

        {/* Сетка товаров — крутые карточки 2026 */}
        {!loading && items.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            <AnimatePresence mode="popLayout">
              {items.map((it) => {
                const photos = ((it as any).photos ?? []) as Array<any>;
                const cover = photos?.[0]?.path ?? (it as any).cover_path ?? null;
                const price = it.price_day ?? it.price_hour ?? it.price_month ?? null;
                const period = it.price_day ? 'сутки' : it.price_hour ? 'час' : it.price_month ? 'месяц' : '';

                return (
                  <motion.div
                    key={it.id}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
                    transition={{ duration: 0.3 }}
                    className="group relative"
                  >
                    <div className="relative rounded-2xl overflow-hidden bg-white border border-gray-100 shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
                      
                      {/* Картинка */}
                      <div className="relative aspect-[4/3] overflow-hidden bg-gray-100">
                        <ImageCarousel 
                          photos={cover ? [{ path: cover }] : []} 
                          className="w-full h-full"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      </div>

                      {/* Кнопка удаления — справа сверху */}
                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => onToggle(it.id)}
                        disabled={removingId === it.id}
                        className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm shadow-md flex items-center justify-center text-red-500 hover:bg-red-500 hover:text-white transition-all duration-200 z-20"
                      >
                        {removingId === it.id ? (
                          <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        )}
                      </motion.button>

                      {/* ИСПРАВЛЕНО: Бейдж "В избранном" — сверху СЛЕВА, не перекрывает кнопку */}
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm text-white text-[10px] font-medium flex items-center gap-1.5 z-10">
                        <svg className="w-3 h-3 fill-red-500" viewBox="0 0 24 24">
                          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                        </svg>
                        <span>В избранном</span>
                      </div>

                      {/* Контент карточки */}
                      <div className="p-4 space-y-2">
                        <Link to={`/items/${it.id}`} className="font-semibold text-gray-900 line-clamp-2 hover:text-[#6959FD] transition-colors">
                          {(it as any).title ?? (it as any).name ?? `Товар #${it.id}`}
                        </Link>

                        <div className="flex items-center justify-between">
                          <div>
                            {price != null ? (
                              <span className="text-xl font-bold text-gray-900">
                                {price.toLocaleString()} ₽
                                {period && <span className="text-sm font-normal text-gray-500">/{period}</span>}
                              </span>
                            ) : (
                              <span className="text-sm text-gray-500">Цена по запросу</span>
                            )}
                          </div>
                          <ItemRatingInline itemId={it.id} />
                        </div>

                        {/* Кнопка "Смотреть детали" */}
                        <Link
                          to={`/items/${it.id}`}
                          className="mt-3 block w-full text-center py-2 rounded-xl bg-gray-50 text-gray-600 text-sm font-medium hover:bg-[#6959FD] hover:text-white transition-all duration-200"
                        >
                          Смотреть детали
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}