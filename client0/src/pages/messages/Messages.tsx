import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import ThreadList from '../../components/chat/ThreadList';
import MessageList from '../../components/chat/MessageList';
import DealFsmSidebar from '../../components/deals/DealFsmSidebar';
import { subscribeNotifications, type NotificationEvent } from '../../lib/socket';

/* ---------- Типы под актуальные ручки ---------- */
type Chat = {
  id: number;
  item_id?: number | null;
  item_title?: string | null;
  item_cover_path?: string | null;

  // Старое поле (как сейчас приходит)
  companion_name?: string | null;

  // Новые поля (как будет приходить после правок бэка)
  companion_user_id?: number | null;
  companion_avatar_path?: string | null;

  last_message?: { content?: string | null; sent_at?: string | null } | null;
  unread_count?: number;
  has_deal_updates?: boolean;

  activity_at?: string | null;
};

type Message = {
  id: number;
  content: string;
  sent_at: string; // ISO
  sender_id: number;
};

function useDebounce<T>(v: T, delay = 300) {
  const [x, setX] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setX(v), delay);
    return () => clearTimeout(t);
  }, [v, delay]);
  return x;
}

/* ---------- Нормализация имени собеседника ---------- */
function normalizeName(name?: string | null): string | null {
  const raw = (name || '').trim();
  if (!raw) return null;

  return raw
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
}

function toFirstPatronymic(name?: string | null): string | null {
  const raw = (name || '').trim();
  if (!raw) return null;
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]} ${parts[1]}`;
  return parts[0] || null;
}

function extractMessageTextAndTime(evt: any): {
  text: string | null;
  sentAt: string | null;
} {
  // message может быть строкой или объектом
  const m = evt?.message ?? evt?.last_message ?? evt?.content ?? null;

  if (typeof m === 'string') {
    return {
      text: m,
      sentAt: evt?.sent_at ?? null,
    };
  }

  if (m && typeof m === 'object') {
    return {
      text: m.content ?? m.text ?? m.body ?? m.message ?? null,
      sentAt: m.sent_at ?? m.created_at ?? evt?.sent_at ?? null,
    };
  }

  return { text: null, sentAt: evt?.sent_at ?? null };
}

function fileUrl(path?: string | null): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith('/')) return path;
  return `/${path}`;
}

function initialsFromName(name?: string | null): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] || '?';
  const b = parts[1]?.[0] || '';
  return (a + b).toUpperCase();
}

function activityTs(chat: Chat): number {
  const iso = chat.activity_at || chat.last_message?.sent_at || null;
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

const getChatTitle = (chat: Chat | null): string => {
  if (!chat) return 'Без имени';
  const normalized = normalizeName(chat.companion_name);
  const firstPatronymic = toFirstPatronymic(normalized);
  return firstPatronymic || normalized || 'Без имени';
};

/* ---------- Страница ---------- */
export default function MessagesPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();

  const [threads, setThreads] = useState<Chat[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [search, setSearch] = useState('');
  const s = useDebounce(search, 300);

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const activeId = Number(params.get('id') || 0) || null;
  const initialDealId = Number(params.get('deal') || 0) || null;

  const activeIdRef = useRef<number | null>(activeId);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  const active = useMemo(() => threads.find((t) => t.id === activeId) || null, [threads, activeId]);

  // Когда пользователь открывает диалог — локально сбрасываем индикаторы "непрочитано" и "изменения по сделке"
  useEffect(() => {
    if (!activeId) return;
    setThreads((prev) =>
      prev.map((t) => (t.id === activeId ? { ...t, unread_count: 0, has_deal_updates: false } : t)),
    );
  }, [activeId]);

  // автоскролл вниз
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const scrollToBottom = () =>
    bottomRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
    });

  /* ---------- Загрузка диалогов ---------- */
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingThreads(true);
        const { data } = await api.get('/chats');
        if (!mounted) return;

        const raw: Chat[] = Array.isArray(data) ? data : (data?.items ?? []);

        const normalized = raw.map((c) => ({
          ...c,
          companion_name:
            normalizeName((c as any).companion_name) ?? (c as any).companion_name ?? null,
          // новые поля с бэка (если уже есть)
          companion_user_id: (c as any).companion_user_id ?? null,
          companion_avatar_path: (c as any).companion_avatar_path ?? null,
          activity_at: c.last_message?.sent_at ?? (c as any)?.updated_at ?? null,
        }));

        normalized.sort((a, b) => activityTs(b) - activityTs(a));
        setThreads(normalized);
      } catch {
        if (mounted) setThreads([]);
      } finally {
        if (mounted) setLoadingThreads(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  /* ---------- Загрузка сообщений активного чата ---------- */
  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    let mounted = true;
    (async () => {
      try {
        setLoadingMsgs(true);
        const { data } = await api.get(`/chats/${activeId}/messages`, {
          params: { limit: 300, offset: 0 },
        });
        if (!mounted) return;
        setMessages(Array.isArray(data) ? data : (data?.items ?? []));
        setTimeout(scrollToBottom, 50);
      } catch {
        if (mounted) setMessages([]);
      } finally {
        if (mounted) setLoadingMsgs(false);
      }
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  /* ---------- Поднятие чатов при новых сообщениях/изменениях (socket) ---------- */
  useEffect(() => {
    const unsub = subscribeNotifications((evt: NotificationEvent) => {
      const chatId = Number((evt as any)?.chat_id || 0) || null;
      if (!chatId) return;

      const nowIso = new Date().toISOString();
      const { text, sentAt } = extractMessageTextAndTime(evt);
      const maybeSentAt = sentAt ?? nowIso;

      setThreads((prev) => {
        const idx = prev.findIndex((t) => t.id === chatId);
        if (idx === -1) return prev;

        const next = [...prev];
        const cur = next[idx];
        const type = String((evt as any)?.type || '');
        const isDealEvent =
          Boolean((evt as any)?.deal_id) || /deal|settlement|offer|signature|booking/i.test(type);

        const isMessageEvent = !isDealEvent && (text != null || /message|chat/i.test(type));

        const isActiveChat = activeIdRef.current === chatId;

        const updated: Chat = {
          ...cur,
          activity_at: maybeSentAt,
          last_message: text != null ? { content: text, sent_at: maybeSentAt } : cur.last_message,

          // локальные индикаторы (не зависят от бэка)
          unread_count: isActiveChat
            ? 0
            : isMessageEvent
              ? (cur.unread_count ?? 0) + 1
              : (cur.unread_count ?? 0),

          has_deal_updates: isActiveChat
            ? false
            : isDealEvent
              ? true
              : Boolean((cur as any).has_deal_updates),
        };

        next.splice(idx, 1);
        next.unshift(updated);
        return next;
      });
    });

    return () => {
      unsub?.();
    };
  }, []);

  /* ---------- Лёгкий автопуллинг (каждые 5с) для активного чата ---------- */
  useEffect(() => {
    if (!activeId) return;
    const t = setInterval(async () => {
      try {
        const { data } = await api.get(`/chats/${activeId}/messages`, {
          params: { limit: 300, offset: 0 },
        });
        const arr: Message[] = Array.isArray(data) ? data : (data?.items ?? []);
        setMessages(arr);
      } catch {
        // ignore
      }
    }, 5000);
    return () => clearInterval(t);
  }, [activeId]);

  /* ---------- Отправка сообщения ---------- */
  const send = async () => {
    setErr(null);
    const content = text.trim();
    if (!content || !activeId || sending) return;
    try {
      setSending(true);
      const { data } = await api.post(`/chats/${activeId}/messages`, { content });
      setText('');
      setMessages((prev) => [...prev, data]);

      // поднимаем чат наверх и обновляем превью
      setThreads((prev) => {
        const idx = prev.findIndex((t) => t.id === activeId);
        if (idx === -1) return prev;

        const next = [...prev];
        const cur = next[idx];
        const updated: Chat = {
          ...cur,
          activity_at: data?.sent_at ?? new Date().toISOString(),
          last_message: {
            content: data?.content ?? content,
            sent_at: data?.sent_at ?? new Date().toISOString(),
          },
        };

        next.splice(idx, 1);
        next.unshift(updated);
        return next;
      });

      setTimeout(scrollToBottom, 10);
    } catch (e: any) {
      setErr(e?.response?.data?.detail || e?.message || 'Не удалось отправить');
    } finally {
      setSending(false);
    }
  };

  const onEnter = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      send();
    }
  };

  /* ---------- Выбор треда ---------- */
  const onPick = (c: Chat | null) => {
    const sp = new URLSearchParams(params);
    if (c?.id) sp.set('id', String(c.id));
    else sp.delete('id');
    sp.delete('deal');
    setParams(sp, { replace: true });
  };

  /* ---------- Фильтр тредов ---------- */
  const filteredThreads = useMemo(() => {
    if (!s.trim()) return threads;
    const p = s.toLowerCase();
    return threads.filter(
      (t) =>
        (t.companion_name || '').toLowerCase().includes(p) ||
        (t.item_title || '').toLowerCase().includes(p) ||
        (t.last_message?.content || '').toLowerCase().includes(p),
    );
  }, [threads, s]);

  const filteredThreadsSorted = useMemo(() => {
    const arr = [...filteredThreads];
    arr.sort((a, b) => activityTs(b) - activityTs(a));
    return arr;
  }, [filteredThreads]);

  /* ---------- Разметка ---------- */
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-[calc(100vh-140px)]">
      {/* Левая колонка — Диалоги */}
      <div className="order-1 lg:order-none col-span-1 lg:col-span-3 bg-white rounded-2xl border flex flex-col overflow-hidden">
        <div className="p-3 border-b">
          <div className="font-medium">Диалоги</div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по имени, объявлению или сообщению…"
            className="input w-full mt-2"
          />
        </div>

        <div className="flex-1 overflow-auto">
          {loadingThreads ? (
            <div className="p-3 space-y-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="animate-pulse h-10 bg-gray-100 rounded-lg" />
              ))}
            </div>
          ) : (
            <ThreadList
              threads={filteredThreadsSorted}
              activeId={active?.id ?? null}
              onPick={onPick}
            />
          )}
        </div>
      </div>

      {/* Центральная колонка — Сообщения */}
      <div className="order-2 lg:order-none col-span-1 lg:col-span-5 bg-white rounded-2xl border flex flex-col overflow-hidden">
        {/* Заголовок чата */}
        <div className="p-3 border-b flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            {/* Аватар + кликабельное имя/отчество */}
            {active ? (
              active.companion_user_id ? (
                <Link
                  to={`/users/${active.companion_user_id}`}
                  className="w-10 h-10 rounded-full bg-gray-200 overflow-hidden grid place-items-center shrink-0 hover:shadow-sm transition"
                  aria-label="Открыть профиль пользователя"
                  title="Открыть профиль"
                >
                  {active.companion_avatar_path ? (
                    <img
                      src={fileUrl(active.companion_avatar_path)}
                      alt={getChatTitle(active)}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="text-xs font-semibold text-gray-700">
                      {initialsFromName(getChatTitle(active))}
                    </span>
                  )}
                </Link>
              ) : (
                <div className="w-10 h-10 rounded-full bg-gray-200 overflow-hidden grid place-items-center shrink-0">
                  <span className="text-xs font-semibold text-gray-700">
                    {initialsFromName(getChatTitle(active))}
                  </span>
                </div>
              )
            ) : (
              <div className="w-10 h-10 rounded-full bg-gray-100 shrink-0" />
            )}

            <div className="min-w-0">
              <div className="font-medium truncate">
                {active ? (
                  active.companion_user_id ? (
                    <Link to={`/users/${active.companion_user_id}`} className="hover:underline">
                      {getChatTitle(active)}
                    </Link>
                  ) : (
                    getChatTitle(active)
                  )
                ) : (
                  'Выберите диалог'
                )}
              </div>

              {active?.item_title && (
                <div className="text-xs text-gray-500 truncate">{active.item_title}</div>
              )}

              {!!active?.item_id && (
                <Link
                  to={`/items/${active.item_id}`}
                  className="text-xs text-gray-500 hover:underline"
                >
                  Открыть объявление →
                </Link>
              )}
            </div>
          </div>

          {active && <div className="flex items-center gap-2">{/* actions */}</div>}
        </div>

        {/* Лента сообщений */}
        <div className="flex-1 overflow-auto">
          {active ? (
            loadingMsgs ? (
              <div className="p-4 space-y-3">
                {[...Array(8)].map((_, i) => (
                  <div key={i} className="animate-pulse h-6 bg-gray-100 rounded-lg w-2/3" />
                ))}
              </div>
            ) : (
              <MessageList meId={user?.id ?? 0} messages={messages} />
            )
          ) : (
            <div className="h-full grid place-items-center text-gray-500">Выберите чат</div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Инпут отправки */}
        <div className="p-3 border-t">
          {err && (
            <div className="mb-2 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              {err}
            </div>
          )}
          <div className="flex gap-2">
            <textarea
              className="input flex-1 resize-none h-12"
              placeholder={active ? 'Напишите сообщение…' : 'Сначала выберите чат'}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onEnter}
              disabled={!active || sending}
            />
            <button className="btn" onClick={send} disabled={!active || !text.trim() || sending}>
              {sending ? 'Отправка…' : 'Отправить'}
            </button>
          </div>
          <div className="mt-1 text-xs text-gray-500">Нажмите Ctrl/⌘ + Enter для отправки</div>
        </div>
      </div>

      {/* Правая колонка — Сделка по активному чату */}
      <div className="order-3 lg:order-none col-span-1 lg:col-span-4 bg-white rounded-2xl border overflow-hidden">
        <DealFsmSidebar chatId={active?.id ?? null} initialDealId={initialDealId} />
      </div>
    </div>
  );
}
