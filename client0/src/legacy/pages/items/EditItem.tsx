import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, fileUrl } from '../../lib/api';
import type { Item } from '../../lib/types';

export default function EditItem() {
  const { id } = useParams();
  const nav = useNavigate();
  const [item, setItem] = useState<Item | null>(null);

  const [uploadType, setUploadType] = useState<'CARD' | 'DETAIL'>('CARD');
  const [makeMain, setMakeMain] = useState(false); // только для CARD при загрузке

  // Ручная недоступность (блокировки владельца)
  const [blocks, setBlocks] = useState<any[]>([]);
  const [blockedFrom, setBlockedFrom] = useState('');
  const [blockedTo, setBlockedTo] = useState('');
  const [blockReason, setBlockReason] = useState('');

  useEffect(() => {
    const fetchItem = async () => {
      const { data } = await api.get(`/items/${id}`);
      setItem(data);
      try {
        const r = await api.get(`/items/${id}/unavailability`);
        setBlocks(r.data || []);
      } catch {
        // если нет прав или ручки ещё нет — молча игнорируем
        setBlocks([]);
      }
    };
    fetchItem().catch(console.error);
  }, [id]);

  const save = async () => {
    try {
      const payload: any = {
        title: item?.title,
        description: item?.description,
        address: item?.address,
        price_day: item?.price_day,
        price_hour: item?.price_hour,
        price_month: item?.price_month,
      };
      await api.put(`/items/${id}`, payload);
      nav(`/items/${id}`);
    } catch (e: any) {
      alert(e?.response?.data?.detail || e?.response?.data?.message || 'Не удалось сохранить');
    }
  };

  const refresh = async () => {
    const { data } = await api.get(`/items/${id}`);
    setItem(data);
    try {
      const r = await api.get(`/items/${id}/unavailability`);
      setBlocks(r.data || []);
    } catch {
      setBlocks([]);
    }
  };

  if (!item) return <div>Загрузка...</div>;

  return (
    <div className="max-w-2xl mx-auto card p-6 space-y-3">
      <h2 className="text-xl font-semibold">Редактирование</h2>

      <div>
        <label className="block text-sm mb-1">Заголовок</label>
        <input
          className="input"
          value={item.title}
          onChange={(e) => setItem({ ...item!, title: e.target.value })}
        />
      </div>

      <div>
        <label className="block text-sm mb-1">Описание</label>
        <textarea
          className="input h-32"
          value={item.description ?? ''}
          onChange={(e) => setItem({ ...item!, description: e.target.value })}
        />
      </div>

      <div>
        <label className="block text-sm mb-1">Адрес</label>
        <input
          className="input"
          value={item.address}
          onChange={(e) => setItem({ ...item!, address: e.target.value })}
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-sm mb-1">Цена/день</label>
          <input
            className="input"
            type="number"
            value={item.price_day ?? 0}
            onChange={(e) => setItem({ ...item!, price_day: Number(e.target.value) })}
          />
        </div>
        <div>
          <label className="block text-sm mb-1">Цена/час</label>
          <input
            className="input"
            type="number"
            value={item.price_hour ?? 0}
            onChange={(e) => setItem({ ...item!, price_hour: Number(e.target.value) })}
          />
        </div>
        <div>
          <label className="block text-sm mb-1">Цена/месяц</label>
          <input
            className="input"
            type="number"
            value={item.price_month ?? 0}
            onChange={(e) => setItem({ ...item!, price_month: Number(e.target.value) })}
          />
        </div>
      </div>

      {/* Фотографии */}
      <div className="pt-4 border-t space-y-3">
        <div className="font-medium">Фотографии</div>

        <div className="grid grid-cols-3 gap-2">
          {item.photos?.map((p: any) => (
            <div key={p.id} className="relative">
              <img src={fileUrl(p.path)} className="w-full h-28 object-cover rounded-lg" />
              {p.is_main && (
                <span className="absolute left-2 top-2 text-xs bg-green-600 text-white rounded-full px-2 py-0.5">
                  главное
                </span>
              )}
              <div className="absolute top-1 right-1 flex gap-1">
                <button
                  type="button"
                  className="btn bg-white text-gray-900 border"
                  onClick={async () => {
                    try {
                      await api.delete(`/items/${id}/photos/${p.id}`);
                      await refresh();
                    } catch {
                      alert('Не удалось удалить');
                    }
                  }}
                >
                  Удалить
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="grid md:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-sm mb-1">Тип фото для загрузки</label>
            <select
              className="input"
              value={uploadType}
              onChange={(e) => setUploadType(e.target.value as any)}
            >
              <option value="CARD">Карточка (до 5)</option>
              <option value="DETAIL">Детали (до 8)</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="makeMain"
              type="checkbox"
              disabled={uploadType !== 'CARD'}
              checked={makeMain}
              onChange={(e) => setMakeMain(e.target.checked)}
            />
            <label htmlFor="makeMain" className="text-sm">
              Сделать главным (только для CARD)
            </label>
          </div>
          <div>
            <label className="block text-sm mb-1">Добавить фото</label>
            <input
              className="input"
              type="file"
              multiple
              accept="image/*"
              onChange={async (e) => {
                const files = e.target.files;
                if (!files || !files.length) return;
                try {
                  // эндпоинт принимает ОДИН файл за раз: file + type + is_main
                  for (const f of Array.from(files)) {
                    const form = new FormData();
                    form.append('file', f);
                    form.append('type', uploadType); // 'CARD' | 'DETAIL'
                    form.append('is_main', String(makeMain && uploadType === 'CARD'));
                    await api.post(`/items/${id}/photos`, form, {
                      headers: { 'Content-Type': 'multipart/form-data' },
                    });
                  }
                  await refresh();
                } catch {
                  alert('Не удалось загрузить фото');
                } finally {
                  // сбросим чекбокс "главное", чтобы случайно не пометить следующее
                  setMakeMain(false);
                  if (e.currentTarget) e.currentTarget.value = '';
                }
              }}
            />
          </div>
        </div>
      </div>

      {/* Недоступность для аренды (владелец) */}
      <div className="pt-4 border-t space-y-3">
        <div className="font-medium">Недоступность для аренды</div>

        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm mb-1">С</label>
            <input
              className="input"
              type="datetime-local"
              value={blockedFrom}
              onChange={(e) => setBlockedFrom(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm mb-1">По</label>
            <input
              className="input"
              type="datetime-local"
              value={blockedTo}
              onChange={(e) => setBlockedTo(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="block text-sm mb-1">Причина (опционально)</label>
          <input
            className="input"
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            placeholder="Например: нужен самому"
          />
        </div>

        <button
          type="button"
          className="btn"
          onClick={async () => {
            if (!blockedFrom || !blockedTo) {
              alert('Укажите даты/время С и По');
              return;
            }
            try {
              await api.post(`/items/${id}/unavailability`, {
                blocked_from: blockedFrom,
                blocked_to: blockedTo,
                reason: blockReason || null,
              });
              setBlockedFrom('');
              setBlockedTo('');
              setBlockReason('');
              await refresh();
            } catch (e: any) {
              alert(
                e?.response?.data?.detail ||
                  e?.response?.data?.message ||
                  'Не удалось добавить блокировку',
              );
            }
          }}
        >
          Добавить блокировку
        </button>

        <div className="space-y-2">
          {blocks.length === 0 ? (
            <div className="text-sm opacity-70">Блокировок нет</div>
          ) : (
            blocks.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 border rounded-lg p-3"
              >
                <div className="text-sm">
                  <div>
                    <span className="font-medium">С:</span>{' '}
                    {new Date(b.blocked_from).toLocaleString()}
                  </div>
                  <div>
                    <span className="font-medium">По:</span>{' '}
                    {new Date(b.blocked_to).toLocaleString()}
                  </div>
                  {b.reason ? <div className="opacity-80">Причина: {b.reason}</div> : null}
                </div>
                <button
                  type="button"
                  className="btn bg-white text-gray-900 border"
                  onClick={async () => {
                    try {
                      await api.delete(`/items/${id}/unavailability/${b.id}`);
                      await refresh();
                    } catch {
                      alert('Не удалось удалить блокировку');
                    }
                  }}
                >
                  Удалить
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <button className="btn" onClick={save}>
        Сохранить
      </button>
    </div>
  );
}
