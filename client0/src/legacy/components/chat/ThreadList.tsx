// client/src/components/chat/ThreadList.tsx
import { useMemo, useState } from 'react';

export type Chat = {
  id: number;

  // Имя собеседника (с бэка уже должно приходить Имя+Отчество)
  companion_name?: string | null;

  // Заголовок объявления
  item_title?: string | null;

  // Путь к обложке объявления (главное маленькое фото)
  item_cover_path?: string | null;

  last_message?: { content?: string | null; sent_at?: string | null } | null;

  // локальные индикаторы (фронт): непрочитанные сообщения и обновления по сделке
  unread_count?: number;
  has_deal_updates?: boolean;
};

function timeShort(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// На всякий случай режем до "Имя Отчество", если бэк вдруг прислал больше
function toFirstPatronymic(name?: string | null): string {
  const raw = (name || '').trim();
  if (!raw) return '';
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]} ${parts[1]}`;
  return parts[0] || '';
}

const getChatTitle = (chat: Chat): string => {
  const name = toFirstPatronymic(chat.companion_name);
  return name || 'Без имени';
};

function fileUrl(path?: string | null): string {
  if (!path) return '';
  // если уже абсолютный URL
  if (/^https?:\/\//i.test(path)) return path;
  // если путь уже начинается с /
  if (path.startsWith('/')) return path;
  // иначе — нормализуем
  return `/${path}`;
}

export default function ThreadList({
  threads,
  activeId,
  onPick,
}: {
  threads: Chat[];
  activeId?: number | null;
  onPick: (c: Chat) => void;
}) {
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    return !s
      ? threads
      : threads.filter((t) => {
          return (
            (t.companion_name || '').toLowerCase().includes(s) ||
            (t.item_title || '').toLowerCase().includes(s) ||
            String(t.id).includes(s)
          );
        });
  }, [q, threads]);

  return (
    <div className="flex-1 flex flex-col">
      <div className="p-2">
        <input
          className="input w-full"
          placeholder="Поиск…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="flex-1 overflow-auto">
        {filtered.map((t) => {
          const last = t.last_message || undefined;
          const active = t.id === activeId;
          const title = getChatTitle(t);

          const cover = t.item_cover_path ? fileUrl(t.item_cover_path) : '';
          const badgeLetter = (title || '?').slice(0, 1);

          return (
            <button
              key={t.id}
              onClick={() => onPick(t)}
              className={`w-full text-left px-3 py-2 flex items-center gap-3 hover:bg-gray-50 ${
                active ? 'bg-blue-50' : ''
              }`}
            >
              {/* Мини-фото товара (если есть), иначе буква */}
              <div className="w-12 h-12 rounded-xl bg-gray-200 shrink-0 overflow-hidden grid place-items-center">
                {cover ? (
                  <img
                    src={cover}
                    alt={t.item_title || 'cover'}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span className="text-sm font-semibold">{badgeLetter}</span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                {/* Строка 1: Имя+Отчество + время */}
                <div className="flex items-center gap-2">
                  <div className="font-medium truncate">{title}</div>
                  <div className="ml-auto flex items-center gap-2 text-xs text-gray-500">
                    {timeShort(last?.sent_at || undefined)}
                    {(t.unread_count ?? 0) > 0 && (
                      <span
                        className="inline-block w-2 h-2 rounded-full bg-blue-600"
                        title="Есть непрочитанные сообщения"
                      />
                    )}
                    {t.has_deal_updates && (
                      <span
                        className="inline-block w-2 h-2 rounded-full bg-green-600"
                        title="Есть изменения по сделке"
                      />
                    )}
                  </div>
                </div>

                {/* Строка 2: Название товара */}
                <div className="text-xs text-gray-600 truncate">
                  {t.item_title || 'Без названия'}
                </div>

                {/* Строка 3: Последнее сообщение */}
                <div className="text-xs text-gray-500 truncate">{last?.content}</div>
              </div>
            </button>
          );
        })}

        {!filtered.length && <div className="p-3 text-sm text-gray-500">Нет диалогов</div>}
      </div>
    </div>
  );
}
