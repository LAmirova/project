import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import StarRating from './StarRating';

type SafeAuthor = {
  id: number;
  display_name: string;
  avatar_path?: string | null;
};

type DealUserRating = {
  id: number;
  deal_id: number;
  stars: number;
  comment?: string | null;
  created_at: string;
  author?: SafeAuthor;
};

type DealItemRating = {
  id: number;
  deal_id: number;
  item_id: number;
  stars: number;
  comment?: string | null;
  created_at: string;
  author?: SafeAuthor;
};

type DealRatingsStatus = {
  can_rate_user: boolean;
  can_rate_item: boolean;
  user_rating: DealUserRating | null;
  item_rating: DealItemRating | null;
};

type Props = {
  dealId: number;
  dealStatus?: string | null;
};

type RatingTarget = 'user' | 'item';

function isCompleted(status?: string | null): boolean {
  if (!status) return false;
  return String(status).toLowerCase() === 'completed';
}

function Modal({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[9999] bg-black/40 flex items-center justify-center p-4">
      <div className="w-full max-w-[520px] rounded-2xl bg-white shadow-sm border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center">
          <div className="font-semibold">{title}</div>
          <button
            type="button"
            className="ml-auto text-gray-500 hover:text-gray-900"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

export default function DealRatingsBlock({ dealId, dealStatus }: Props) {
  const [state, setState] = useState<DealRatingsStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState<RatingTarget | null>(null);
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function refresh() {
    try {
      setError(null);
      setLoading(true);
      const { data } = await api.get<DealRatingsStatus>(`/deals/${dealId}/ratings`);
      setState(data);
    } catch (e: any) {
      setError(e?.response?.data?.detail || 'Не удалось загрузить статус оценок');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isCompleted(dealStatus)) return;
    refresh().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealId, dealStatus]);

  if (!isCompleted(dealStatus)) return null;

  async function submit(target: RatingTarget) {
    if (stars < 1 || stars > 5) return;

    const payload = {
      stars,
      comment: comment.trim() ? comment.trim() : undefined,
    };

    try {
      setSubmitting(true);
      if (target === 'user') {
        await api.post(`/deals/${dealId}/ratings/user`, payload);
      } else {
        await api.post(`/deals/${dealId}/ratings/item`, payload);
      }
      setModalOpen(null);
      setComment('');
      setStars(5);
      await refresh();
    } catch (e: any) {
      const msg = e?.response?.data?.detail || 'Не удалось отправить оценку';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  const canRateUser = !!state?.can_rate_user;
  const canRateItem = !!state?.can_rate_item;

  return (
    <div className="card p-4 space-y-3">
      <div className="text-xs font-semibold uppercase text-gray-500">Оценки</div>

      {loading && !state && <div className="text-sm text-gray-600">Загрузка...</div>}
      {error && <div className="text-sm text-red-600">{error}</div>}

      {/* User rating */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="font-medium">Оценка пользователя</div>
          {state?.user_rating ? (
            <div className="mt-1 space-y-1">
              <StarRating value={state.user_rating.stars} readOnly />
              {state.user_rating.comment && (
                <div className="text-sm text-gray-700 whitespace-pre-wrap break-words">
                  {state.user_rating.comment}
                </div>
              )}
            </div>
          ) : (
            <div className="text-sm text-gray-600 mt-1">Отзыв ещё не оставлен</div>
          )}
        </div>

        {canRateUser && (
          <button
            type="button"
            className="btn bg-emerald-600 text-white hover:bg-emerald-700"
            onClick={() => {
              setStars(5);
              setComment('');
              setModalOpen('user');
            }}
          >
            Оценить
          </button>
        )}
      </div>

      <div className="border-t border-dashed border-gray-200" />

      {/* Item rating */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="font-medium">Оценка объявления</div>
          {state?.item_rating ? (
            <div className="mt-1 space-y-1">
              <StarRating value={state.item_rating.stars} readOnly />
              {state.item_rating.comment && (
                <div className="text-sm text-gray-700 whitespace-pre-wrap break-words">
                  {state.item_rating.comment}
                </div>
              )}
            </div>
          ) : (
            <div className="text-sm text-gray-600 mt-1">Отзыв ещё не оставлен</div>
          )}
        </div>

        {canRateItem && (
          <button
            type="button"
            className="btn bg-emerald-600 text-white hover:bg-emerald-700"
            onClick={() => {
              setStars(5);
              setComment('');
              setModalOpen('item');
            }}
          >
            Оценить
          </button>
        )}
      </div>

      <Modal
        open={modalOpen === 'user'}
        title="Оценить пользователя"
        onClose={() => setModalOpen(null)}
      >
        <div className="space-y-3">
          <StarRating value={stars} onChange={setStars} />
          <textarea
            className="input w-full min-h-[96px]"
            placeholder="Комментарий (необязательно)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn bg-gray-100 hover:bg-gray-200"
              onClick={() => setModalOpen(null)}
              disabled={submitting}
            >
              Отмена
            </button>
            <button
              type="button"
              className="btn bg-emerald-600 text-white hover:bg-emerald-700"
              onClick={() => submit('user')}
              disabled={submitting}
            >
              {submitting ? 'Отправка...' : 'Отправить'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={modalOpen === 'item'}
        title="Оценить объявление"
        onClose={() => setModalOpen(null)}
      >
        <div className="space-y-3">
          <StarRating value={stars} onChange={setStars} />
          <textarea
            className="input w-full min-h-[96px]"
            placeholder="Комментарий (необязательно)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn bg-gray-100 hover:bg-gray-200"
              onClick={() => setModalOpen(null)}
              disabled={submitting}
            >
              Отмена
            </button>
            <button
              type="button"
              className="btn bg-emerald-600 text-white hover:bg-emerald-700"
              onClick={() => submit('item')}
              disabled={submitting}
            >
              {submitting ? 'Отправка...' : 'Отправить'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
