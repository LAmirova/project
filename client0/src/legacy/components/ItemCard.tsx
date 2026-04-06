import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Item } from '../lib/types';
import { api, fileUrl } from '../lib/api';
import ItemPreviewCard from './ItemPreviewCard';

type ItemRatingStat = { avg: number | null; count: number };

const ratingCache = new Map<number, ItemRatingStat>();
const ratingInflight = new Map<number, Promise<ItemRatingStat>>();

function useItemRating(itemId: number) {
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
      inflight
        .then((s) => {
          if (!alive) return;
          setStat(s);
        })
        .catch(() => {});
      return;
    }

    const p = api
      .get<{ avg: number | null; count: number }>(`/items/${itemId}/rating`)
      .then(({ data }) => {
        const s: ItemRatingStat = {
          avg: data?.avg ?? null,
          count: Number(data?.count ?? 0),
        };
        ratingCache.set(itemId, s);
        return s;
      })
      .finally(() => {
        ratingInflight.delete(itemId);
      });

    ratingInflight.set(itemId, p);

    p.then((s) => {
      if (!alive) return;
      setStat(s);
    }).catch(() => {});

    return () => {
      alive = false;
    };
  }, [itemId]);

  return stat;
}

export default function ItemCard({ item }: { item: Item }) {
  const rating = useItemRating(item.id);

  const coverPath =
    item.photos?.find((p) => p.is_main)?.path ||
    item.photos?.find((p) => p.type === 'CARD')?.path ||
    item.photos?.[0]?.path;

  const cover = coverPath ? fileUrl(coverPath) : '';

  const title = (item.title || '').trim() || 'Новое объявление';

  const city =
    (item as any).city || (item.address?.split(',')[0] || '').trim() || 'Город не указан';

  const priceValue = item.price_day ?? item.price_hour ?? item.price_month ?? null;

  const pricePeriod =
    item.price_day != null
      ? 'за день'
      : item.price_hour != null
        ? 'за час'
        : item.price_month != null
          ? 'за месяц'
          : '';

  const rightBottomText =
    item.condition === 'new' ? 'Новый товар' : item.condition === 'used' ? 'Б/у' : '';

  return (
    <Link to={`/items/${item.id}`} className="card">
      <ItemPreviewCard
        imageUrl={cover || undefined}
        title={title}
        city={city}
        priceValue={priceValue}
        pricePeriod={pricePeriod}
        rightBottomText={rightBottomText}
        ratingAvg={rating?.avg ?? null}
        ratingCount={rating?.count ?? null}
      />
    </Link>
  );
}
