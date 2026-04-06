import { api } from './api';

export type BusyRange = { from: string; to: string };

/**
 * Дневной фид занятости.
 * Возвращает интервалы с точными ISO-временами, которые клиент может усекать до дат.
 * Источник: GET /api/items/{item_id}/availability?granularity=day
 */
export async function loadBusy(itemId: number): Promise<BusyRange[]> {
  const { data } = await api.get(`/items/${itemId}/availability`, {
    params: { granularity: 'day' },
  });
  if (!Array.isArray(data)) return [];
  return data.map((x: any) => ({
    from: String(x.from),
    to: String(x.to),
  }));
}

/**
 * То же самое, что loadBusy — оставлено для явной семантики, если где-то используешь это имя.
 */
export const loadBusyDays = loadBusy;

/**
 * Почасовой фид занятости на конкретную дату (YYYY-MM-DD).
 * Источник: GET /api/items/{item_id}/availability?granularity=hour&date=YYYY-MM-DD
 */
export async function loadBusyHourly(itemId: number, date: string): Promise<BusyRange[]> {
  const { data } = await api.get(`/items/${itemId}/availability`, {
    params: { granularity: 'hour', date },
  });
  if (!Array.isArray(data)) return [];
  return data.map((x: any) => ({
    from: String(x.from),
    to: String(x.to),
  }));
}

/**
 * Проверка пересечения интервалов [startISO, endISO) c любым из ranges.
 */
export function hasOverlap(startISO: string, endISO: string, ranges: BusyRange[]): boolean {
  const s = new Date(startISO).getTime();
  const e = new Date(endISO).getTime();
  return ranges.some((r) => {
    const rs = new Date(r.from).getTime();
    const re = new Date(r.to).getTime();
    return !(e <= rs || s >= re);
  });
}
