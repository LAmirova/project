// src/lib/domain/tools.ts
import type { Item, ItemPhoto } from '@/types';
import { fileUrl } from '@/api/http';

export type ToolsListing = {
  id: string;
  title: string;
  price: string;
  meta: string;
};

export type ToolsListingDetail = ToolsListing & {
  desc: string;
  photos: { id: number; url: string; is_main: boolean }[];
};

function moneyRub(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '';
  // тупо и надёжно: без i18n, просто ₽
  return `${Math.round(amount)} ₽`;
}

function pickPrice(item: Item): string {
  // приоритет: день -> час -> месяц
  if (item.price_day != null) return `${moneyRub(item.price_day)}/день`;
  if (item.price_hour != null) return `${moneyRub(item.price_hour)}/час`;
  if (item.price_month != null) return `${moneyRub(item.price_month)}/мес`;
  return 'Цена по договорённости';
}

function metaLine(item: Item): string {
  const city = (item as any).city ?? null;
  const address = item.address ?? null;
  if (city && address) return `${city} • ${address}`;
  if (city) return String(city);
  if (address) return String(address);
  return '—';
}

function mapPhotos(photos: ItemPhoto[] | null | undefined): { id: number; url: string; is_main: boolean }[] {
  const p = photos ?? [];
  return p
    .filter((x) => x?.path)
    .map((x) => ({ id: x.id, url: fileUrl(x.path), is_main: Boolean(x.is_main) }));
}

export function toToolsListing(item: Item): ToolsListing {
  return {
    id: String(item.id),
    title: item.title,
    price: pickPrice(item),
    meta: metaLine(item),
  };
}

export function toToolsListingDetail(item: Item): ToolsListingDetail {
  return {
    ...toToolsListing(item),
    desc: (item.description ?? '').toString() || 'Описание не указано.',
    photos: mapPhotos(item.photos),
  };
}
