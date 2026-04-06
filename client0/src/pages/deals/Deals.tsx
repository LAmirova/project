import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listDeals } from '../../lib/api';
import type { DealListItem, DealListResponse, DealStatus } from '../../lib/types';
import { subscribeNotifications, type NotificationEvent } from '../../lib/socket';

const humanStatus = (s?: DealStatus | string) => {
  const map: Record<string, string> = {
    requested: 'Запрос',
    await_owner_decision: 'Решение владельца',
    kyc_required: 'Требуются данные',
    contract_drafted: 'Черновик договора',
    waiting_signature: 'Ожидает подписи',
    pre_handover: 'Окно передачи',
    in_rent: 'В аренде',
    amendment_pending: 'Изменение условий',
    amendment_waiting_signature: 'Подпись допсоглашения',
    waiting_return: 'Ожидает возврата',
    return_check: 'Проверка возврата',
    completed: 'Завершено',
    cancelled_before_sign: 'Отменена (до подписания)',
    cancelled_after_sign: 'Отменена (после подписания)',
  };
  if (!s) return '';
  const key = String(s).toLowerCase();
  return map[key] ?? String(s);
};

const fmtDT = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(+d)) return String(iso);
  return d.toLocaleString('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
};

export default function Deals() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'renter' | 'owner'>('renter');

  const [items, setItems] = useState<DealListItem[]>([]);
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const limit = 10;

  async function load(reset = false) {
    try {
      const resp: DealListResponse = await listDeals({
        role: tab,
        offset: reset ? 0 : offset,
        limit,
      });

      const nextItems = resp.items ?? [];
      if (reset) {
        setItems(nextItems);
        setOffset(nextItems.length);
      } else {
        setItems((prev) => [...prev, ...nextItems]);
        setOffset((prev) => prev + nextItems.length);
      }

      const totalFromResp = (resp as any)?.total as number | undefined;
      const overallCount = (reset ? 0 : items.length) + nextItems.length;

      if (typeof totalFromResp === 'number') {
        setTotal(totalFromResp);
        setHasMore(overallCount < totalFromResp && nextItems.length === limit);
      } else {
        setTotal(overallCount);
        setHasMore(nextItems.length === limit);
      }

      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить список сделок');
      if (reset) {
        setItems([]);
        setOffset(0);
        setTotal(0);
        setHasMore(false);
      }
    }
  }

  // Первичная загрузка/смена роли
  useEffect(() => {
    setOffset(0);
    setItems([]);
    setTotal(0);
    setHasMore(true);
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // Реалтайм-обновление списка по событиям deal_updated / deal_settlement_updated
  useEffect(() => {
    const unsubscribe = subscribeNotifications((evt: NotificationEvent) => {
      if (!evt || typeof evt.deal_id !== 'number') return;
      if (evt.type !== 'deal_updated' && evt.type !== 'deal_settlement_updated') {
        return;
      }

      let hadDeal = false;

      setItems((prev) => {
        const exists = prev.some((d) => d.id === evt.deal_id);
        hadDeal = exists;

        if (!exists) return prev;

        return prev.map((d) =>
          d.id === evt.deal_id
            ? ({
                ...d,
                status: (evt as any).status ?? d.status,
                updated_at: new Date().toISOString(),
              } as DealListItem)
            : d,
        );
      });

      if (!hadDeal) {
        load(true);
      }
    });

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const labelCounterparty = useMemo(() => (tab === 'renter' ? 'Владелец' : 'Арендатор'), [tab]);

  const openDeal = (d: DealListItem) => {
    // 🔥 если у сделки есть чат — идём в сообщения с этой сделкой
    if (d.chat_id) {
      navigate(`/messages?id=${d.chat_id}&deal=${d.id}`);
    } else {
      // запасной путь — старая страница сделки
      navigate(`/deals/${d.id}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button
          className={`btn ${tab === 'renter' ? '' : 'bg-white text-gray-900 border'}`}
          onClick={() => setTab('renter')}
        >
          Я арендую
        </button>
        <button
          className={`btn ${tab === 'owner' ? '' : 'bg-white text-gray-900 border'}`}
          onClick={() => setTab('owner')}
        >
          У меня арендуют
        </button>
      </div>

      {error && <div className="card p-4 text-sm text-red-600">{error}</div>}

      {items.map((d) => {
        const title = d.item_title || `Сделка #${d.id}`;
        const last = d.last_action_at || d.updated_at || null;

        const start = d.start_at ?? (d as any).started_at ?? null;
        const end = d.end_at ?? (d as any).agreed_end_at ?? null;

        const counterpartyId = tab === 'renter' ? d.owner_id : d.renter_id;

        return (
          <div
            key={d.id}
            className="card p-4 flex items-center justify-between gap-4 hover:bg-gray-50"
            role="button"
            onClick={() => openDeal(d)}
          >
            <div className="min-w-0">
              <div className="font-medium truncate">{title}</div>

              <div className="text-sm text-gray-600 mt-1">
                Статус: {humanStatus(d.status as DealStatus)}
              </div>

              <div className="text-sm text-gray-600">
                Период: {fmtDT(start)} — {fmtDT(end)}
              </div>

              <div className="text-sm text-gray-600">
                {labelCounterparty}: {counterpartyId ? `ID ${counterpartyId}` : '—'}
              </div>

              <div className="text-xs text-gray-500 mt-1">
                Последнее действие: {fmtDT(last) || '—'}
              </div>
            </div>

            <button
              className="btn shrink-0"
              onClick={(e) => {
                e.stopPropagation();
                openDeal(d);
              }}
            >
              Открыть
            </button>
          </div>
        );
      })}

      {hasMore && (
        <div className="text-center">
          <button className="btn" onClick={() => load(false)}>
            Показать ещё
          </button>
          <div className="text-xs text-gray-500 mt-1">
            Показано {items.length} записей
            {total ? ` из ~${total}` : ''}
          </div>
        </div>
      )}

      {!hasMore && items.length === 0 && !error && (
        <div className="card p-4 text-sm text-gray-500">Сделок пока нет.</div>
      )}
    </div>
  );
}
