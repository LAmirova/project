import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  api,
  getDealSettlement,
  listDealPriceOffers,
  createDealPriceOffer,
  acceptDealPriceOffer,
  rejectDealPriceOffer,
} from '../../lib/api';
import type { Deal, DealSettlementResponse, DealStatus, DealPriceOffer } from '../../lib/types';
import { useAuth } from '../../lib/auth';
import DealStatusBar from './DealStatusBar';
import { useSettlementActions } from './useSettlementActions';
import { subscribeNotifications, type NotificationEvent } from '../../lib/socket';

// ✅ ДОБАВЛЕНО: блок оценок внутри правой панели сделок
import DealRatingsBlock from '../ratings/DealRatingsBlock';

const HUMAN_STATUS: Record<string, string> = {
  requested: 'Запрос',
  await_owner_decision: 'Решение владельца',
  kyc_required: 'Требуются данные',
  contract_drafted: 'Черновик договора',
  waiting_signature: 'Ожидает подписи',
  pre_handover: 'Окно передачи',
  in_rent: 'В аренде',
  amendment_pending: 'Изменение договора (ожидание)',
  amendment_waiting_signature: 'Изменение: ожидание подписи',
  waiting_return: 'Ожидает возврата',
  return_check: 'Проверка возврата',
  completed: 'Завершено',
  cancelled_before_sign: 'Отменена (до подписания)',
  cancelled_after_sign: 'Отменена (после подписания)',
};

function humanStatus(status?: DealStatus | string) {
  if (!status) return '';
  const key = String(status);
  return HUMAN_STATUS[key] ?? key;
}

const fmtDT = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

type Props = {
  chatId: number | null;
  /** Сделка, которую нужно открыть первой (пришла из /messages?deal=ID) */
  initialDealId?: number | null;
};

export default function DealFsmSidebar({ chatId, initialDealId }: Props) {
  const { user } = useAuth();

  const [deals, setDeals] = useState<Deal[]>([]);
  const [activeDealId, setActiveDealId] = useState<number | null>(initialDealId ?? null);
  const activeDealIdRef = useRef<number | null>(initialDealId ?? null);
  const [settlement, setSettlement] = useState<DealSettlementResponse | null>(null);
  const [loading, setLoading] = useState(false);

  // -------------------- Торг / предложения цены --------------------
  const [priceOffers, setPriceOffers] = useState<DealPriceOffer[]>([]);
  const [offersLoading, setOffersLoading] = useState(false);
  const [offerPrice, setOfferPrice] = useState<string>('');
  const [offerComment, setOfferComment] = useState<string>('');
  const [offersError, setOffersError] = useState<string | null>(null);
  const [offerSubmitting, setOfferSubmitting] = useState(false);
  const [offerFormError, setOfferFormError] = useState<string | null>(null);

  // карта "deal_id -> последний таймстемп действия" (в мс)
  const lastActionRef = useRef<Record<number, number>>({});

  // держим актуальный activeDealId в ref
  useEffect(() => {
    activeDealIdRef.current = activeDealId;
  }, [activeDealId]);

  // если снаружи прилетел новый initialDealId — обновляем выбранную сделку
  useEffect(() => {
    if (initialDealId) {
      setActiveDealId(initialDealId);
      activeDealIdRef.current = initialDealId;
    }
  }, [initialDealId]);

  const baseTsForDeal = (d: Deal): number => {
    const raw = (d as any).last_action_at ?? (d as any).updated_at ?? (d as any).created_at ?? null;
    if (!raw) return 0;
    const t = new Date(raw as any).getTime();
    return Number.isNaN(t) ? 0 : t;
  };

  // Текущая (выбранная) сделка
  const activeDeal: Deal | null = useMemo(
    () => deals.find((d) => d.id === activeDealId) ?? (deals.length > 0 ? deals[0] : null),
    [deals, activeDealId],
  );

  // ВАЖНО: этот useMemo должен вызываться ВСЕГДА (иначе будет ошибка порядка хуков)
  const pendingOffer = useMemo(() => {
    const pending = priceOffers.filter((o) => o.status === 'pending');
    return pending.length ? pending[pending.length - 1] : null;
  }, [priceOffers]);

  // Загрузка списка сделок по чату + выбор активной
  const loadDealsForChat = useCallback(
    async (keepSelection: boolean = true) => {
      if (!chatId) {
        setDeals([]);
        setActiveDealId(null);
        setSettlement(null);
        lastActionRef.current = {};
        return;
      }

      setLoading(true);
      try {
        const { data } = await api.get<Deal[] | Deal | null>(`/deals/by-chat/${chatId}`, {
          params: { multi: 1 },
        });

        let list: Deal[] = [];
        if (Array.isArray(data)) list = data;
        else if (data) list = [data];

        // сортировка по "нашему" последнему действию, затем по датам из бэка
        const actionMap = lastActionRef.current;
        list.sort((a, b) => {
          const aTs = actionMap[a.id] ?? baseTsForDeal(a);
          const bTs = actionMap[b.id] ?? baseTsForDeal(b);
          return bTs - aTs;
        });

        setDeals(list);

        if (list.length === 0) {
          setActiveDealId(null);
          setSettlement(null);
          return;
        }

        const currentActiveId = activeDealIdRef.current;

        // если активная сделка ещё есть в списке — оставляем выбор
        if (keepSelection && currentActiveId) {
          const stillExists = list.some((d) => d.id === currentActiveId);
          if (stillExists) return;
        }

        // если есть initialDealId и такая сделка есть в этом чате — выбираем её
        if (initialDealId) {
          const hasInitial = list.some((d) => d.id === initialDealId);
          if (hasInitial) {
            setActiveDealId(initialDealId);
            activeDealIdRef.current = initialDealId;
            return;
          }
        }

        // иначе берём самую свежую по сортировке
        setActiveDealId(list[0].id);
        activeDealIdRef.current = list[0].id;
      } catch (e) {
        console.error('Failed to load deals for chat', e);
        setDeals([]);
        setActiveDealId(null);
        setSettlement(null);
        lastActionRef.current = {};
      } finally {
        setLoading(false);
      }
    },
    [chatId, initialDealId],
  );

  // Первичная загрузка при смене чата
  useEffect(() => {
    setDeals([]);
    setActiveDealId(initialDealId ?? null);
    activeDealIdRef.current = initialDealId ?? null;
    setSettlement(null);
    lastActionRef.current = {};
    if (!chatId) return;
    void loadDealsForChat(false);
  }, [chatId, initialDealId, loadDealsForChat]);

  // Реалтайм-подписка: при deal_updated / deal_settlement_updated
  useEffect(() => {
    if (!chatId) return;

    const unsubscribe = subscribeNotifications((evt: NotificationEvent) => {
      if (!evt || (evt.type !== 'deal_updated' && evt.type !== 'deal_settlement_updated')) {
        return;
      }

      const dealId = (evt as any).deal_id as number | undefined;

      if (dealId) {
        // фиксируем время последнего действия по сделке
        lastActionRef.current[dealId] = Date.now();

        // сразу двигаем сделку наверх локального списка
        setDeals((prev) => {
          const idx = prev.findIndex((d) => d.id === dealId);
          if (idx === -1) return prev;
          const list = [...prev];
          const [deal] = list.splice(idx, 1);
          (deal as any).last_action_at = new Date().toISOString();
          list.unshift(deal);
          return list;
        });
      }

      // и обновляем данные с бэка
      void loadDealsForChat(true);
    });

    return () => {
      unsubscribe();
    };
  }, [chatId, loadDealsForChat]);

  // Загрузка settlement для активной сделки
  useEffect(() => {
    if (!activeDeal) {
      setSettlement(null);
      return;
    }

    let alive = true;
    (async () => {
      try {
        const s = await getDealSettlement(activeDeal.id);
        if (!alive) return;
        setSettlement(s);
      } catch (e) {
        console.error(e);
        if (alive) setSettlement(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, [activeDeal?.id]);

  // Загрузка истории торга для активной сделки
  useEffect(() => {
    if (!activeDeal) {
      setPriceOffers([]);
      return;
    }

    let alive = true;
    setOffersLoading(true);
    setOffersError(null);

    (async () => {
      try {
        const list = await listDealPriceOffers(activeDeal.id);
        if (!alive) return;
        setPriceOffers(list);
      } catch (e: any) {
        console.error(e);
        if (alive) setOffersError(e?.message ?? 'Не удалось загрузить предложения по цене');
      } finally {
        if (alive) setOffersLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [activeDeal?.id]);

  // Явная перегрузка settlement (для useSettlementActions)
  const reloadSettlement = async () => {
    if (!activeDeal) return;
    try {
      const s = await getDealSettlement(activeDeal.id);
      setSettlement(s);
    } catch (e) {
      console.error(e);
    }
  };

  const reloadPriceOffers = async () => {
    if (!activeDeal) return;
    try {
      setOffersLoading(true);
      setOffersError(null);
      const list = await listDealPriceOffers(activeDeal.id);
      setPriceOffers(list);
    } catch (e: any) {
      console.error(e);
      setOffersError(e?.message ?? 'Не удалось загрузить предложения по цене');
    } finally {
      setOffersLoading(false);
    }
  };

  const submitPriceOffer = async () => {
    if (!activeDeal) return;

    const v = Number(String(offerPrice).replace(/\s+/g, '').replace(',', '.'));
    if (!Number.isFinite(v) || v <= 0) {
      setOfferFormError('Введите корректную сумму');
      return;
    }

    try {
      setOfferSubmitting(true);
      setOfferFormError(null);
      await createDealPriceOffer(activeDeal.id, {
        proposed_price_total: v,
        comment: offerComment?.trim() || undefined,
      });
      setOfferComment('');
      setOfferPrice('');
      await reloadPriceOffers();
      await reloadSettlement();
    } catch (e: any) {
      console.error(e);
      setOfferFormError(e?.message ?? 'Не удалось отправить предложение');
    } finally {
      setOfferSubmitting(false);
    }
  };

  const acceptOffer = async (offerId: number) => {
    if (!activeDeal) return;
    try {
      await acceptDealPriceOffer(activeDeal.id, offerId);
      await reloadPriceOffers();
      await reloadSettlement();
    } catch (e) {
      console.error(e);
    }
  };

  const rejectOffer = async (offerId: number) => {
    if (!activeDeal) return;
    try {
      await rejectDealPriceOffer(activeDeal.id, offerId);
      await reloadPriceOffers();
      await reloadSettlement();
    } catch (e) {
      console.error(e);
    }
  };

  const { handleAction, pendingKey } = useSettlementActions({
    deal: activeDeal,
    settlement,
    reloadSettlement,
  });

  const emptyState = !chatId ? (
    <div className="p-4 text-sm text-gray-500">Выберите чат, чтобы увидеть сделки по нему.</div>
  ) : loading && deals.length === 0 ? (
    <div className="p-4 text-sm text-gray-500">Загружаем сделки по этому чату…</div>
  ) : null;

  if (deals.length === 0) {
    return (
      emptyState ?? (
        <div className="p-4 text-sm text-gray-500">По этому чату пока нет связанных сделок.</div>
      )
    );
  }

  // --- вычисления для деталей активной сделки ---
  const deal = activeDeal!;
  const statusFromSettlement =
    (settlement as any)?.summary?.status ?? (settlement as any)?.status ?? null;

  const statusText = humanStatus(statusFromSettlement ?? deal.status);

  const isKycRequired = statusFromSettlement === 'kyc_required' || deal.status === 'kyc_required';

  const isOwner = !!user && deal.owner_id === user.id;
  const counterparty = isOwner ? (deal as any).renter : (deal as any).owner;

  const periodText =
    deal.start_at && deal.end_at
      ? `${fmtDT(deal.start_at)} — ${fmtDT(deal.end_at)}`
      : 'Период будет указан в договоре';

  const canShowNegotiation =
    deal.status === 'contract_drafted' || deal.status === 'negotiation_in_progress';

  return (
    <div className="flex flex-col h-full bg-gray-50 border-l border-gray-200">
      {/* Список сделок по чату */}
      <div className="border-b border-gray-200 p-3 space-y-2">
        <div className="text-xs font-semibold text-gray-500 uppercase">Сделки по этому чату</div>
        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {deals.map((d) => {
            const last = (d as any).last_action_at ?? d.updated_at ?? d.created_at ?? null;
            const title = (d as any).item_title || (d as any).item?.title || `Объект #${d.item_id}`;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setActiveDealId(d.id)}
                className={`w-full text-left rounded-xl border px-3 py-2 text-xs transition ${
                  d.id === deal.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 bg-white hover:bg-gray-50'
                }`}
              >
                <div className="flex justify-between gap-2 mb-1">
                  <div className="font-semibold text-gray-900">Сделка #{d.id}</div>
                  <div className="text-[11px] text-gray-400">{fmtDT(last)}</div>
                </div>
                <div className="text-[11px] text-gray-600">
                  Статус: {humanStatus(d.status as DealStatus)}
                </div>
                <div className="text-[11px] text-gray-600">
                  Период:{' '}
                  {d.start_at && d.end_at ? `${fmtDT(d.start_at)} — ${fmtDT(d.end_at)}` : '—'}
                </div>
                <div className="text-[11px] text-gray-500 mt-0.5 truncate">{title}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Детали выбранной сделки */}
      <div className="flex-1 p-4 space-y-4 overflow-y-auto">
        {/* "Назад к самой свежей сделке" */}
        {deals.length > 1 && (
          <button
            type="button"
            className="text-[11px] text-blue-600 hover:text-blue-800 flex items-center gap-1"
            onClick={() => setActiveDealId(deals[0]?.id ?? activeDealId)}
          >
            ← К самой свежей сделке
          </button>
        )}

        <div className="space-y-1">
          <div className="text-xs text-gray-500">Сделка #{deal.id}</div>
          <div className="text-sm font-semibold text-gray-900">
            {deal.item?.title || (deal as any).item_title || `Объект #${deal.item_id}`}
          </div>
          <div className="text-xs text-gray-600">
            Статус: <span className="font-medium text-gray-900">{statusText}</span>
          </div>
          <div className="text-xs text-gray-500">Период: {periodText}</div>
          {(deal as any).last_action_at && (
            <div className="text-[11px] text-gray-400">
              Последнее действие: {fmtDT((deal as any).last_action_at)}
            </div>
          )}
        </div>

        {isKycRequired && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900">
            Для продолжения сделки оба участника должны заполнить паспортные данные.
            <br />
            Перейдите в раздел{' '}
            <a href="/profile" className="underline font-medium">
              профиль → паспортные данные
            </a>
            .
          </div>
        )}

        {settlement && <DealStatusBar steps={settlement.steps} />}

        {/* ✅ ДОБАВЛЕНО: РЕЙТИНГ/ОТЗЫВЫ прямо в правой панели сделки */}
        <DealRatingsBlock
          dealId={deal.id}
          dealStatus={deal.status}
          viewerRole={user?.id === deal.owner_id ? 'owner' : 'renter'}
        />

        <div className="rounded-xl bg-white border border-gray-200 p-3 space-y-1 text-xs text-gray-700">
          <div className="font-semibold text-gray-900">
            Контакт {isOwner ? 'арендатора' : 'владельца'}
          </div>
          <div>
            {counterparty?.name
              ? `${counterparty.name} (ID ${counterparty.id ?? '—'})`
              : `Пользователь #${isOwner ? deal.renter_id : deal.owner_id}`}
          </div>
          <div>
            Телефон:{' '}
            {counterparty?.phone ? (
              <a className="underline" href={`tel:${counterparty.phone}`}>
                {counterparty.phone}
              </a>
            ) : (
              'не указан'
            )}
          </div>
        </div>

        {canShowNegotiation && (
          <div className="rounded-xl bg-white border border-gray-200 p-3 space-y-2">
            <div className="flex items-baseline justify-between">
              <div className="text-[11px] font-semibold uppercase text-gray-500">Торг</div>
              {deal.price_total != null && (
                <div className="text-xs text-gray-900">
                  Текущая сумма: <span className="font-semibold">{deal.price_total}</span>{' '}
                  <span className="text-gray-500">{deal.price_currency || 'RUB'}</span>
                </div>
              )}
            </div>

            {/* форма арендатора */}
            {!isOwner && (
              <div className="space-y-2">
                <div className="text-xs text-gray-700">
                  Предложите свою итоговую сумму. Владелец сможет принять или отклонить.
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <input
                    className="input"
                    inputMode="decimal"
                    placeholder="Новая сумма (например 4500)"
                    value={offerPrice}
                    onChange={(e) => setOfferPrice(e.target.value)}
                  />
                  <textarea
                    className="input min-h-[72px]"
                    placeholder="Комментарий (необязательно)"
                    value={offerComment}
                    onChange={(e) => setOfferComment(e.target.value)}
                  />
                </div>
                {offerFormError && <div className="text-[11px] text-red-600">{offerFormError}</div>}
                <button
                  type="button"
                  className="btn bg-emerald-600 text-white hover:bg-emerald-700 w-full"
                  disabled={offerSubmitting}
                  onClick={submitPriceOffer}
                >
                  {offerSubmitting ? 'Отправка…' : 'Отправить предложение'}
                </button>
              </div>
            )}

            {/* блок владельца */}
            {isOwner && (
              <div className="space-y-2">
                {offersLoading ? (
                  <div className="text-xs text-gray-500">Загрузка предложений…</div>
                ) : offersError ? (
                  <div className="text-[11px] text-red-600">{offersError}</div>
                ) : pendingOffer ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900 space-y-2">
                    <div>
                      Новое предложение:{' '}
                      <span className="font-semibold">{pendingOffer.proposed_price_total}</span>{' '}
                      <span className="text-amber-700">{pendingOffer.currency || 'RUB'}</span>
                    </div>
                    {pendingOffer.comment && (
                      <div className="text-[11px] text-amber-900/90">{pendingOffer.comment}</div>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="btn bg-emerald-600 text-white hover:bg-emerald-700 flex-1"
                        onClick={() => acceptOffer(pendingOffer.id)}
                      >
                        Принять
                      </button>
                      <button
                        type="button"
                        className="btn border border-red-600 text-red-700 bg-white hover:bg-red-50 flex-1"
                        onClick={() => rejectOffer(pendingOffer.id)}
                      >
                        Отклонить
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-gray-500">Пока нет активных предложений.</div>
                )}

                {priceOffers.length > 0 && (
                  <details className="text-xs text-gray-700">
                    <summary className="cursor-pointer text-[11px] uppercase text-gray-500 font-semibold">
                      История предложений ({priceOffers.length})
                    </summary>
                    <div className="mt-2 space-y-2">
                      {priceOffers
                        .slice()
                        .sort((a, b) => (a.id < b.id ? 1 : -1))
                        .map((o) => (
                          <div key={o.id} className="rounded-lg border border-gray-200 p-2">
                            <div className="flex justify-between gap-2">
                              <div>
                                <span className="font-semibold">{o.proposed_price_total}</span>{' '}
                                <span className="text-gray-500">{o.currency || 'RUB'}</span>
                              </div>
                              <div className="text-[11px] text-gray-500">{o.status}</div>
                            </div>
                            {o.comment && (
                              <div className="text-[11px] text-gray-600 mt-1">{o.comment}</div>
                            )}
                          </div>
                        ))}
                    </div>
                  </details>
                )}
              </div>
            )}
          </div>
        )}

        {settlement && settlement.actions.length > 0 && (
          <div className="rounded-xl bg-white border border-gray-200 p-3 space-y-2">
            <div className="text-[11px] font-semibold uppercase text-gray-500">Действия</div>
            {settlement.actions.map((action) => {
              const variant = (action as any).variant ?? 'primary';
              const base =
                variant === 'secondary'
                  ? 'btn border border-emerald-600 text-emerald-700 bg-white hover:bg-emerald-50'
                  : variant === 'danger'
                    ? 'btn bg-red-600 text-white hover:bg-red-700'
                    : variant === 'ghost'
                      ? 'btn bg-transparent text-gray-700 hover:bg-gray-50'
                      : 'btn bg-emerald-600 text-white hover:bg-emerald-700';

              const loadingAction = pendingKey === action.key;

              return (
                <button
                  key={action.key}
                  type="button"
                  className={`${base} w-full justify-center text-xs`}
                  disabled={loadingAction}
                  onClick={() => handleAction(action)}
                >
                  {loadingAction ? '…' : action.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="text-[10px] text-gray-500">
          Все этапы и доступные действия приходят с бэкенда через{' '}
          <code className="bg-gray-100 px-1 py-0.5 rounded text-[9px]">
            /deals/&#123;id&#125;/settlement
          </code>
          . Фронт только отображает состояние и вызывает соответствующие эндпоинты.
        </div>
      </div>
    </div>
  );
}
