import { useMemo, useState } from 'react';

type BusyRange = { from: string; to: string }; // YYYY-MM-DD inclusive

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

export default function AvailabilityCalendar({ busy = [] }: { busy: BusyRange[] }) {
  const now = new Date();
  const [y, setY] = useState(now.getFullYear());
  const [m, setM] = useState(now.getMonth());

  const busySet = useMemo(() => {
    const s = new Set<string>();
    busy.forEach((b) => {
      const d1 = new Date(b.from + 'T00:00:00');
      const d2 = new Date(b.to + 'T00:00:00');
      for (let d = new Date(d1); d <= d2; d.setDate(d.getDate() + 1)) {
        s.add(d.toISOString().slice(0, 10));
      }
    });
    return s;
  }, [busy]);

  const days = useMemo(() => {
    const n = daysInMonth(y, m);
    return Array.from({ length: n }, (_, i) => {
      const date = new Date(y, m, i + 1);
      const iso = date.toISOString().slice(0, 10);
      const isBusy = busySet.has(iso);
      return { day: i + 1, iso, isBusy };
    });
  }, [y, m, busySet]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <button
          className="px-2 py-1 rounded hover:bg-gray-100"
          onClick={() => setM((mm) => (mm === 0 ? (setY(y - 1), 11) : mm - 1))}
        >
          ←
        </button>
        <div className="font-medium">
          {new Date(y, m, 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}
        </div>
        <button
          className="px-2 py-1 rounded hover:bg-gray-100"
          onClick={() => setM((mm) => (mm === 11 ? (setY(y + 1), 0) : mm + 1))}
        >
          →
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
          <div key={d} className="text-xs text-gray-500">
            {d}
          </div>
        ))}
        {Array((new Date(y, m, 1).getDay() || 7) - 1)
          .fill(0)
          .map((_, i) => (
            <div key={'sp' + i}></div>
          ))}
        {days.map((d) => (
          <div
            key={d.iso}
            className={`py-1 rounded-lg text-sm ${
              d.isBusy ? 'bg-red-100 text-red-700' : 'bg-green-50 text-green-700'
            }`}
          >
            {d.day}
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3 text-xs text-gray-600">
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-green-50 border" />
          свободно
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-red-100 border border-red-200" />
          занято
        </span>
      </div>
    </div>
  );
}
