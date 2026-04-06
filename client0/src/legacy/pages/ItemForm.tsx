import { useEffect, useState } from 'react';
import AddressSuggest from '@/legacy/components/AddressSuggest';
import type { GeocodeResult } from '@/types';
import { uploadItem } from '@/lib/api';
import { useNavigate } from 'react-router-dom';

type Prices = {
  price_hour?: number | null;
  price_day?: number | null;
  price_month?: number | null;
};

export default function ItemForm() {
  const nav = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [geo, setGeo] = useState<GeocodeResult | null>(null);

  const [prices, setPrices] = useState<Prices>({});
  const [cardPhotos, setCardPhotos] = useState<File[]>([]);
  const [detailPhotos, setDetailPhotos] = useState<File[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    if (!address) setGeo(null);
  }, [address]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setOk(null);

    try {
      const payload: Record<string, any> = {
        title,
        description,
        address,
        price_hour: prices.price_hour ?? null,
        price_day: prices.price_day ?? null,
        price_month: prices.price_month ?? null,
        // сохраняем координаты и город, если выбраны из подсказки
        latitude: geo?.latitude ?? null,
        longitude: geo?.longitude ?? null,
        city: geo?.city ?? null,
        // при необходимости добавьте section_id / category_id / subcategory_id и т.п.
      };

      await uploadItem(payload, {
        cardPhotos,
        detailPhotos,
      });

      setOk('Сохранено');
      setTimeout(() => nav('/'), 500);
    } catch (err: any) {
      setError(err?.message || 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-4">
      <h1 className="text-2xl font-semibold mb-4">Новое объявление</h1>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1">
          <label className="text-sm font-medium">Название</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="border rounded-xl p-3 w-full"
            placeholder="Например, Перфоратор Bosch"
          />
        </div>

        <div className="space-y-1">
          <label className="text-sm font-medium">Состояние *</label>
          <select className="border rounded-xl p-3 w-full" defaultValue="NEW">
            <option value="NEW">Новый</option>
            <option value="USED">Б/у</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-sm font-medium">Адрес (с подсказками) *</label>
          <AddressSuggest
            value={address}
            onChange={setAddress}
            onResolved={(g) => setGeo(g)}
            placeholder="Город, улица, дом…"
          />
          {geo && Number.isFinite(geo.latitude) && Number.isFinite(geo.longitude) && (
            <div className="text-xs text-gray-500">
              Гео: {geo.latitude.toFixed(6)}, {geo.longitude.toFixed(6)}
              {geo.city ? ` • ${geo.city}` : ''}
            </div>
          )}
        </div>

        <div className="space-y-1">
          <label className="text-sm font-medium">Описание</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={5}
            className="border rounded-xl p-3 w-full"
            placeholder="Коротко опишите состояние и комплект…"
          />
        </div>

        <div className="grid md:grid-cols-3 gap-3">
          <div>
            <label className="text-sm font-medium">₽/час</label>
            <input
              type="number"
              min={0}
              value={prices.price_hour ?? ''}
              onChange={(e) =>
                setPrices((p) => ({
                  ...p,
                  price_hour: e.target.value ? Number(e.target.value) : null,
                }))
              }
              className="border rounded-xl p-3 w-full"
            />
          </div>
          <div>
            <label className="text-sm font-medium">₽/день</label>
            <input
              type="number"
              min={0}
              value={prices.price_day ?? ''}
              onChange={(e) =>
                setPrices((p) => ({
                  ...p,
                  price_day: e.target.value ? Number(e.target.value) : null,
                }))
              }
              className="border rounded-xl p-3 w-full"
            />
          </div>
          <div>
            <label className="text-sm font-medium">₽/мес</label>
            <input
              type="number"
              min={0}
              value={prices.price_month ?? ''}
              onChange={(e) =>
                setPrices((p) => ({
                  ...p,
                  price_month: e.target.value ? Number(e.target.value) : null,
                }))
              }
              className="border rounded-xl p-3 w-full"
            />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-medium">Фото карточки (1–5)</label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => setCardPhotos(Array.from(e.target.files || []).slice(0, 5))}
              className="block w-full"
            />
            {cardPhotos.length > 0 && (
              <div className="text-xs text-gray-500 mt-1">{cardPhotos.length} файл(ов) выбрано</div>
            )}
          </div>
          <div>
            <label className="text-sm font-medium">Подробные фото (0–8)</label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => setDetailPhotos(Array.from(e.target.files || []).slice(0, 8))}
              className="block w-full"
            />
            {detailPhotos.length > 0 && (
              <div className="text-xs text-gray-500 mt-1">
                {detailPhotos.length} файл(ов) выбрано
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving || !title || !address}
            className="px-5 py-3 rounded-xl bg-black text-white disabled:opacity-60"
          >
            {saving ? 'Сохраняю…' : 'Опубликовать'}
          </button>
          {ok && <div className="text-green-600 text-sm">{ok}</div>}
          {error && <div className="text-red-600 text-sm">{error}</div>}
        </div>
      </form>
    </div>
  );
}
