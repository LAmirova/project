// client/src/pages/deals/DealDetails.tsx
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { api, getDeal, getDealSettlement } from '../../lib/api';
import type { Deal, DealStatus, DealSettlementResponse } from '../../lib/types';
import { useAuth } from '../../lib/auth';
import DealSettlementView from '../../components/deals/DealSettlementView';
import { subscribeNotifications, type NotificationEvent } from '../../lib/socket';

const HUMAN_STATUS: Record<string, string> = {
  requested: 'Запрос отправлен',
  await_owner_decision: 'Ожидает решение владельца',
  kyc_required: 'Требуются данные',
  contract_drafted: 'Договор готов',
  waiting_signature: 'Ожидает подписи',
  pre_handover: 'Окно передачи',
  in_rent: 'Аренда активна',
  amendment_pending: 'Изменение договора (ожидание)',
  amendment_waiting_signature: 'Изменение: ожидание подписи',
  waiting_return: 'Ожидает возврата',
  return_check: 'Проверка возврата',
  completed: 'Завершено',
  cancelled_before_sign: 'Отменена (до подписания)',
  cancelled_after_sign: 'Отменена (после подписания)',
};

function humanStatus(status?: DealStatus | string | null) {
  if (!status) return '';
  const key = String(status);
  return HUMAN_STATUS[key] ?? key;
}

type ItemMeta = {
  id: number;
  title?: string | null;
  cover_url?: string | null;
};

export default function DealDetailsPage() {
  const { id: idParam } = useParams();
  const id = Number(idParam);
  const { user } = useAuth();

  const [deal, setDeal] = useState<Deal | null>(null);
  const [settlement, setSettlement] = useState<DealSettlementResponse | null>(null);
  const [itemMeta, setItemMeta] = useState<ItemMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id || Number.isNaN(id)) {
      setError('Неверный идентификатор сделки');
      setDeal(null);
      setSettlement(null);
      return;
    }

    let alive = true;

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [dealData, settlementData] = await Promise.all([getDeal(id), getDealSettlement(id)]);
        if (!alive) return;
        setDeal(dealData);
        setSettlement(settlementData);
      } catch (e: any) {
        if (!alive) return;
        console.error(e);
        setError(e?.message || 'Не удалось загрузить данные по сделке.');
        setDeal(null);
        setSettlement(null);
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [id]);

  const reloadSettlement = async () => {
    if (!id || Number.isNaN(id)) return;
    try {
      const s = await getDealSettlement(id);
      setSettlement(s);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (!id || Number.isNaN(id)) return;

    const unsubscribe = subscribeNotifications((evt: NotificationEvent) => {
      if (!evt || typeof evt.deal_id !== 'number') return;
      if (evt.deal_id !== id) return;

      if (evt.type === 'deal_updated' || evt.type === 'deal_settlement_updated') {
        (async () => {
          try {
            const [dealData, settlementData] = await Promise.all([
              getDeal(id),
              getDealSettlement(id),
            ]);
            setDeal(dealData);
            setSettlement(settlementData);
          } catch (e) {
            console.error('Failed to refresh deal on notification', e);
          }
        })();
      }
    });

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [id]);

  useEffect(() => {
    const d: any = deal;
    const hasMetaInside =
      !!d?.item?.title || !!d?.item_title || !!d?.item?.cover_url || !!d?.cover_url;

    if (!d?.item_id || hasMetaInside) {
      setItemMeta(null);
      return;
    }

    let alive = true;
    (async () => {
      try {
        const { data } = await api.get(`/items/${d.item_id}`);
        if (alive) setItemMeta(data as ItemMeta);
      } catch {
        if (alive) setItemMeta(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, [deal?.id, (deal as any)?.item_id]);

  if (loading && !deal && !settlement) {
    return (
      <div className="card p-4">
        <div className="font-semibold">Загружаем сделку…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card p-4 space-y-2">
        <div className="font-semibold text-red-600">Ошибка</div>
        <div className="text-sm text-gray-700">{error}</div>
        <Link to="/deals" className="text-sm text-blue-600 hover:text-blue-800 underline">
          ← Вернуться к списку сделок
        </Link>
      </div>
    );
  }

  if (!deal || !settlement) {
    return (
      <div className="card p-4">
        <div className="font-semibold">Сделка не найдена</div>
        <div className="text-sm text-gray-500">
          Попробуйте вернуться назад или обновить страницу.
        </div>
        <Link to="/deals" className="text-sm text-blue-600 hover:text-blue-800 underline">
          ← К списку сделок
        </Link>
      </div>
    );
  }

  const iAmOwner = user && deal.owner_id === user.id;
  const period =
    deal.start_at && deal.end_at
      ? `${new Date(deal.start_at).toLocaleString('ru-RU', {
          dateStyle: 'short',
          timeStyle: 'short',
        })} — ${new Date(deal.end_at).toLocaleString('ru-RU', {
          dateStyle: 'short',
          timeStyle: 'short',
        })}`
      : null;

  const itemTitle =
    (deal as any)?.item?.title || (deal as any)?.item_title || itemMeta?.title || null;
  const itemCover = (deal as any)?.item?.cover_url || itemMeta?.cover_url || null;
  const itemId = deal.item_id;

  const statusFromSettlement = (settlement.summary as any)?.status ?? null;
  const statusText = humanStatus(statusFromSettlement ?? deal.status);

  const kycRequired = statusFromSettlement === 'kyc_required' || deal.status === 'kyc_required';

  return (
    <div className="space-y-4">
      {/* Сводка сделки */}
      <div className="card p-4 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="font-semibold text-lg">Сделка #{deal.id}</div>
          {deal.chat_id && (
            <Link
              to={`/messages?id=${deal.chat_id}&dealId=${deal.id}`}
              className="text-sm text-blue-600 hover:text-blue-800 underline"
            >
              Открыть чат
            </Link>
          )}
        </div>
        <div className="text-sm text-gray-600">
          Статус: {statusText}
          {period && <> · {period}</>}
        </div>

        {kycRequired && (
          <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
            Для продолжения сделки оба участника должны заполнить паспортные данные в профиле.
            <br />
            Перейдите в раздел{' '}
            <Link to="/profile" className="underline font-medium">
              профиль → паспортные данные
            </Link>
            .
          </div>
        )}
      </div>

      {(itemTitle || itemCover || itemId) && (
        <div className="card p-3 flex items-center gap-3">
          {itemCover && (
            <div className="w-16 h-16 rounded-lg bg-gray-100 overflow-hidden shrink-0">
              <img src={itemCover} alt={itemTitle || ''} className="w-full h-full object-cover" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">
              {itemTitle || `Объявление #${itemId}`}
            </div>
            <div className="text-xs text-gray-500">ID предмета: {itemId}</div>
          </div>
        </div>
      )}

      <div className="card p-4 space-y-2 text-sm">
        <div>
          <span className="text-gray-500 mr-1">Роль:</span>
          <span>{iAmOwner ? 'Вы владелец' : 'Вы арендатор'}</span>
        </div>
        <div>
          <span className="text-gray-500 mr-1">Сумма аренды (по данным сделки):</span>
          <span>
            {typeof deal.price_total === 'number'
              ? `${deal.price_total.toLocaleString('ru-RU')} ₽`
              : '—'}
          </span>
        </div>
      </div>

      <DealSettlementView deal={deal} settlement={settlement} onReload={reloadSettlement} />
    </div>
  );
}
