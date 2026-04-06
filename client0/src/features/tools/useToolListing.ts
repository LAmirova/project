import * as React from 'react';
import { contactOwner, getItem } from '@/api/items';
import { toToolsListingDetail, type ToolsListingDetail } from '@/lib/domain/tools';

export function useToolListing(id?: string) {
  const numericId = id ? Number(id) : NaN;

  const [item, setItem] = React.useState<ToolsListingDetail | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [actionLoading, setActionLoading] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    if (!id || Number.isNaN(numericId)) {
      setItem(null);
      return;
    }

    async function run() {
      setLoading(true);
      setError(null);
      try {
        const raw = await getItem(numericId);
        const mapped = toToolsListingDetail(raw);
        if (!cancelled) setItem(mapped);
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message ? String(e.message) : 'Ошибка загрузки');
          setItem(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function openChat(): Promise<number> {
    if (!id || Number.isNaN(numericId)) throw new Error('Неверный id');
    setActionLoading(true);
    setActionError(null);
    try {
      const { chat_id } = await contactOwner(numericId);
      return chat_id;
    } catch (e: any) {
      const msg = e?.message ? String(e.message) : 'Ошибка действия';
      setActionError(msg);
      throw e;
    } finally {
      setActionLoading(false);
    }
  }

  return {
    item,
    loading,
    error,
    openChat,
    actionLoading,
    actionError,
  };
}
