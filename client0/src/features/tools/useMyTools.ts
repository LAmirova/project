import * as React from 'react';
import type { Item } from '@/types';
import { listItems, deleteItem } from '@/api/items';
import { TOOLS_SECTION_ID } from './config';
import { useAuth } from '@/lib/auth';

function normalizeItems(data: any): Item[] {
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export function useMyTools() {
  const { user } = useAuth();
  const [items, setItems] = React.useState<Item[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [deletingId, setDeletingId] = React.useState<number | null>(null);

  const reload = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await listItems({ section_id: TOOLS_SECTION_ID, limit: 200, offset: 0, sort: 'recent' });
      const all = normalizeItems(data);
      const mine = user ? all.filter((i: any) => i.owner_id === user.id) : [];
      setItems(mine);
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить объявления');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  React.useEffect(() => {
    reload();
  }, [reload]);

  const remove = React.useCallback(async (id: number) => {
    try {
      setDeletingId(id);
      await deleteItem(id);
      setItems((prev) => prev.filter((x) => x.id !== id));
    } catch (e: any) {
      const msg = e?.message || 'Не удалось удалить';
      setError(msg);
      throw new Error(msg);
    } finally {
      setDeletingId((x) => (x === id ? null : x));
    }
  }, []);

  return { items, loading, error, reload, remove, deletingId };
}
