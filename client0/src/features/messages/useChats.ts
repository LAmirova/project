import * as React from 'react';
import { listChats, type ChatThread } from '@/api/chats';

export function useChats() {
  const [threads, setThreads] = React.useState<ChatThread[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listChats();
      setThreads(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e?.message ? String(e.message) : 'Ошибка загрузки');
      setThreads([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    reload();
  }, [reload]);

  return { threads, loading, error, reload };
}
