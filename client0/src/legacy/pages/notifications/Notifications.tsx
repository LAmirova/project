import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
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
  const [markingId, setMarkingId] = useState<string | number | null>(null);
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

  const markAsRead = async (id: string | number) => {
    setMarkingId(id);
    try {
      await api.post(`/notifications/${id}/read`);
      setItems(prev => prev.map(n => 
        n.id === id ? { ...n, read: true } : n
      ));
    } catch (e) {
      console.error('Failed to mark as read', e);
    } finally {
      setMarkingId(null);
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days === 0) {
      return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    } else if (days === 1) {
      return 'вчера';
    } else if (days < 7) {
      return `${days} дня назад`;
    } else {
      return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    }
  };

  const unreadCount = items.filter(n => !n.read).length;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-100">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Уведомления</h1>
          {unreadCount > 0 && (
            <p className="text-sm text-gray-400 mt-1">
              {unreadCount} непрочитанных
            </p>
          )}
        </div>
        {items.length > 0 && (
          <button
            onClick={() => {
              const unreadIds = items.filter(n => !n.read).map(n => n.id);
              unreadIds.forEach(id => markAsRead(id));
            }}
            className="text-sm text-[#6959FD] hover:text-[#4B3DB0] transition"
          >
            Прочитать всё
          </button>
        )}
      </div>

      {/* List */}
      <AnimatePresence mode="popLayout">
        {items.length === 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="text-center py-16"
          >
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-50 flex items-center justify-center">
              <svg className="w-8 h-8 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            </div>
            <p className="text-gray-400">Нет уведомлений</p>
            <p className="text-sm text-gray-300 mt-1">Здесь будут появляться важные события</p>
          </motion.div>
        )}

        <div className="space-y-2">
          {items.map((n, idx) => (
            <motion.div
              key={String(n.id)}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: -100 }}
              transition={{ delay: idx * 0.03 }}
              className={`
                group relative bg-white rounded-xl transition-all duration-200
                ${!n.read ? 'shadow-sm border-l-4 border-l-[#6959FD]' : 'border border-gray-100'}
              `}
              style={{ borderLeftWidth: !n.read ? '4px' : '1px' }}
            >
              <div className="p-4 pr-12">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <h3 className={`text-sm font-medium ${!n.read ? 'text-gray-900' : 'text-gray-600'}`}>
                      {n.title || n.type || 'Уведомление'}
                    </h3>
                    {n.text && (
                      <p className="text-sm text-gray-500 mt-1 leading-relaxed">
                        {n.text}
                      </p>
                    )}
                    <p className="text-xs text-gray-400 mt-2">
                      {formatDate(n.created_at)}
                    </p>
                  </div>
                  
                  {!n.read && (
                    <button
                      onClick={() => markAsRead(n.id)}
                      disabled={markingId === n.id}
                      className="shrink-0 w-8 h-8 rounded-full bg-gray-50 text-gray-400 hover:bg-[#6959FD] hover:text-white flex items-center justify-center transition-all disabled:opacity-50"
                    >
                      {markingId === n.id ? (
                        <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </AnimatePresence>
    </div>
  );
}