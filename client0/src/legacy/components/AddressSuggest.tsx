// src/components/AddressSuggest.tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';

type SuggestItem = { text: string; subtitle?: string };
type Resolved = { address: string; latitude: number; longitude: number; city?: string };

type Props = {
  value: string;
  onChange: (v: string) => void;
  onResolved?: (r: Resolved) => void;
  placeholder?: string;
  minLength?: number;
  debounceMs?: number;
};

export default function AddressSuggest({
  value,
  onChange,
  onResolved,
  placeholder = 'Адрес',
  minLength = 3,
  debounceMs = 250,
}: Props) {
  const [items, setItems] = useState<SuggestItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), debounceMs);
    return () => clearTimeout(t);
  }, [value, debounceMs]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target as any)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const q = useMemo(() => (debounced || '').trim(), [debounced]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setErr(null);

      if (q.length < minLength) {
        setItems([]);
        setOpen(false);
        return;
      }

      setLoading(true);
      try {
        const { data } = await api.get<{ items: SuggestItem[] }>('/maps/suggest', {
          params: { q },
        });
        if (cancelled) return;
        const arr = Array.isArray((data as any)?.items) ? (data as any).items : [];
        setItems(arr);
        setOpen(true);
      } catch (e: any) {
        if (cancelled) return;
        setItems([]);
        setOpen(true);
        setErr(e?.message || 'Не удалось получить подсказки');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [q, minLength]);

  const pick = async (it: SuggestItem) => {
    onChange(it.text);
    setOpen(false);

    if (!onResolved) return;

    try {
      const { data } = await api.get<Resolved>('/maps/resolve', { params: { q: it.text } });
      onResolved(data);
    } catch {
      // resolve is best-effort
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <input
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        onFocus={() => items.length && setOpen(true)}
      />

      {open && (
        <div className="card absolute left-0 right-0 mt-2 p-2 max-h-64 overflow-auto z-20">
          {loading && <div className="text-sm text-gray-600 px-2 py-2">Поиск…</div>}
          {!loading && err && <div className="text-sm text-red-600 px-2 py-2">{err}</div>}
          {!loading && !err && items.length === 0 && (
            <div className="text-sm text-gray-600 px-2 py-2">Ничего не найдено</div>
          )}

          {!loading &&
            items.map((it, idx) => (
              <button
                key={idx}
                type="button"
                className="w-full text-left rounded-xl px-3 py-3 hover:bg-gray-50 min-h-[44px]"
                onClick={() => pick(it)}
              >
                <div className="text-sm font-medium">{it.text}</div>
                {it.subtitle && <div className="text-xs text-gray-600">{it.subtitle}</div>}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
