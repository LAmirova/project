// src/components/RangeDatePicker.tsx
import React, { useMemo, useState } from 'react';

type BusyRange = { from: string; to: string };

type Props = {
  value: { start?: string; end?: string };
  onChange: (v: { start?: string; end?: string }) => void;
  busy?: BusyRange[];
};

const WEEK_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
// Заголовок месяца как в макете: "Сентябрь 2025" (месяц с заглавной).
const MONTHS_TITLE = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`;
}

// сравнение строковых дат YYYY-MM-DD
function minDate(a: string, b: string) {
  return a < b ? a : b;
}
function maxDate(a: string, b: string) {
  return a > b ? a : b;
}

export default function RangeDatePicker({ value, onChange, busy = [] }: Props) {
  const initialDate = value.start ?? new Date().toISOString().slice(0, 10);

  const [curYear, setCurYear] = useState<number>(() => Number(initialDate.slice(0, 4)));
  const [curMonth, setCurMonth] = useState<number>(
    () => Number(initialDate.slice(5, 7)) - 1, // 0-11
  );

  const goMonth = (delta: number) => {
    setCurMonth((m) => {
      let newMonth = m + delta;
      let newYear = curYear;
      if (newMonth < 0) {
        newMonth = 11;
        newYear -= 1;
      } else if (newMonth > 11) {
        newMonth = 0;
        newYear += 1;
      }
      setCurYear(newYear);
      return newMonth;
    });
  };

  // сетка дней
  const cells = useMemo(() => {
    const firstDay = new Date(curYear, curMonth, 1);
    let startWeekday = firstDay.getDay(); // 0=вс ... 6=сб
    if (startWeekday === 0) startWeekday = 7; // 1=пн ... 7=вс

    const totalDays = daysInMonth(curYear, curMonth);
    const res: (string | null)[] = [];

    // пустые клетки до начала месяца
    for (let i = 1; i < startWeekday; i++) res.push(null);

    // дни месяца
    for (let day = 1; day <= totalDays; day++) {
      const dateStr = `${curYear}-${pad(curMonth + 1)}-${pad(day)}`;
      res.push(dateStr);
    }

    return res;
  }, [curYear, curMonth]);

  const start = value.start;
  const end = value.end;

  // Локальная "сегодня 00:00" (используем для запрета выбора прошедших дней)
  const todayStartMs = (() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  })();

  // Парсинг ISO от бэка: если нет таймзоны — трактуем как UTC.
  const isoToUtcMs = (iso: string) => {
    const hasTz = /Z$|[+-]\d\d:\d\d$/.test(iso);
    return Date.parse(hasTz ? iso : `${iso}Z`);
  };

  type DayBusyState = 'FREE' | 'PARTIAL' | 'FULL';

  // Определяем, полностью ли день занят (00:00..24:00) или есть окна.
  const getDayBusyState = (dateStr: string): DayBusyState => {
    const dayStart = Date.parse(`${dateStr}T00:00:00Z`);
    const dayEnd = dayStart + 24 * 60 * 60 * 1000;

    const segments: Array<[number, number]> = [];
    for (const b of busy) {
      const s = isoToUtcMs(String(b.from));
      const e = isoToUtcMs(String(b.to));
      if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
      if (e <= dayStart || s >= dayEnd) continue;
      segments.push([Math.max(s, dayStart), Math.min(e, dayEnd)]);
    }

    if (segments.length === 0) return 'FREE';

    segments.sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [];
    for (const seg of segments) {
      const last = merged[merged.length - 1];
      if (!last || seg[0] > last[1]) merged.push([...seg]);
      else last[1] = Math.max(last[1], seg[1]);
    }

    // Если есть разрывы — день частично занят.
    let cursor = dayStart;
    for (const [s, e] of merged) {
      if (s > cursor) return 'PARTIAL';
      cursor = Math.max(cursor, e);
      if (cursor >= dayEnd) break;
    }
    return cursor >= dayEnd ? 'FULL' : 'PARTIAL';
  };

  const isPastDate = (dateStr: string) => {
    const d = new Date(`${dateStr}T00:00:00`);
    return d.getTime() < todayStartMs;
  };

  const inRange = (dateStr: string) => (start && end ? dateStr >= start && dateStr <= end : false);

  const handleDayClick = (dateStr: string) => {
    const dayState = getDayBusyState(dateStr);
    if (dayState === 'FULL' || isPastDate(dateStr)) return; // полностью занято или в прошлом — не кликаем

    // 1) нет start и end → ставим старт
    if (!start && !end) {
      onChange({ start: dateStr, end: undefined });
      return;
    }

    // 2) есть start, нет end
    if (start && !end) {
      if (dateStr === start) {
        // вторая попытка по тому же дню → сброс
        onChange({});
        return;
      }

      if (dateStr > start) {
        // второй клик по более поздней дате → диапазон start..dateStr
        const s = start;
        const e = dateStr;
        onChange({ start: s, end: e });
        return;
      } else {
        // второй клик по более ранней дате → считаем это новым стартом
        onChange({ start: dateStr, end: undefined });
        return;
      }
    }

    // 3) есть и start, и end (уже выбран промежуток)
    // Любой клик после этого → сброс и новый старт
    onChange({ start: dateStr, end: undefined });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between mb-1">
        <button
          type="button"
          onClick={() => goMonth(-1)}
          className="h-8 w-8 rounded-full border flex items-center justify-center text-gray-600 hover:bg-gray-50"
        >
          ←
        </button>
        <div className="text-sm font-medium">
          {MONTHS_TITLE[curMonth]} {curYear}
        </div>
        <button
          type="button"
          onClick={() => goMonth(1)}
          className="h-8 w-8 rounded-full border flex items-center justify-center text-gray-600 hover:bg-gray-50"
        >
          →
        </button>
      </div>

      <div className="rounded-2xl border border-blue-200 bg-white px-4 py-3">
        <div className="grid grid-cols-7 text-center text-xs text-gray-500 mb-2">
          {WEEK_DAYS.map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2 text-sm">
          {cells.map((dateStr, idx) => {
            if (!dateStr) return <div key={idx} />;

            const dayNum = Number(dateStr.slice(8, 10));

            const dayState = getDayBusyState(dateStr);
            const busyDay = dayState === 'FULL';
            const partialDay = dayState === 'PARTIAL';
            const pastDay = isPastDate(dateStr);
            const selected =
              (start && !end && dateStr === start) ||
              (start && end && (dateStr === start || dateStr === end));
            const inRangeMid = inRange(dateStr) && !selected;

            // Визуально как в макете: квадратные кнопки, контур для свободных,
            // серый фон для занятых, заливка для выбранного диапазона.
            let cls =
              'h-10 flex items-center justify-center rounded-xl select-none transition border text-sm';

            if (busyDay || pastDay) {
              cls += ' bg-gray-200 text-gray-400 border-transparent cursor-not-allowed';
            } else if (selected) {
              cls += ' bg-blue-600 text-white border-blue-600 font-medium';
            } else if (inRangeMid) {
              cls += ' bg-blue-600 text-white border-blue-600';
            } else if (partialDay) {
              // день частично занят: выбирать можно, но подсветим мягко
              cls += ' bg-red-50 text-gray-900 border-red-200 hover:bg-red-100 cursor-pointer';
            } else {
              cls += ' bg-white text-gray-900 border-blue-200 hover:bg-blue-50 cursor-pointer';
            }

            return (
              <button
                key={dateStr}
                type="button"
                disabled={busyDay || pastDay}
                onClick={() => handleDayClick(dateStr)}
                className={cls}
              >
                {dayNum}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-center gap-6 mt-4 text-xs text-gray-500">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-gray-300" />
            <span>Занято</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full border border-blue-500 bg-white" />
            <span>Свободно</span>
          </div>
        </div>
      </div>
    </div>
  );
}
