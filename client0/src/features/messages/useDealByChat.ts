import * as React from 'react';
import type { Deal } from '@/types';
import { createDeal, getDealByChat, ownerDecision, downloadContract } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function useDealByChat(chatId?: number, itemId?: number | null) {
  const { user } = useAuth();
  const [deal, setDeal] = React.useState<Deal | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [actionLoading, setActionLoading] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    if (!chatId) return;
    try {
      setLoading(true);
      setError(null);
      const d = await getDealByChat(chatId);
      setDeal(d ?? null);
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить сделку');
    } finally {
      setLoading(false);
    }
  }, [chatId]);

  React.useEffect(() => {
    reload();
  }, [reload]);

  const canCreate = Boolean(chatId && itemId);

  const create = React.useCallback(
    async (payload: { start_at: string; end_at: string }) => {
      if (!itemId) throw new Error('Нет item_id');
      try {
        setActionLoading(true);
        setActionError(null);
        const d = await createDeal({ item_id: itemId, start_at: payload.start_at, end_at: payload.end_at });
        setDeal(d);
        return d;
      } catch (e: any) {
        const msg = e?.response?.data?.detail || e?.message || 'Не удалось создать сделку';
        setActionError(msg);
        throw new Error(msg);
      } finally {
        setActionLoading(false);
      }
    },
    [itemId],
  );

  const decideOwner = React.useCallback(
    async (decision: 'accept' | 'reject') => {
      if (!deal?.id) return;
      try {
        setActionLoading(true);
        setActionError(null);
        const d = await ownerDecision(deal.id, { decision });
        setDeal(d);
      } catch (e: any) {
        const msg = e?.response?.data?.detail || e?.message || 'Не удалось выполнить действие';
        setActionError(msg);
      } finally {
        setActionLoading(false);
      }
    },
    [deal?.id],
  );

  const download = React.useCallback(() => { if (deal?.id) downloadContract(deal.id); }, [deal?.id]);

  const role: 'owner' | 'renter' | null =
    user && deal ? (deal.owner_id === user.id ? 'owner' : deal.renter_id === user.id ? 'renter' : null) : null;

  return { deal, role, loading, error, reload, canCreate, create, decideOwner, actionLoading, actionError, downloadContract: download };
}
