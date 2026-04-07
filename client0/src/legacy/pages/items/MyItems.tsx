// src/pages/items/MyItems.tsx
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { api, fileUrl } from '../../lib/api';
import type { Item, ItemStatusFE } from '../../lib/types';
import { useAuth } from '../../lib/auth';

type Status = 'draft' | 'published' | 'moderation' | 'archived' | '';

const statusLabel: Record<Exclude<Status, ''>, string> = {
  draft: 'Черновик',
  published: 'Опубликовано',
  moderation: 'На модерации',
  archived: 'Архив',
};

const statusClass: Record<Exclude<Status, ''>, string> = {
  draft: 'bg-gray-100 text-gray-600',
  published: 'bg-emerald-50 text-emerald-700',
  moderation: 'bg-amber-50 text-amber-700',
  archived: 'bg-gray-100 text-gray-500',
};

function statusToFE(s?: ItemStatusFE): Exclude<Status, ''> | null {
  if (!s) return null;
  const v = s as string;
  if (v in statusLabel) return v as Exclude<Status, ''>;
  return null;
}

function MainPhoto({ item }: { item: Item }) {
  const path =
    item.photos?.find((p) => p.is_main)?.path ||
    item.photos?.find((p) => p.type === 'CARD')?.path ||
    item.photos?.[0]?.path ||
    '';

  if (!path) return <div className="aspect-[4/3] bg-gray-100" />;

  return (
    <img
      src={fileUrl(path)}
      alt={item.title}
      className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105"
      loading="lazy"
    />
  );
}

export default function MyItems() {
  const { user } = useAuth();
  const [all, setAll] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<Status>('');
  const [deletingId, setDeletingId] = useState<number | null>(null);

  async function handleDelete(id: number) {
    if (!confirm('Удалить объявление? Действие необратимо.')) return;
    try {
      setDeletingId(id);
      await api.delete(`/items/${id}`);
      setAll((prev) => prev.filter((it) => it.id !== id));
    } catch (e: any) {
      const msg = e?.response?.data?.detail || e?.message || 'Не удалось удалить объявление';
      alert(msg);
    } finally {
      setDeletingId(null);
    }
  }

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const { data } = await api.get('/items', {
          params: { limit: 200, offset: 0, sort: 'recent' },
        });
        const itemsArr: Item[] = Array.isArray(data) ? data : (data?.items ?? []);
        const mine = user ? itemsArr.filter((i: any) => i.owner_id === user.id) : itemsArr;
        if (mounted) setAll(mine);
      } catch {
        if (mounted) setAll([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const items = useMemo(() => {
    let arr = [...all];
    if (status) arr = arr.filter((i) => (i.status || '') === status);
    if (q.trim()) {
      const pat = q.trim().toLowerCase();
      arr = arr.filter(
        (i) =>
          i.title?.toLowerCase().includes(pat) ||
          i.address?.toLowerCase().includes(pat) ||
          (i.description || '').toLowerCase().includes(pat),
      );
    }
    return arr;
  }, [all, status, q]);

  const stats = {
    total: all.length,
    published: all.filter(i => i.status === 'published').length,
    moderation: all.filter(i => i.status === 'moderation').length,
    draft: all.filter(i => i.status === 'draft').length,
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Мои объявления</h1>
          <p className="text-sm text-gray-400 mt-1">Всего {stats.total} объявлений</p>
        </div>
        <Link
          to="/new"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#6959FD] text-white font-medium hover:bg-[#4B3DB0] transition shadow-sm"
        >
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Новое объявление
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <div className="bg-white rounded-xl border border-gray-100 p-3 shadow-sm">
          <div className="text-2xl font-semibold text-gray-900">{stats.total}</div>
          <div className="text-xs text-gray-400">Всего</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 p-3 shadow-sm">
          <div className="text-2xl font-semibold text-emerald-600">{stats.published}</div>
          <div className="text-xs text-gray-400">Опубликовано</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 p-3 shadow-sm">
          <div className="text-2xl font-semibold text-amber-600">{stats.moderation}</div>
          <div className="text-xs text-gray-400">На модерации</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 p-3 shadow-sm">
          <div className="text-2xl font-semibold text-gray-500">{stats.draft}</div>
          <div className="text-xs text-gray-400">Черновики</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="flex-1">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Поиск по названию или адресу"
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20 outline-none transition"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as Status)}
          className="px-4 py-2.5 rounded-xl border border-gray-200 focus:border-[#6959FD] outline-none transition bg-white"
        >
          <option value="">Все статусы</option>
          <option value="published">Опубликовано</option>
          <option value="moderation">На модерации</option>
          <option value="draft">Черновик</option>
          <option value="archived">Архив</option>
        </select>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-[#6959FD] border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {/* Empty state */}
      {!loading && items.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-16"
        >
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-50 flex items-center justify-center">
            <svg className="w-8 h-8 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
            </svg>
          </div>
          <p className="text-gray-500 mb-2">Нет объявлений</p>
          <p className="text-sm text-gray-400 mb-4">Создайте первое объявление или измените фильтры</p>
          <Link to="/new" className="inline-block px-5 py-2.5 rounded-xl bg-[#6959FD] text-white font-medium hover:bg-[#4B3DB0] transition">
            Создать объявление
          </Link>
        </motion.div>
      )}

      {/* Items grid */}
      {!loading && items.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {items.map((i, idx) => {
              const s = statusToFE(i.status);
              return (
                <motion.div
                  key={i.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: idx * 0.05 }}
                  className="group bg-white rounded-2xl border border-gray-100 overflow-hidden hover:shadow-md transition-all duration-200"
                >
                  {/* Photo */}
                  <div className="relative overflow-hidden">
                    <MainPhoto item={i} />
                    {s && (
                      <div className={`absolute top-3 right-3 text-xs px-2.5 py-1 rounded-full font-medium ${statusClass[s]}`}>
                        {statusLabel[s]}
                      </div>
                    )}
                  </div>

                  {/* Content */}
                  <div className="p-4">
                    <h3 className="font-medium text-gray-900 line-clamp-1 mb-1">
                      {i.title}
                    </h3>
                    
                    {i.address && (
                      <p className="text-sm text-gray-400 line-clamp-1 mb-3">
                        {i.address}
                      </p>
                    )}

                    {/* Prices */}
                    {(i.price_day != null || i.price_hour != null || i.price_month != null) && (
                      <div className="flex flex-wrap gap-2 mb-4">
                        {i.price_hour != null && (
                          <div className="bg-gray-50 rounded-lg px-2 py-1">
                            <span className="text-xs text-gray-400">час</span>
                            <span className="text-sm font-medium ml-1">{i.price_hour.toLocaleString()} ₽</span>
                          </div>
                        )}
                        {i.price_day != null && (
                          <div className="bg-gray-50 rounded-lg px-2 py-1">
                            <span className="text-xs text-gray-400">день</span>
                            <span className="text-sm font-medium ml-1">{i.price_day.toLocaleString()} ₽</span>
                          </div>
                        )}
                        {i.price_month != null && (
                          <div className="bg-gray-50 rounded-lg px-2 py-1">
                            <span className="text-xs text-gray-400">мес</span>
                            <span className="text-sm font-medium ml-1">{i.price_month.toLocaleString()} ₽</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-2">
                      <Link
                        to={`/items/${i.id}`}
                        className="flex-1 text-center px-3 py-2 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:border-gray-300 hover:bg-gray-50 transition"
                      >
                        Открыть
                      </Link>
                      <Link
                        to={`/my/items/${i.id}/edit`}
                        className="flex-1 text-center px-3 py-2 rounded-xl bg-[#6959FD] text-white text-sm font-medium hover:bg-[#4B3DB0] transition"
                      >
                        Редактировать
                      </Link>
                      <button
                        onClick={() => handleDelete(i.id)}
                        disabled={deletingId === i.id}
                        className="px-3 py-2 rounded-xl border border-gray-200 text-gray-400 text-sm font-medium hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition disabled:opacity-50"
                      >
                        {deletingId === i.id ? (
                          <svg className="w-4 h-4 animate-spin mx-auto" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        )}
                      </button>
                    </div>

                    {/* Date */}
                    <p className="text-xs text-gray-300 mt-3">
                      Обновлено: {new Date(i.updated_at || i.created_at || '').toLocaleDateString('ru-RU')}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}