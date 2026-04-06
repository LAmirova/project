// src/components/RentModal.tsx
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import RangeDatePicker from './RangeDatePicker';
import { loadBusyHourly, hasOverlap } from '../lib/availability';
import { createDeal } from '../lib/api';

type BusyRange = { from: string; to: string };
export type TariffType = 'hourly' | 'daily';

type Props = {
  itemId: number;
  busy?: BusyRange[];
  onClose: () => void;
  /**
   * ✅ Вариант отображения.
   * - modal: как раньше (оверлей)
   * - panel: встраиваемый блок для правой колонки на странице товара
   */
  variant?: 'modal' | 'panel';
  onConfirm?: (startISO: string, endISO: string, tariff: TariffType) => void | Promise<void>;

  priceHour?: number | null;
  priceDay?: number | null;
  priceMonth?: number | null;
};

function plural(n: number, forms: [string, string, string]) {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return forms[0];
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
  return forms[2];
}

/* =======================
   Вспомогалки по датам
   ======================= */

function parseUtcDate(str: string): Date {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = `${date.getUTCMonth() + 1}`.padStart(2, '0');
  const d = `${date.getUTCDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/* =======================
   Выбор времени (как в макете): выпадающие списки
   ======================= */

const MONTHS_GEN = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

function formatRuDay(dateStr?: string) {
  if (!dateStr) return '—';
  const y = Number(dateStr.slice(0, 4));
  const m = Number(dateStr.slice(5, 7));
  const d = Number(dateStr.slice(8, 10));
  if (!y || !m || !d) return dateStr;
  return `${d} ${MONTHS_GEN[m - 1]}`;
}

function buildTimeOptions() {
  const res: string[] = [];
  for (let h = 0; h < 24; h++) {
    res.push(`${String(h).padStart(2, '0')}:00`);
  }
  return res;
}

const TIME_OPTIONS = buildTimeOptions();

function isHourBusy(date: string | undefined, hour: string, busyRanges: BusyRange[]) {
  if (!date) return false;
  const h = Number(hour.slice(0, 2));
  // 23:00 не блокируем по опциям (иначе интервал 23..24 не выразить без следующего дня).
  if (!Number.isFinite(h) || h === 23) return false;
  const start = `${date}T${String(h).padStart(2, '0')}:00:00`;
  const end = `${date}T${String(h + 1).padStart(2, '0')}:00:00`;
  return hasOverlap(start, end, busyRanges);
}

function nextFullHourTs(now: Date): number {
  const d = new Date(now.getTime());
  d.setMinutes(0, 0, 0);
  // если уже внутри часа — бронировать можно только со следующего часа
  if (now.getMinutes() !== 0 || now.getSeconds() !== 0 || now.getMilliseconds() !== 0) {
    d.setHours(d.getHours() + 1);
  }
  return d.getTime();
}

function isPastHourOption(date: string | undefined, hour: string): boolean {
  if (!date) return false;
  const h = Number(hour.slice(0, 2));
  if (!Number.isFinite(h)) return false;

  const now = new Date();
  const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;

  if (date !== todayLocal) return false;

  const opt = new Date(`${date}T${String(h).padStart(2, '0')}:00:00`);
  return opt.getTime() < nextFullHourTs(now);
}

/* =======================
   Расчёт цены по правилам
   ======================= */

function calcPriceAndTariff(
  startISO: string,
  endISO: string,
  priceHour?: number | null,
  priceDay?: number | null,
  priceMonth?: number | null,
): { total: number; tariff: TariffType } | null {
  if (!startISO || !endISO) return null;
  const s = new Date(startISO);
  const e = new Date(endISO);
  const diffMs = e.getTime() - s.getTime();
  if (diffMs <= 0) return null;

  const hoursTotal = diffMs / (1000 * 60 * 60);

  // < 24 часов — почасовой режим (с округлением до часа вверх)
  if (hoursTotal < 24 && priceHour != null) {
    const hoursRounded = Math.ceil(hoursTotal);
    return { total: hoursRounded * priceHour, tariff: 'hourly' };
  }

  // >= 24 часов — смешанный режим: полные сутки + оставшиеся часы (если есть)
  // Это более ожидаемо для проката: "1 день + 1 час", а не "2 суток".
  if (priceDay != null && priceHour != null) {
    let fullDays = Math.floor(hoursTotal / 24);
    let hoursLeft = Math.ceil(hoursTotal - fullDays * 24); // округляем остаток вверх до часа

    // защита от случаев, когда округление превратило 23.01..23.99 в 24 часа
    if (hoursLeft >= 24) {
      fullDays += 1;
      hoursLeft = 0;
    }

    // месячный + (суточный + почасовой остаток)
    if (priceMonth != null && fullDays >= 30) {
      const monthLength = 30;
      const months = Math.floor(fullDays / monthLength);
      const daysLeft = fullDays - months * monthLength;
      const total = months * priceMonth + daysLeft * priceDay + hoursLeft * priceHour;
      return { total, tariff: 'daily' };
    }

    const total = fullDays * priceDay + hoursLeft * priceHour;
    return { total, tariff: 'daily' };
  }

  // Если нет почасового — оставляем прежнее поведение по суткам (округление вверх до суток)
  const days = Math.ceil(hoursTotal / 24);
  if (days <= 0) return null;

  // месячный + суточный
  if (priceDay != null && priceMonth != null && days >= 30) {
    const monthLength = 30;
    const months = Math.floor(days / monthLength);
    const daysLeft = days - months * monthLength;
    const total = months * priceMonth + daysLeft * priceDay;
    return { total, tariff: 'daily' };
  }

  if (priceDay != null) {
    const total = days * priceDay;
    return { total, tariff: 'daily' };
  }

  // запасной вариант, если нет дневной — почасовой
  if (priceHour != null) {
    const hoursRounded = Math.ceil(hoursTotal);
    return { total: hoursRounded * priceHour, tariff: 'hourly' };
  }

  return null;
}

/* =======================
   Модалка аренды
   ======================= */

export default function RentModal({
  itemId,
  busy = [],
  onClose,
  variant = 'modal',
  onConfirm,
  priceHour = null,
  priceDay = null,
  priceMonth = null,
}: Props) {
  const [range, setRange] = useState<{ start?: string; end?: string }>({});
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('20:00');
  const [hourBusy, setHourBusy] = useState<BusyRange[]>([]);

  const nav = useNavigate();

  // список дат между start и end включительно (UTC, без смещения)
  const dateList = useMemo(() => {
    if (!range.start) return [];
    const start = parseUtcDate(range.start);
    const endStr = range.end ?? range.start;
    const end = parseUtcDate(endStr);

    const days: string[] = [];
    for (let d = start; d.getTime() <= end.getTime(); d = addUtcDays(d, 1)) {
      days.push(formatUtcDate(d));
    }
    return days;
  }, [range.start, range.end]);

  // подгружаем почасовую занятость
  useEffect(() => {
    if (!dateList.length) {
      setHourBusy([]);
      return;
    }
    Promise.all(dateList.map((dt) => loadBusyHourly(itemId, dt)))
      .then((all) => setHourBusy(all.flat()))
      .catch(() => setHourBusy([]));
  }, [itemId, dateList]);

  const startISO = range.start ? `${range.start}T${startTime}:00` : '';
  const endISO = range.end || range.start ? `${range.end ?? range.start}T${endTime}:00` : '';

  const hasDates = !!range.start && !!(range.end ?? range.start);
  const isOrderValid = hasDates && startISO && endISO ? endISO > startISO : false;

  const isOverlap =
    isOrderValid && startISO && endISO ? hasOverlap(startISO, endISO, hourBusy) : false;

  const isPastSelection = (() => {
    if (!isOrderValid || !startISO) return false;
    const s = new Date(startISO).getTime();
    return Number.isFinite(s) && s < Date.now();
  })();

  // длительность
  const durationLabel = useMemo(() => {
    if (!isOrderValid || !startISO || !endISO) return '';
    const s = new Date(startISO);
    const e = new Date(endISO);
    const diffMs = e.getTime() - s.getTime();
    if (diffMs <= 0) return '';

    const hoursTotal = Math.ceil(diffMs / (1000 * 60 * 60));
    const days = Math.floor(hoursTotal / 24);
    const hours = hoursTotal % 24;

    const parts: string[] = [];
    if (days > 0) {
      parts.push(`${days} ${plural(days, ['день', 'дня', 'дней'])}`);
    }
    if (hours > 0) {
      parts.push(`${hours} ${plural(hours, ['час', 'часа', 'часов'])}`);
    }
    return parts.join(' ');
  }, [isOrderValid, startISO, endISO]);

  // цена и тариф
  const priceInfo = useMemo(
    () =>
      isOrderValid && startISO && endISO
        ? calcPriceAndTariff(startISO, endISO, priceHour, priceDay, priceMonth)
        : null,
    [isOrderValid, startISO, endISO, priceHour, priceDay, priceMonth],
  );

  const handleConfirm = async () => {
    if (!hasDates || !startISO || !endISO) {
      alert('Выберите даты аренды');
      return;
    }
    if (!isOrderValid) {
      alert('Время окончания должно быть позже времени начала');
      return;
    }
    if (isOverlap) {
      alert('Выбранный интервал пересекается с занятыми слотами');
      return;
    }

    const tariff: TariffType = priceInfo?.tariff ?? 'daily';

    if (onConfirm) {
      await onConfirm(startISO, endISO, tariff);
      return;
    }

    try {
      const deal = await createDeal({
        item_id: itemId,
        start_at: startISO,
        end_at: endISO,
        tariff_type: tariff,
      });
      onClose();
      nav(`/deals/${deal.id}`);
    } catch (e: any) {
      const msg = e?.response?.data?.detail || e?.message || 'Не удалось создать сделку';
      alert(msg);
    }
  };

  const disabledConfirm = !hasDates || !isOrderValid || isOverlap || isPastSelection;

  // занятость по конкретным дням для циферблата
  const busyForStartDay = useMemo(
    () =>
      range.start
        ? hourBusy.filter(
            (b) => b.from.slice(0, 10) <= range.start! && b.to.slice(0, 10) >= range.start!,
          )
        : [],
    [hourBusy, range.start],
  );

  const endDay = range.end ?? range.start;
  const busyForEndDay = useMemo(
    () =>
      endDay
        ? hourBusy.filter((b) => b.from.slice(0, 10) <= endDay && b.to.slice(0, 10) >= endDay)
        : [],
    [hourBusy, endDay],
  );

  return (
    <div
      className={
        variant === 'modal'
          ? 'fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4'
          : ''
      }
    >
      <div
        className={
          variant === 'modal' ? 'bg-white rounded-2xl w-full max-w-2xl shadow-sm' : 'card p-4'
        }
      >
        <div
          className={
            variant === 'modal'
              ? 'flex items-center justify-between pb-3 border-b'
              : 'flex items-center justify-between'
          }
        >
          <div className="font-medium">Аренда</div>
          {variant === 'modal' && (
            <button className="text-gray-500 hover:text-black" onClick={onClose}>
              ✕
            </button>
          )}
        </div>

        <div className={variant === 'modal' ? 'pt-4 space-y-4' : 'pt-3 space-y-4'}>
          {/* Календарь диапазона дат (как в макете) */}
          <RangeDatePicker value={range} onChange={setRange} busy={busy} />

          {/* Время начала/окончания (как в макете): выпадающие списки */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-sm text-gray-700">Начало аренды</div>
              <div className="text-sm font-medium">{formatRuDay(range.start)}</div>
              <select
                className="w-full border border-blue-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200"
                value={startTime}
                disabled={!range.start}
                onChange={(e) => setStartTime(e.target.value)}
              >
                {TIME_OPTIONS.map((t) => (
                  <option
                    key={t}
                    value={t}
                    disabled={
                      isHourBusy(range.start, t, busyForStartDay) ||
                      isPastHourOption(range.start, t)
                    }
                  >
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="text-sm text-gray-700">Конец аренды</div>
              <div className="text-sm font-medium">{formatRuDay(endDay)}</div>
              <select
                className="w-full border border-blue-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200"
                value={endTime}
                disabled={!range.start}
                onChange={(e) => setEndTime(e.target.value)}
              >
                {TIME_OPTIONS.map((t) => (
                  <option
                    key={t}
                    value={t}
                    disabled={isHourBusy(endDay, t, busyForEndDay) || isPastHourOption(endDay, t)}
                  >
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!isOrderValid && hasDates && (
            <div className="text-xs text-red-500">
              Время окончания должно быть позже времени начала.
            </div>
          )}

          {isPastSelection && (
            <div className="text-xs text-red-500">
              Нельзя выбрать время начала аренды в прошлом.
            </div>
          )}

          {isOverlap && (
            <div className="text-xs text-red-500">
              Выбранный интервал пересекается с занятыми слотами.
            </div>
          )}

          {(durationLabel || priceInfo) && (
            <div className="text-sm text-gray-800">
              <span className="font-medium">Итого:</span> {durationLabel || '—'}
              {priceInfo && <span className="font-medium"> · {priceInfo.total} руб.</span>}
            </div>
          )}

          <div className="pt-2">
            {variant === 'panel' ? (
              <div className="grid grid-cols-2 gap-3">
                <button className="btn w-full" onClick={handleConfirm} disabled={disabledConfirm}>
                  Забронировать
                </button>
                <button
                  type="button"
                  className="btn w-full bg-white text-gray-900 border"
                  onClick={() => {
                    setRange({});
                    setStartTime('10:00');
                    setEndTime('20:00');
                  }}
                >
                  Очистить
                </button>
              </div>
            ) : (
              <button className="btn w-full" onClick={handleConfirm} disabled={disabledConfirm}>
                Забронировать
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
