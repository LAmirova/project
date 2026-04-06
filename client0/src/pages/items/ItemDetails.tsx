// src/pages/items/ItemDetails.tsx
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, createDeal } from '../../lib/api';
import type { Item } from '../../lib/types';
import { loadBusy } from '../../lib/availability';
import { addFavorite, removeFavorite, getFavorites } from '../../lib/favorites';
import RentModal, { TariffType } from '../../components/RentModal';
import ImageCarousel from '../../components/ImageCarousel';
import { PageMeta } from '../../lib/seo';

export default function ItemDetails() {
  const { id } = useParams();
  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ from: string; to: string }[]>([]);
  const [isFav, setFav] = useState(false);
  const nav = useNavigate();

  useEffect(() => {
    const fetchItem = async () => {
      if (!id) {
        setItem(null);
        setError('Некорректный идентификатор объявления');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const { data } = await api.get(`/items/${id}`);
        setItem(data);

        try {
          setBusy(await loadBusy(Number(id)));
        } catch {
          // игнорируем ошибки загрузки занятости
        }

        try {
          const favs = await getFavorites();
          setFav(favs.includes(Number(id)));
        } catch {
          // игнорируем ошибки избранного
        }
      } catch (e: any) {
        // показываем понятную ошибку, чтобы страница не зависала на "Загрузка…"
        setItem(null);
        setError(e?.response?.data?.detail || e?.message || 'Не удалось загрузить объявление');
      } finally {
        setLoading(false);
      }
    };
    fetchItem().catch((e) => {
      console.error(e);
      setError('Не удалось загрузить объявление');
      setLoading(false);
    });
  }, [id]);

  const toggleFav = async () => {
    if (!id) return;
    const iid = Number(id);
    try {
      if (isFav) {
        await removeFavorite(iid);
        setFav(false);
      } else {
        await addFavorite(iid);
        setFav(true);
      }
    } catch (e: any) {
      alert(e?.message || 'Не удалось изменить избранное');
    }
  };

  if (loading) {
    return (
      <div className="min-h-app p-safe flex items-center justify-center">
        <div className="text-gray-600">Загрузка…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-app p-safe flex items-center justify-center">
        <div className="card p-6 w-full max-w-md space-y-3 text-center">
          <div className="text-lg font-semibold">Не удалось загрузить товар</div>
          <div className="text-sm text-gray-600">{error}</div>
          <button className="btn" onClick={() => window.location.reload()}>
            Повторить
          </button>
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="min-h-app p-safe flex items-center justify-center">
        <div className="card p-6 w-full max-w-md space-y-3 text-center">
          <div className="text-lg font-semibold">Товар не найден</div>
          <div className="text-sm text-gray-600">Возможно, он был удалён или скрыт.</div>
          <button className="btn" onClick={() => nav('/items')}>
            В каталог
          </button>
        </div>
      </div>
    );
  }

  const lat = Number((item as any).latitude);
  const lon = Number((item as any).longitude);
  const hasCoords = isFinite(lat) && isFinite(lon);

  const depositAmount = Number((item as any).deposit_amount ?? (item as any).depositAmount);
  const hasDepositAmount = isFinite(depositAmount) && depositAmount > 0;

  // ВАЖНО: iframe Яндекс.Карт, центрированный по координатам товара.
  // Это убирает верхнюю плашку, потому что мы больше не используем Map.tsx,
  // который подтягивает геолокацию пользователя.
  const yandexMapWidgetSrc = hasCoords
    ? `https://yandex.ru/map-widget/v1/?ll=${encodeURIComponent(
        `${lon},${lat}`,
      )}&z=14&pt=${encodeURIComponent(`${lon},${lat},pm2rdm`)}`
    : '';

  const yandexMapOpenSrc = hasCoords
    ? `https://yandex.ru/maps/?ll=${encodeURIComponent(
        `${lon},${lat}`,
      )}&z=14&pt=${encodeURIComponent(`${lon},${lat},pm2rdm`)}`
    : '';

  return (
    <>
      <PageMeta title={`${item?.title || 'Объявление'} — АрендаСити`} />

      {/* Двухколоночный лейаут как в Figma (UX), без смены цветов проекта */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-6">
        {/* Левая колонка */}
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-2xl font-semibold leading-tight">{item.title}</h1>
            <button
              className={`btn whitespace-nowrap ${isFav ? 'bg-white text-gray-900 border' : ''}`}
              onClick={toggleFav}
            >
              {isFav ? 'В избранном' : 'В избранное'}
            </button>
          </div>

          {/* Галерея */}
          <div className="card overflow-hidden">
            <div className="p-3">
              <ImageCarousel
                photos={item.photos ?? []}
                variant="sideThumbs"
                fit="contain"
                rounded="rounded-2xl"
                withDots={true}
                className=""
              />
            </div>
          </div>

          {/* Описание */}
          {item.description && (
            <div className="card p-4 space-y-2">
              <div className="font-medium">Описание</div>
              <div className="text-gray-700 whitespace-pre-wrap">{item.description}</div>
            </div>
          )}

          {/* Информация */}
          <div className="card p-4 space-y-3">
            <div className="font-medium">О товаре</div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-gray-500">Состояние</dt>
              <dd>{item.condition === 'new' ? 'новое' : 'б/у'}</dd>
              {item.brand && (
                <>
                  <dt className="text-gray-500">Бренд</dt>
                  <dd>{item.brand}</dd>
                </>
              )}
              {item.serial_number && (
                <>
                  <dt className="text-gray-500">Серийный №</dt>
                  <dd>{item.serial_number}</dd>
                </>
              )}
              <dt className="text-gray-500">Адрес</dt>
              <dd className="break-words">{item.address}</dd>
            </dl>

            {Array.isArray(item.equipment_list) && item.equipment_list.length > 0 && (
              <div className="pt-2">
                <div className="text-sm font-medium mb-1">Комплектация</div>
                <ul className="list-disc list-inside text-sm text-gray-700 space-y-0.5">
                  {item.equipment_list.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            )}

            {item.damage_description && (
              <div className="pt-2">
                <div className="text-sm font-medium mb-1">Повреждения</div>
                <div className="text-sm text-gray-700 whitespace-pre-wrap">
                  {item.damage_description}
                </div>
              </div>
            )}

            {Array.isArray(item.tags) && item.tags.length > 0 && (
              <div className="pt-2">
                <div className="text-sm font-medium mb-1">Теги</div>
                <div className="flex flex-wrap gap-1">
                  {item.tags.map((t, i) => (
                    <span key={i} className="text-xs bg-gray-100 rounded-full px-2 py-0.5">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Местоположение + карта */}
          <div className="card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-medium">Местоположение</div>
              <div className="text-sm text-gray-500">{item.city || ''}</div>
            </div>

            <div className="text-sm text-gray-700 break-words">{item.address || ''}</div>

            <div className="rounded-2xl overflow-hidden border" style={{ height: 300 }}>
              {hasCoords ? (
                <iframe
                  title="yandex-map"
                  src={yandexMapWidgetSrc}
                  width="100%"
                  height="300"
                  frameBorder={0}
                  allowFullScreen
                  style={{ display: 'block' }}
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-sm text-gray-500 bg-gray-50">
                  Координаты не указаны
                </div>
              )}
            </div>

            {hasCoords && (
              <a
                className="text-sm underline opacity-80"
                target="_blank"
                rel="noreferrer"
                href={yandexMapOpenSrc}
              >
                Открыть в Яндекс Картах
              </a>
            )}
          </div>
        </div>

        {/* Правая колонка: встроенная панель аренды (без модалки) */}
        <aside className="lg:sticky lg:top-6 h-fit space-y-4">
          <div className="card p-4 space-y-3">
            <div className="font-medium">Стоимость аренды</div>

            <div className="space-y-2 text-sm">
              {item.price_hour != null && (
                <div className="flex items-center justify-between">
                  <div className="text-gray-500">Час</div>
                  <div>{item.price_hour} руб.</div>
                </div>
              )}

              {item.price_day != null && (
                <div className="flex items-center justify-between">
                  <div className="text-gray-500">Сутки</div>
                  <div>{item.price_day} руб.</div>
                </div>
              )}

              {item.price_month != null && (
                <div className="flex items-center justify-between">
                  <div className="text-gray-500">Неделя</div>
                  <div>{item.price_month} руб.</div>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <div className="text-gray-500 flex items-center gap-1">
                  Есть залог
                  <span
                    className="inline-flex items-center justify-center w-4 h-4 rounded-full border text-[10px] leading-none opacity-70"
                    title="Залог возвращается после завершения аренды при сохранности товара"
                  >
                    ?
                  </span>
                </div>
                <div className="text-right">
                  {item.deposit ? (hasDepositAmount ? `${depositAmount} руб.` : 'Да') : 'Нет'}
                </div>
              </div>
            </div>
          </div>

          <RentModal
            variant="panel"
            itemId={item.id}
            busy={busy}
            priceHour={item.price_hour ?? null}
            priceDay={item.price_day ?? null}
            priceMonth={item.price_month ?? null}
            // для panel onClose не используется (кнопки закрытия нет)
            onClose={() => undefined}
            onConfirm={async (startISO: string, endISO: string, tariff: TariffType) => {
              try {
                const deal = await createDeal({
                  item_id: item.id,
                  start_at: startISO,
                  end_at: endISO,
                  tariff_type: tariff,
                });

                const chatId = deal.chat_id as number | null | undefined;

                if (chatId) {
                  nav(`/messages?id=${chatId}`);
                } else {
                  nav(`/messages`);
                }
              } catch (e: any) {
                alert(e?.message || 'Не удалось создать сделку');
              }
            }}
          />
        </aside>
      </div>
    </>
  );
}
