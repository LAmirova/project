import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';

type Noti = {
  id: number | string;
  title?: string;
  text?: string;
  created_at?: string;
  read?: boolean;
  type?: string;
};

export default function Notifications() {
  const [items, setItems] = useState<Noti[]>([]);
  const since = useRef<string | null>(null);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const { data } = await api.get('/notifications', {
          params: since.current ? { since: since.current } : undefined,
        });
        const arr: Noti[] = Array.isArray(data) ? data : (data.items ?? []);
        if (!stop && arr.length) {
          setItems((prev) => [...arr, ...prev]);
          const last = arr[0]?.created_at || new Date().toISOString();
          since.current = last;
        }
      } catch {}
      if (!stop) setTimeout(tick, 15000);
    };
    tick();
    return () => {
      stop = true;
    };
  }, []);

  return (
    <div className="space-y-3">
      <h2 className="text-xl font-semibold">Уведомления</h2>
      {items.length === 0 && <div className="text-gray-600">Пока нет уведомлений</div>}
      {items.map((n) => (
        <div key={String(n.id)} className="card p-3 flex items-center justify-between">
          <div>
            <div className="font-medium">{n.title || n.type || 'Уведомление'}</div>
            <div className="text-sm text-gray-700">{n.text}</div>
            <div className="text-xs text-gray-500">{n.created_at}</div>
          </div>
          {!n.read && (
            <span className="text-xs bg-blue-600 text-white rounded-full px-2 py-1">новое</span>
          )}
        </div>
      ))}
    </div>
  );
}
