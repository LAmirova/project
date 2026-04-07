import { api } from '../../lib/api';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AddressSuggest from '@/components/AddressSuggest';
import ItemPreviewCard from '@/components/ItemPreviewCard';
import { taxonomy, type Section, type Category, type Subcategory } from '@/lib/taxonomy';
import { uploadItem, uploadLiveAssets } from '@/lib/api';

type Geo = { address: string; latitude: number; longitude: number; city?: string };

type Prices = {
  price_hour: number | null;
  price_day: number | null;
  price_month: number | null;
};

type Condition = 'new' | 'used';

const HOURS_IN_DAY = 24;
const DAYS_IN_MONTH = 30;
const K_DAILY = 0.6; // сутки ≈ 60% стоимости 24 часов
const K_MONTH = 0.65; // месяц ≈ 65% стоимости 30 суток

type PriceField = keyof Prices;

// Ответ /api/files/live
type LiveUploadItem =
  | { kind: 'anim'; mp4_url: string; gif_url: string; poster_url: string }
  | { kind: 'image'; url: string }
  | { kind: 'live_detected'; needs_video: true };

type LiveUploadResponse = { items: LiveUploadItem[] };

type PhotoPreviewListProps = {
  files: File[];
  onRemove: (index: number) => void;
  labelMain?: boolean;
};

function convertPrice(value: number, from: PriceField, to: PriceField): number | null {
  if (from === to) return value;

  // Внутренняя базовая величина — "часовая цена", из которой считаем оптимальные сутки и месяц
  let hourBase: number;

  if (from === 'price_hour') {
    hourBase = value;
  } else if (from === 'price_day') {
    // Обратный расчёт: день был получен как H * 24 * K_DAILY
    hourBase = value / (HOURS_IN_DAY * K_DAILY);
  } else {
    // from === "price_month"
    // Обратный расчёт: месяц был получен как D * 30 * K_MONTH, а D — как H * 24 * K_DAILY
    const dayFromMonth = value / (DAYS_IN_MONTH * K_MONTH);
    hourBase = dayFromMonth / (HOURS_IN_DAY * K_DAILY);
  }

  if (to === 'price_hour') {
    return Math.round(hourBase);
  }

  const dayPrice = Math.round(hourBase * HOURS_IN_DAY * K_DAILY);

  if (to === 'price_day') {
    return dayPrice;
  }

  if (to === 'price_month') {
    const monthPrice = Math.round(dayPrice * DAYS_IN_MONTH * K_MONTH);
    return monthPrice;
  }

  return null;
}

const PhotoPreviewList: React.FC<PhotoPreviewListProps> = ({ files, onRemove, labelMain }) => {
  if (!files.length) return null;
  return (
    <div className="mt-3 grid grid-cols-3 gap-3">
      {files.map((file, idx) => {
        const url = URL.createObjectURL(file);
        return (
          <div
            key={idx}
            className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50"
          >
            <img src={url} alt={file.name} className="w-full h-24 object-cover" />
            {labelMain && idx === 0 && (
              <span className="absolute top-1 left-1 rounded-full bg-emerald-500 text-white text-[10px] px-2 py-0.5">
                Обложка
              </span>
            )}
            <button
              type="button"
              onClick={() => onRemove(idx)}
              className="absolute top-1 right-1 rounded-full bg-black/60 text-white text-xs px-1.5 py-0.5"
            >
              ✕
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default function NewItem() {
  const nav = useNavigate();

  // form fields
  const [title, setTitle] = useState('');
  const [condition, setCondition] = useState<Condition>('new');
  const [address, setAddress] = useState('');
  const [geo, setGeo] = useState<Geo | null>(null);

  // taxonomy ids как числа либо пустая строка для "не выбрано"
  const [sectionId, setSectionId] = useState<number | ''>('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [subcategoryId, setSubcategoryId] = useState<number | ''>('');

  const [prices, setPrices] = useState<Prices>({
    price_hour: null,
    price_day: null,
    price_month: null,
  });
  const [lastPriceSource, setLastPriceSource] = useState<PriceField | null>(null);
  const [deposit, setDeposit] = useState(false);
  const [description, setDescription] = useState('');

  const [tags, setTags] = useState(''); // CSV строка
  const [brand, setBrand] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [packageContents, setPackageContents] = useState(''); // многострочная строка
  const [damages, setDamages] = useState('');

  // В эти стейты копим файлы для отправки в uploadItem
  const [cardPhotos, setCardPhotos] = useState<File[]>([]);
  const [detailPhotos, setDetailPhotos] = useState<File[]>([]);

  // taxonomy data
  const [sections, setSections] = useState<Section[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);

  const [loadingTax, setLoadingTax] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ok, setOk] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showExtra, setShowExtra] = useState(false);
  const [touchedSubmit, setTouchedSubmit] = useState(false);

  // load sections
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingTax(true);
        const data = await taxonomy.listSections();
        if (mounted) setSections(data);
      } catch (e: any) {
        setErr(e?.message || 'Не удалось загрузить разделы');
      } finally {
        setLoadingTax(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // load categories when section changes
  useEffect(() => {
    if (!sectionId || typeof sectionId !== 'number') {
      setCategories([]);
      setCategoryId('');
      setSubcategories([]);
      setSubcategoryId('');
      return;
    }
    let mounted = true;
    (async () => {
      try {
        setLoadingTax(true);
        const data = await taxonomy.listCategories(sectionId);
        if (mounted) {
          setCategories(data);
          setCategoryId('');
          setSubcategories([]);
          setSubcategoryId('');
        }
      } catch (e: any) {
        setErr(e?.message || 'Не удалось загрузить категории');
      } finally {
        setLoadingTax(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [sectionId]);

  // load subcategories when category changes
  useEffect(() => {
    if (!categoryId || typeof categoryId !== 'number') {
      setSubcategories([]);
      setSubcategoryId('');
      return;
    }
    let mounted = true;
    (async () => {
      try {
        setLoadingTax(true);
        const data = await taxonomy.listSubcategories(categoryId);
        if (mounted) {
          setSubcategories(data);
          setSubcategoryId('');
        }
      } catch (e: any) {
        setErr(e?.message || 'Не удалось загрузить подкатегории');
      } finally {
        setLoadingTax(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [categoryId]);

  // if address cleared -> clear geo
  useEffect(() => {
    if (!address) setGeo(null);
  }, [address]);

  const canSubmit = useMemo(() => {
    return (
      !!title &&
      !!address &&
      typeof sectionId === 'number' &&
      typeof categoryId === 'number' &&
      typeof subcategoryId === 'number' &&
      cardPhotos.length >= 1
    );
  }, [title, address, sectionId, categoryId, subcategoryId, cardPhotos.length]);

  const progress = useMemo(() => {
    const checks = [
      Boolean(title.trim()),
      Boolean(condition),
      Boolean(address.trim()),
      typeof sectionId === 'number',
      typeof categoryId === 'number',
      typeof subcategoryId === 'number',
      prices.price_hour != null || prices.price_day != null || prices.price_month != null,
      cardPhotos.length > 0,
    ];
    const filled = checks.filter(Boolean).length;
    const total = checks.length;
    return { filled, total, percent: Math.round((filled / total) * 100) };
  }, [title, condition, address, sectionId, categoryId, subcategoryId, prices, cardPhotos.length]);

  const hasPrice =
    prices.price_hour != null || prices.price_day != null || prices.price_month != null;

  const titleHasError = touchedSubmit && !title.trim();
  const addressHasError = touchedSubmit && !address.trim();
  const sectionHasError = touchedSubmit && typeof sectionId !== 'number';
  const categoryHasError = touchedSubmit && typeof categoryId !== 'number';
  const subcategoryHasError = touchedSubmit && typeof subcategoryId !== 'number';
  const priceHasError = touchedSubmit && !hasPrice;
  const cardPhotosHasError = touchedSubmit && cardPhotos.length === 0;

  // данные для превью
  const previewTitle = title.trim() || 'Новое объявление';
  const previewCity = geo?.city || (address.split(',')[0] || '').trim() || 'Город не указан';
  const previewPrice = prices.price_day ?? prices.price_hour ?? prices.price_month ?? null;

  const previewPricePeriod =
    prices.price_day != null
      ? 'за день'
      : prices.price_hour != null
        ? 'за час'
        : prices.price_month != null
          ? 'за месяц'
          : '';

  const previewImageUrl = cardPhotos[0] ? URL.createObjectURL(cardPhotos[0]) : undefined;

  // --- helpers ---
async function urlToFile(
  url: string,
  filename: string,
  mime = 'application/octet-stream',
): Promise<File> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const blob = await response.blob();
    return new File([blob], filename, { type: blob.type || mime });
  } catch (error) {
    console.error('Failed to fetch file:', error);
    throw error;
  }
}

  // Обработчик выбора файлов для карточки: добавляем обычные фото + если live → скачиваем GIF и тоже кладём в cardPhotos
  const handleCardFiles = async (files: File[]) => {
    setErr(null);
    try {
      if (!files.length) {
        setCardPhotos([]);
        return;
      }

      // 1) Сначала просто возьмём локальные картинки (image/*), ограничим до 5
      const onlyImages = files.filter((f) => f.type.startsWith('image/'));
      const baseImages = onlyImages.slice(0, 5);

      // 2) Отправим все выбранные файлы на live-обработку (image+video)
      let liveResp: LiveUploadResponse | null = null;
      try {
        liveResp = await uploadLiveAssets(files);
      } catch (e) {
        // не фейлим форму — просто не будет анимации
        console.warn('uploadLiveAssets failed:', e);
      }

      const resultFiles: File[] = [...baseImages];

      if (liveResp?.items?.length) {
        let needsLiveVideo = false;

        // Скачаем GIF(ы) и добавим как File (чтобы uploadItem принял как обычное фото)
        for (const it of liveResp.items) {
          if (it.kind === 'anim') {
            try {
              const gifFile = await urlToFile(it.gif_url, `live-${Date.now()}.gif`, 'image/gif');
              resultFiles.push(gifFile);
            } catch (e) {
              console.warn('failed to fetch gif:', e);
            }
          } else if (it.kind === 'live_detected') {
            needsLiveVideo = true;
          }
          // kind === "image" — игнорируем, у нас уже есть локальный оригинал
        }

        if (needsLiveVideo) {
          setErr(
            'Вы выбрали Live Photo. Чтобы сделать анимацию, добавьте также видео (MOV) этого фото.',
          );
        }
      }

      // Ограничим общее число до 5 (как в UI)
      setCardPhotos(resultFiles.slice(0, 5));
    } catch (e: any) {
      setErr(e?.message || 'Не удалось обработать выбранные файлы');
    }
  };

  const updatePrice = (field: PriceField, value: string) => {
    const numeric = value.replace(/\s+/g, '');
    if (numeric === '') {
      setPrices((prev) => ({ ...prev, [field]: null }));
      setLastPriceSource((prevSource) => (prevSource === field ? null : prevSource));
      return;
    }
    const parsed = Number(numeric);
    if (Number.isNaN(parsed)) return;

    setPrices((prev) => ({ ...prev, [field]: parsed }));
    setLastPriceSource(field);
  };

  const handleAutoPrice = (targetField: PriceField) => {
    setPrices((prev) => {
      if (!lastPriceSource || lastPriceSource === targetField) return prev;

      const sourceValue = prev[lastPriceSource];
      if (sourceValue == null) return prev;

      const converted = convertPrice(sourceValue, lastPriceSource, targetField);
      if (converted == null) return prev;

      return {
        ...prev,
        [targetField]: converted,
      };
    });
  };

  const handleCardInputChange = (files: FileList | null) => {
    if (!files) return;
    const arr = Array.from(files);
    // используем существующую логику обработки (Live Photo, GIF) и ограничение до 5
    void handleCardFiles(arr);
  };

  const handleDetailInputChange = (files: FileList | null) => {
    if (!files) return;
    const arr = Array.from(files);
    setDetailPhotos((prev) => [...prev, ...arr]);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouchedSubmit(true);

    const hasPriceLocal =
      prices.price_hour != null || prices.price_day != null || prices.price_month != null;

    if (
      !title.trim() ||
      !condition ||
      !address.trim() ||
      typeof sectionId !== 'number' ||
      typeof categoryId !== 'number' ||
      typeof subcategoryId !== 'number' ||
      !hasPriceLocal ||
      cardPhotos.length === 0
    ) {
      setErr('Проверьте обязательные поля формы.');
      setSaving(false);
      return;
    }

    setSaving(true);
    setErr(null);
    setOk(null);
    try {
      // Если пользователь не выбрал из подсказок — пробуем геокодировать по сабмиту (если у тебя есть такой эндпоинт)
      let resolved = geo;

      if (!resolved && address.trim()) {
        try {
          const { data } = await api.get<Geo>('/maps/geocode', {
            params: { address },
          });

          resolved = data;
        } catch (err) {
          console.warn('Geocode failed, continue without coords', err);
          // намеренно не throw
          // товар можно создать и без координат
        }
      }

      // преобразование
      const tagsArr = (tags || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const equipmentArr = (packageContents || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      // === СБОРКА FormData РУЧНО ===
      const fd = new FormData();

      // обязательные
      fd.append('title', title);
      fd.append('address', address);
      fd.append('condition', condition);
      fd.append('section_id', String(sectionId));
      fd.append('category_id', String(categoryId));
      fd.append('subcategory_id', String(subcategoryId));

      // файлы — как раньше: одно и то же имя поля для каждого файла
      if (!cardPhotos.length) throw new Error('Добавьте хотя бы одно фото карточки');
      cardPhotos.forEach((f) => fd.append('card_photos', f));
      detailPhotos.forEach((f) => fd.append('detail_photos', f));

      // опциональные
      if (description) fd.append('description', description);
      if (prices.price_hour != null) fd.append('price_hour', String(prices.price_hour));
      if (prices.price_day != null) fd.append('price_day', String(prices.price_day));
      if (prices.price_month != null) fd.append('price_month', String(prices.price_month));
      fd.append('deposit', String(deposit));

      // массивы — повтор полей
      tagsArr.forEach((t) => fd.append('tags', t));
      equipmentArr.forEach((el) => fd.append('equipment_list', el));

      if (brand) fd.append('brand', brand);
      if (serialNumber) fd.append('serial_number', serialNumber);
      if (damages) fd.append('damage_description', damages);

      // гео (если есть)
      if (resolved?.latitude != null) fd.append('latitude', String(resolved.latitude));
      if (resolved?.longitude != null) fd.append('longitude', String(resolved.longitude));
      if (resolved?.city) fd.append('city', resolved.city);

      // Отправляем готовую FormData
      await uploadItem(fd);

      setOk('Объявление опубликовано');
      setTimeout(() => nav('/'), 600);
    } catch (e: any) {
      const msg = String(e?.message || '');
      if (/401|not authenticated/i.test(msg)) {
        setErr('Нужно войти в систему');
      } else {
        setErr(msg || 'Не удалось сохранить объявление');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-80px)] flex justify-center px-4 py-8">
      <div className="w-full max-w-6xl bg-white rounded-2xl shadow-sm  p-6 md:p-8">
        <h1 className="text-2xl md:text-3xl font-semibold mb-6">Новое объявление</h1>

        <div className="grid lg:grid-cols-[2fr,1.1fr] gap-8">
          <form onSubmit={onSubmit} className="space-y-6" encType="multipart/form-data">
            {/* Прогресс заполнения */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                <span>
                  Заполнено полей: {progress.filled} из {progress.total}
                </span>
                <span>{progress.percent}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-[width] duration-300"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>

            {/* Основное */}
            <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 md:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h2 className="text-lg font-semibold">Основное</h2>
              </div>

              {/* Title + Condition */}
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium">Заголовок *</label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className={`border rounded-xl p-3 w-full ${
                      titleHasError ? 'border-red-500' : ''
                    }`}
                    placeholder="Например, Перфоратор Bosch"
                  />
                  {titleHasError && (
                    <p className="text-xs text-red-600 mt-1">Укажите заголовок объявления.</p>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium">Состояние *</label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as Condition)}
                    className="border rounded-xl p-3 w-full"
                  >
                    <option value="new">Новый</option>
                    <option value="used">Б/у</option>
                  </select>
                </div>
              </div>

              {/* Taxonomy */}
              <div className="grid md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium">Раздел *</label>
                  <select
                    value={sectionId}
                    onChange={(e) => setSectionId(e.target.value ? Number(e.target.value) : '')}
                    className={`border rounded-xl p-3 w-full ${
                      sectionHasError ? 'border-red-500' : ''
                    }`}
                  >
                    <option value="">Выбрать...</option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {sectionHasError && <p className="text-xs text-red-600 mt-1">Выберите раздел.</p>}
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-medium">Категория *</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : '')}
                    className={`border rounded-xl p-3 w-full ${
                      categoryHasError ? 'border-red-500' : ''
                    }`}
                    disabled={!sectionId || loadingTax}
                  >
                    <option value="">{loadingTax ? 'Загрузка...' : 'Выбрать...'}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {categoryHasError && (
                    <p className="text-xs text-red-600 mt-1">Выберите категорию.</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-medium">Подкатегория *</label>
                  <select
                    value={subcategoryId}
                    onChange={(e) => setSubcategoryId(e.target.value ? Number(e.target.value) : '')}
                    className={`border rounded-xl p-3 w-full ${
                      subcategoryHasError ? 'border-red-500' : ''
                    }`}
                    disabled={!categoryId || loadingTax}
                  >
                    <option value="">{loadingTax ? 'Загрузка...' : 'Выбрать...'}</option>
                    {subcategories.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                      </option>
                    ))}
                  </select>
                  {subcategoryHasError && (
                    <p className="text-xs text-red-600 mt-1">Выберите подкатегорию.</p>
                  )}
                </div>
              </div>
            </section>

            {/* Адрес и цена */}
            <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 md:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h2 className="text-lg font-semibold">Адрес и цена</h2>
              </div>

              {/* Address with suggest */}
              <div className="space-y-1">
                <label className="text-sm font-medium">Адрес *</label>
                <div className={addressHasError ? 'border border-red-500 rounded-xl p-1' : ''}>
                  <AddressSuggest
                    value={address}
                    onChange={(v) => {
                      setAddress(v);
                      if (!v) setGeo(null);
                    }}
                    onResolved={(g) => {
                      setAddress(g.address);
                      setGeo(g);
                    }}
                    placeholder="г. Красноярск, ул. ..."
                  />
                </div>
                {geo && Number.isFinite(geo.latitude) && Number.isFinite(geo.longitude) && (
                  <div className="text-xs text-gray-500">
                    Гео: {geo.latitude.toFixed(6)}, {geo.longitude.toFixed(6)}{' '}
                    {geo.city ? `• ${geo.city}` : ''}
                  </div>
                )}
                {addressHasError && (
                  <p className="text-xs text-red-600 mt-1">Укажите адрес выдачи.</p>
                )}
              </div>

              {/* Prices */}
              <div className="grid md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-sm font-medium">Цена/час (₽)</label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={prices.price_hour ?? ''}
                    onChange={(e) => updatePrice('price_hour', e.target.value)}
                    className={`border rounded-xl p-3 w-full ${
                      priceHasError ? 'border-red-500' : ''
                    }`}
                    placeholder="Например, 500"
                  />
                  {lastPriceSource && lastPriceSource !== 'price_hour' && (
                    <button
                      type="button"
                      onClick={() => handleAutoPrice('price_hour')}
                      className="mt-1 text-xs text-sky-700 hover:text-sky-800 font-medium"
                    >
                      Оптимальная цена?
                    </button>
                  )}
                  <p className="text-xs text-slate-500">
                    Рассчитать автоматически из введённой цены за{' '}
                    {lastPriceSource === 'price_day'
                      ? 'сутки'
                      : lastPriceSource === 'price_month'
                        ? 'месяц'
                        : 'другой период'}{' '}
                    с учётом скидки за длительную аренду.
                  </p>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium">Цена/день (₽)</label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={prices.price_day ?? ''}
                    onChange={(e) => updatePrice('price_day', e.target.value)}
                    className={`border rounded-xl p-3 w-full ${
                      priceHasError ? 'border-red-500' : ''
                    }`}
                    placeholder="Например, 1500"
                  />
                  {lastPriceSource && lastPriceSource !== 'price_day' && (
                    <button
                      type="button"
                      onClick={() => handleAutoPrice('price_day')}
                      className="mt-1 text-xs text-sky-700 hover:text-sky-800 font-medium"
                    >
                      Оптимальная цена?
                    </button>
                  )}
                  <p className="text-xs text-slate-500">
                    Оптимальная суточная цена считается из{' '}
                    {lastPriceSource === 'price_hour'
                      ? 'почасовой цены'
                      : lastPriceSource === 'price_month'
                        ? 'месячной цены'
                        : 'другого периода'}{' '}
                    с дополнительной скидкой за длительный срок.
                  </p>
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium">Цена/месяц (₽)</label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={prices.price_month ?? ''}
                    onChange={(e) => updatePrice('price_month', e.target.value)}
                    className={`border rounded-xl p-3 w-full ${
                      priceHasError ? 'border-red-500' : ''
                    }`}
                    placeholder="Например, 20000"
                  />
                  {lastPriceSource && lastPriceSource !== 'price_month' && (
                    <button
                      type="button"
                      onClick={() => handleAutoPrice('price_month')}
                      className="mt-1 text-xs text-sky-700 hover:text-sky-800 font-medium"
                    >
                      Оптимальная цена?
                    </button>
                  )}
                  <p className="text-xs text-slate-500">
                    Месячная цена автоматически делается выгоднее, чем 30 суток, чтобы мотивировать
                    долгую аренду.
                  </p>
                </div>
              </div>
              {priceHasError && (
                <p className="text-xs text-red-600 mt-1">
                  Укажите хотя бы одну цену: за час, день или месяц.
                </p>
              )}

              {/* Deposit */}
              <div>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={deposit}
                    onChange={(e) => setDeposit(e.target.checked)}
                  />
                  <span>Есть залог</span>
                </label>
              </div>
            </section>

            {/* Описание и детали */}
            <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 md:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h2 className="text-lg font-semibold">Описание и детали</h2>
              </div>

              {/* Description */}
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

              <button
                type="button"
                onClick={() => setShowExtra((v) => !v)}
                className="text-sm text-sky-700 hover:text-sky-800 font-medium flex items-center gap-1"
              >
                {showExtra
                  ? 'Скрыть дополнительные параметры'
                  : 'Показать дополнительные параметры'}
              </button>

              {showExtra && (
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-sm font-medium">Теги (через запятую)</label>
                    <input
                      value={tags}
                      onChange={(e) => setTags(e.target.value)}
                      className="border rounded-xl p-3 w-full"
                      placeholder="дрель, перфоратор"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium">Бренд</label>
                    <input
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      className="border rounded-xl p-3 w-full"
                      placeholder="Bosch"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium">Серийный номер</label>
                    <input
                      value={serialNumber}
                      onChange={(e) => setSerialNumber(e.target.value)}
                      className="border rounded-xl p-3 w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-medium">
                      Комплектация (каждая с новой строки)
                    </label>
                    <textarea
                      value={packageContents}
                      onChange={(e) => setPackageContents(e.target.value)}
                      rows={3}
                      className="border rounded-xl p-3 w-full"
                      placeholder={'аккумулятор\nчехол'}
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1">
                    <label className="text-sm font-medium">Повреждения (описание)</label>
                    <textarea
                      value={damages}
                      onChange={(e) => setDamages(e.target.value)}
                      rows={3}
                      className="border rounded-xl p-3 w-full"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* Фотографии */}
            <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 md:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h2 className="text-lg font-semibold">Фотографии</h2>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                {/* Карточка / основные фото */}
                <div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Фото для карточки (1–5) *</label>
                    <div
                      onDrop={(e) => {
                        e.preventDefault();
                        const files = e.dataTransfer.files;
                        handleCardInputChange(files);
                      }}
                      onDragOver={(e) => e.preventDefault()}
                      className={`mt-1 flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-2xl px-4 py-6 text-center bg-slate-50/60 ${
                        cardPhotosHasError ? 'border-red-500' : 'border-slate-300'
                      }`}
                    >
                      <p className="text-sm text-slate-700">
                        Перетащите фото сюда или{' '}
                        <span className="font-semibold">нажмите, чтобы выбрать</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        1–5 качественных фото, первое будет обложкой.
                      </p>
                      <input
                        type="file"
                        accept="image/*,video/*"
                        multiple
                        className="sr-only"
                        id="card-photos-input"
                        onChange={(e) => handleCardInputChange(e.target.files)}
                      />
                      <label
                        htmlFor="card-photos-input"
                        className="inline-flex items-center justify-center px-3 py-1.5 text-sm rounded-full bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                      >
                        Выбрать файлы
                      </label>
                    </div>
                    <PhotoPreviewList
                      files={cardPhotos}
                      onRemove={(idx) => setCardPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      labelMain
                    />
                    {cardPhotosHasError && (
                      <p className="text-xs text-red-600 mt-1">
                        Добавьте хотя бы одно фото для карточки.
                      </p>
                    )}
                  </div>
                </div>

                {/* Дополнительные фото */}
                <div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Дополнительные фото</label>
                    <div
                      onDrop={(e) => {
                        e.preventDefault();
                        const files = e.dataTransfer.files;
                        handleDetailInputChange(files);
                      }}
                      onDragOver={(e) => e.preventDefault()}
                      className="mt-1 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-2xl px-4 py-6 text-center bg-slate-50/60"
                    >
                      <p className="text-sm text-slate-700">Добавьте ещё фото для подробностей</p>
                      <p className="text-xs text-slate-500">
                        Например крупный план, упаковка, комплектация.
                      </p>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="sr-only"
                        id="detail-photos-input"
                        onChange={(e) => handleDetailInputChange(e.target.files)}
                      />
                      <label
                        htmlFor="detail-photos-input"
                        className="inline-flex items-center justify-center px-3 py-1.5 text-sm rounded-full bg-slate-700 text-white hover:bg-slate-800 cursor-pointer"
                      >
                        Выбрать файлы
                      </label>
                    </div>
                    <PhotoPreviewList
                      files={detailPhotos}
                      onRemove={(idx) =>
                        setDetailPhotos((prev) => prev.filter((_, i) => i !== idx))
                      }
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Сообщения и кнопка */}
            <div className="space-y-3">
              {err && <div className="text-sm text-red-600">{err}</div>}
              {ok && <div className="text-sm text-emerald-600">{ok}</div>}
              <div className="flex justify-end">
                <button type="submit" className="btn" disabled={saving || !canSubmit}>
                  {saving ? 'Сохраняем...' : 'Опубликовать'}
                </button>
              </div>
            </div>
          </form>

          {/* Live-preview карточки */}
          <aside className="hidden lg:block">
            <div className="sticky top-4">
              <div className="mb-3 text-sm text-slate-500">Предпросмотр карточки объявления</div>
              <ItemPreviewCard
                imageUrl={previewImageUrl}
                title={previewTitle}
                city={previewCity}
                priceValue={previewPrice}
                pricePeriod={previewPricePeriod}
                rightBottomText="Публикация после модерации"
                placeholderSubtitle="Добавьте хотя бы одно изображение"
              />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
