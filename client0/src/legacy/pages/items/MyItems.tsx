// src/pages/items/MyItems.tsx
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fileUrl } from '../../lib/api';
import type { Item, ItemStatusFE } from '../../lib/types';
import { useAuth } from '../../lib/auth';

type Status = 'draft' | 'published' | 'moderation' | 'archived' | '';

// Подписи и цвета бэйджей статуса
const statusLabel: Record<Exclude<Status, ''>, string> = {
  draft: 'Черновик',
  published: 'Опубликовано',
  moderation: 'На модерации',
  archived: 'Архив',
};
const statusClass: Record<Exclude<Status, ''>, string> = {
  draft: 'bg-gray-100 text-gray-700',
  published: 'bg-green-100 text-green-700',
  moderation: 'bg-amber-100 text-amber-700',
  archived: 'bg-slate-200 text-slate-700',
};

function statusToFE(s?: ItemStatusFE): Exclude<Status, ''> | null {
  if (!s) return null;
  const v = s as string;
  if (v in statusLabel) return v as Exclude<Status, ''>;
  // на всякий: если бэк вернёт иное значение, не падаем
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
      className="aspect-[4/3] w-full object-cover"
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
      // покажем текст бекенда, если есть
      const msg = e?.response?.data?.detail || e?.message || 'Не удалось удалить объявление';
      alert(msg);
    } finally {
      setDeletingId((x) => (x === id ? null : x));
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

  // Локальная фильтрация и поиск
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

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="text-2xl font-semibold">Мои объявления</div>
          <div className="text-gray-500">Управляйте своими позициями</div>
        </div>
        <Link to="/new" className="btn">
          + Новое объявление
        </Link>
      </div>

      {/* Фильтры */}
      <div className="grid gap-3 md:grid-cols-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Поиск по заголовку, адресу…"
          className="border rounded-xl p-3 w-full"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as Status)}
          className="border rounded-xl p-3 w-full"
        >
          <option value="">Все статусы</option>
          <option value="published">Опубликовано</option>
          <option value="moderation">На модерации</option>
          <option value="draft">Черновик</option>
          <option value="archived">Архив</option>
        </select>
        <div className="hidden md:block" />
      </div>

      {/* Пустое состояние */}
      {!loading && items.length === 0 && (
        <div className="border rounded-2xl p-8 text-center text-gray-600">
          <div className="text-lg font-medium mb-2">Здесь пока пусто</div>
          <div className="mb-4">Создайте первое объявление или измените фильтры.</div>
          <Link to="/new" className="btn">
            Создать объявление
          </Link>
        </div>
      )}

      {/* Список */}
      <div className="grid gap-4 mt-4 md:grid-cols-2 lg:grid-cols-3">
        {items.map((i) => {
          const s = statusToFE(i.status);
          return (
            <div
              key={i.id}
              className="border rounded-2xl overflow-hidden hover:shadow-sm transition"
            >
              <MainPhoto item={i} />
              <div className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-lg font-semibold line-clamp-2">{i.title}</div>
                  {s && (
                    <div
                      className={
                        'text-xs px-2 py-1 rounded-full whitespace-nowrap ' + statusClass[s]
                      }
                      title={statusLabel[s]}
                    >
                      {statusLabel[s]}
                    </div>
                  )}
                </div>

                {i.address && <div className="text-gray-500 text-sm line-clamp-2">{i.address}</div>}

                {(i.price_day != null || i.price_hour != null || i.price_month != null) && (
                  <div className="grid grid-cols-3 gap-2">
                    {i.price_hour != null && (
                      <div className="bg-gray-50 rounded-xl p-2 text-center">
                        <div className="text-xs text-gray-500">₽/час</div>
                        <div className="font-medium">{i.price_hour}</div>
                      </div>
                    )}
                    {i.price_day != null && (
                      <div className="bg-gray-50 rounded-xl p-2 text-center">
                        <div className="text-xs text-gray-500">₽/день</div>
                        <div className="font-medium">{i.price_day}</div>
                      </div>
                    )}
                    {i.price_month != null && (
                      <div className="bg-gray-50 rounded-xl p-2 text-center">
                        <div className="text-xs text-gray-500">₽/мес</div>
                        <div className="font-medium">{i.price_month}</div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-2">
                  <Link to={`/items/${i.id}`} className="btn bg-white text-gray-900 border w-full">
                    Открыть
                  </Link>
                  <Link to={`/my/items/${i.id}/edit`} className="btn w-full">
                    Редактировать
                  </Link>
                  <button
                    className="btn bg-red-50 text-red-700 border-red-200 hover:bg-red-100 w-full disabled:opacity-60"
                    onClick={() => handleDelete(i.id)}
                    disabled={deletingId === i.id}
                  >
                    {deletingId === i.id ? 'Удаляю…' : 'Удалить'}
                  </button>
                </div>

                <div className="text-xs text-gray-500">
                  Обновлено:{' '}
                  {(i.updated_at || i.created_at || '').toString().slice(0, 16).replace('T', ' ')}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
