import * as React from 'react';
import { listMessages, sendMessage, type ChatMessage } from '@/api/chats';

export function useChatMessages(chatId?: number) {
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sending, setSending] = React.useState(false);
  const [sendError, setSendError] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    if (!chatId) {
      setMessages([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await listMessages(chatId, { limit: 50, offset: 0 });
      setMessages(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e?.message ? String(e.message) : 'Ошибка загрузки');
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [chatId]);

  React.useEffect(() => {
    reload();
  }, [reload]);

  const send = React.useCallback(
    async (text: string) => {
      if (!chatId) return;
      const trimmed = text.trim();
      if (!trimmed) return;

      setSending(true);
      setSendError(null);
      try {
        const msg = await sendMessage(chatId, { text: trimmed });
        setMessages((prev) => [...prev, msg]);
      } catch (e: any) {
        setSendError(e?.message ? String(e.message) : 'Не удалось отправить');
        throw e;
      } finally {
        setSending(false);
      }
    },
    [chatId],
  );

  return { messages, loading, error, reload, send, sending, sendError };
}
