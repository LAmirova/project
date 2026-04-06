// src/lib/itemRating.ts
import { useEffect, useState } from 'react';
import { api } from './api';

export type ItemRatingStat = {
  avg: number | null;
  count: number;
};

// In-memory cache to avoid repeated calls on lists.
const ratingCache = new Map<number, ItemRatingStat>();
const ratingInflight = new Map<number, Promise<ItemRatingStat>>();

async function fetchItemRating(itemId: number): Promise<ItemRatingStat> {
  const { data } = await api.get<ItemRatingStat>(`/items/${itemId}/rating`);
  const stat: ItemRatingStat = {
    avg: (data as any)?.avg ?? null,
    count: Number((data as any)?.count ?? 0),
  };
  return stat;
}

export function useItemRating(itemId: number) {
  const [stat, setStat] = useState<ItemRatingStat | null>(() => ratingCache.get(itemId) ?? null);

  useEffect(() => {
    let alive = true;

    const cached = ratingCache.get(itemId);
    if (cached) {
      setStat(cached);
      return;
    }

    const inflight = ratingInflight.get(itemId);
    if (inflight) {
      inflight.then((s) => alive && setStat(s)).catch(() => void 0);
      return;
    }

    const p = fetchItemRating(itemId)
      .then((s) => {
        ratingCache.set(itemId, s);
        return s;
      })
      .finally(() => ratingInflight.delete(itemId));

    ratingInflight.set(itemId, p);

    p.then((s) => {
      if (!alive) return;
      setStat(s);
    }).catch(() => {
      // ignore: show rating as unknown
    });

    return () => {
      alive = false;
    };
  }, [itemId]);

  return stat;
}
