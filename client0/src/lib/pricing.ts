import dayjs from 'dayjs';
export function estimatePrice(opts: {
  start?: string;
  end?: string;
  price_day?: number | null;
  price_hour?: number | null;
  price_month?: number | null;
  deposit_value?: number | null;
}): { total: number; days: number } {
  const { start, end, price_day, price_month } = opts;
  if (!start || !end) return { total: 0, days: 0 };
  const s = dayjs(start),
    e = dayjs(end);
  const days = Math.max(1, e.diff(s, 'day') + 1);
  let total = 0;
  if (price_month && days >= 30) total += Math.ceil(days / 30) * price_month;
  else if (price_day) total += days * price_day;
  if (opts.deposit_value) total += opts.deposit_value;
  return { total, days };
}
