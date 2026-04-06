// ---------------------- client/src/pages/users/UserPublicProfile.tsx ----------------------
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, fileUrl } from '../../lib/api';

type PublicUserItemCard = {
  id: number;
  title: string;
  cover_path: string | null;
  price_hour: number | null;
  price_day: number | null;
  price_month: number | null;
};

type PublicUserProfileResponse = {
  id: number;
  display_name: string;
  avatar_path: string | null;
  created_at: string; // ISO

  rating: {
    avg: number | null;
    count: number;
  };

  deals: {
    completed_as_owner: number;
    completed_as_renter: number;
  };

  items_active: PublicUserItemCard[];
};

function formatRuDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });
}

function timeSince(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = Math.max(0, now.getTime() - d.getTime());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (days < 1) return 'сегодня';
  if (days === 1) return '1 день';
  if (days < 5) return `${days} дня`;
  if (days < 30) return `${days} дней`;

  const months = Math.floor(days / 30);
  if (months === 1) return '1 месяц';
  if (months < 5) return `${months} месяца`;
  if (months < 12) return `${months} месяцев`;

  const years = Math.floor(months / 12);
  if (years === 1) return '1 год';
  if (years < 5) return `${years} года`;
  return `${years} лет`;
}

function initials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] || '?';
  const b = parts[1]?.[0] || '';
  return (a + b).toUpperCase();
}

function formatMoney(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—';
  if (!Number.isFinite(v)) return '—';
  return new Intl.NumberFormat('ru-RU').format(v);
}

export default function UserPublicProfile() {
  const { id } = useParams();
  const userId = useMemo(() => Number(id || 0) || 0, [id]);

  const [data, setData] = useState<PublicUserProfileResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function load() {
      if (!userId) {
        setError('Некорректный пользователь');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        // На бэке у тебя может быть /api/users/{id}/public (алиас) или /api/{id}/public.
        // Здесь используем фронтовый вариант: /users/{id}/public (как ты и хотел).
        const res = await api.get<PublicUserProfileResponse>(`/users/${userId}/public`);
        if (!mounted) return;
        setData(res.data);
      } catch (e: any) {
        if (!mounted) return;
        setError(e?.response?.data?.detail || e?.message || 'Не удалось загрузить профиль');
        setData(null);
      } finally {
        if (!mounted) return;
        setLoading(false);
      }
    }

    load();
    return () => {
      mounted = false;
    };
  }, [userId]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-4">
        <div className="bg-white rounded-2xl shadow-sm p-6">
          <div className="h-6 w-48 bg-gray-100 rounded mb-4" />
          <div className="h-24 bg-gray-100 rounded" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-5xl mx-auto p-4">
        <div className="bg-white rounded-2xl shadow-sm p-6">
          <div className="text-lg font-semibold mb-2">Профиль недоступен</div>
          <div className="text-gray-600 mb-4">{error || 'Данные не найдены'}</div>
          <Link to="/messages" className="text-blue-600 hover:underline">
            ← Вернуться в сообщения
          </Link>
        </div>
      </div>
    );
  }

  const avatar = data.avatar_path ? fileUrl(data.avatar_path) : '';
  const regDate = formatRuDate(data.created_at);
  const regSince = timeSince(data.created_at);

  const ratingAvg = data.rating?.avg ?? 0;
  const ratingCount = data.rating?.count ?? 0;

  const completedAsOwner = data.deals?.completed_as_owner ?? 0;
  const completedAsRenter = data.deals?.completed_as_renter ?? 0;

  const itemsActive = data.items_active ?? [];
  const itemsCount = itemsActive.length;

  return (
    <div className="max-w-5xl mx-auto p-4 space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl shadow-sm p-6 flex items-start gap-4">
        <div className="w-16 h-16 rounded-full bg-gray-200 overflow-hidden shrink-0 grid place-items-center">
          {avatar ? (
            <img
              src={avatar}
              alt={data.display_name}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <span className="text-lg font-semibold text-gray-700">
              {initials(data.display_name)}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xl font-semibold truncate">{data.display_name}</div>
              <div className="text-sm text-gray-600">
                На платформе: <span className="font-medium">{regSince}</span>
                {regDate ? <span className="text-gray-400"> · {regDate}</span> : null}
              </div>
            </div>

            <Link to={`/messages?start_with_user=${userId}`} className="btn shrink-0">
              Написать
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border p-3">
              <div className="text-xs text-gray-500">Рейтинг</div>
              <div className="text-lg font-semibold">
                {Number.isFinite(ratingAvg) ? ratingAvg.toFixed(1) : '0.0'}
                <span className="text-sm text-gray-500 font-normal"> ({ratingCount})</span>
              </div>
            </div>

            <div className="rounded-xl border p-3">
              <div className="text-xs text-gray-500">Завершено (владелец)</div>
              <div className="text-lg font-semibold">{completedAsOwner}</div>
            </div>

            <div className="rounded-xl border p-3">
              <div className="text-xs text-gray-500">Завершено (арендатор)</div>
              <div className="text-lg font-semibold">{completedAsRenter}</div>
            </div>

            <div className="rounded-xl border p-3">
              <div className="text-xs text-gray-500">Активных объявлений</div>
              <div className="text-lg font-semibold">{itemsCount}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Items */}
      <div className="bg-white rounded-2xl shadow-sm p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="text-lg font-semibold">Что сдаёт</div>
          <div className="text-sm text-gray-500">Активных: {itemsCount}</div>
        </div>

        {itemsActive.length === 0 ? (
          <div className="text-gray-600">Пока нет активных опубликованных объявлений.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {itemsActive.map((it) => {
              const cover = it.cover_path ? fileUrl(it.cover_path) : '';
              return (
                <Link
                  key={it.id}
                  to={`/items/${it.id}`}
                  className="rounded-2xl border hover:shadow-sm transition overflow-hidden focus-visible"
                >
                  <div className="aspect-[16/10] bg-gray-100 overflow-hidden">
                    {cover ? (
                      <img
                        src={cover}
                        alt={it.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full grid place-items-center text-gray-400 text-sm">
                        Нет фото
                      </div>
                    )}
                  </div>

                  <div className="p-3 space-y-2">
                    <div className="font-medium line-clamp-2">{it.title}</div>

                    <div className="text-xs text-gray-600 grid grid-cols-3 gap-2">
                      <div className="rounded-lg bg-gray-50 p-2">
                        <div className="text-[11px] text-gray-500">Час</div>
                        <div className="font-semibold">{formatMoney(it.price_hour)} ₽</div>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-2">
                        <div className="text-[11px] text-gray-500">День</div>
                        <div className="font-semibold">{formatMoney(it.price_day)} ₽</div>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-2">
                        <div className="text-[11px] text-gray-500">Месяц</div>
                        <div className="font-semibold">{formatMoney(it.price_month)} ₽</div>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Safety notice */}
      <div className="text-xs text-gray-500 px-1">
        Паспортные данные и контакты пользователя на этой странице не отображаются.
      </div>
    </div>
  );
}
