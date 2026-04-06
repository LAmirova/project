import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { fileUrl } from '../../lib/api';

type Review = {
  id: number;
  deal_id: number;
  stars: number;
  comment?: string | null;
  created_at: string;
  author: {
    id: number;
    display_name: string;
    avatar_path?: string | null;
  };
};

function fmtDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export default function Reviews() {
  const [items, setItems] = useState<Review[]>([]);

  useEffect(() => {
    const f = async () => {
      try {
        // Бэкенд: GET /api/me/reviews
        const { data } = await api.get('/me/reviews');
        setItems(Array.isArray(data) ? data : ((data as any)?.items ?? []));
      } catch {
        setItems([]);
      }
    };
    f().catch(console.error);
  }, []);

  return (
    <div className="space-y-3">
      <h2 className="text-xl font-semibold">Отзывы обо мне</h2>

      {items.length === 0 && <div className="text-gray-600">Пока нет отзывов</div>}

      {items.map((r) => (
        <div key={r.id} className="card p-4">
          <div className="flex items-center gap-3">
            {r.author?.avatar_path ? (
              <img
                src={fileUrl(r.author.avatar_path)}
                alt=""
                className="h-9 w-9 rounded-full object-cover"
              />
            ) : (
              <div className="h-9 w-9 rounded-full bg-gray-200" />
            )}

            <div className="min-w-0">
              <div className="font-medium truncate">
                {r.author?.display_name || 'Пользователь'} · {r.stars}★
              </div>
              <div className="text-xs text-gray-500">{fmtDate(r.created_at)}</div>
            </div>
          </div>

          {r.comment ? (
            <div className="mt-2 text-sm text-gray-700 whitespace-pre-wrap">{r.comment}</div>
          ) : (
            <div className="mt-2 text-sm text-gray-500">Без комментария</div>
          )}
        </div>
      ))}
    </div>
  );
}
