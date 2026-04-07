import { api } from '../../lib/api';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import AddressSuggest from '@/components/AddressSuggest';
import ItemPreviewCard from '@/components/ItemPreviewCard';
import { taxonomy, type Section, type Category, type Subcategory } from '@/lib/taxonomy';
import { uploadItem, uploadLiveAssets } from '@/lib/api';

type Geo = { address: string; latitude: number; longitude: number; city?: string };
type Prices = { price_hour: number | null; price_day: number | null; price_month: number | null };
type Condition = 'new' | 'used';
type PriceField = keyof Prices;
type Step = 'basics' | 'price' | 'photos' | 'details';

const HOURS_IN_DAY = 24;
const DAYS_IN_MONTH = 30;
const K_DAILY = 0.6;
const K_MONTH = 0.65;

function convertPrice(value: number, from: PriceField, to: PriceField): number | null {
  if (from === to) return value;
  let hourBase: number;
  if (from === 'price_hour') hourBase = value;
  else if (from === 'price_day') hourBase = value / (HOURS_IN_DAY * K_DAILY);
  else hourBase = value / (DAYS_IN_MONTH * K_MONTH) / (HOURS_IN_DAY * K_DAILY);
  
  if (to === 'price_hour') return Math.round(hourBase);
  const dayPrice = Math.round(hourBase * HOURS_IN_DAY * K_DAILY);
  if (to === 'price_day') return dayPrice;
  return Math.round(dayPrice * DAYS_IN_MONTH * K_MONTH);
}

export default function NewItem() {
  const nav = useNavigate();
  const [currentStep, setCurrentStep] = useState<Step>('basics');
  const [saving, setSaving] = useState(false);
  const [ok, setOk] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  
  // Form state
  const [title, setTitle] = useState('');
  const [condition, setCondition] = useState<Condition>('new');
  const [address, setAddress] = useState('');
  const [geo, setGeo] = useState<Geo | null>(null);
  const [sectionId, setSectionId] = useState<number | ''>('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [subcategoryId, setSubcategoryId] = useState<number | ''>('');
  const [prices, setPrices] = useState<Prices>({ price_hour: null, price_day: null, price_month: null });
  const [lastPriceSource, setLastPriceSource] = useState<PriceField | null>(null);
  const [deposit, setDeposit] = useState(false);
  const [description, setDescription] = useState('');
  const [cardPhotos, setCardPhotos] = useState<File[]>([]);
  const [detailPhotos, setDetailPhotos] = useState<File[]>([]);
  const [cardPreviews, setCardPreviews] = useState<string[]>([]);
  const [detailPreviews, setDetailPreviews] = useState<string[]>([]);
  
  // Validation tracking (показываем ошибки ТОЛЬКО после попытки перехода)
  const [attemptedStep, setAttemptedStep] = useState<Step | null>(null);
  
  // Taxonomy state
  const [sections, setSections] = useState<Section[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [loadingTax, setLoadingTax] = useState(false);

  // Preview
  const previewTitle = title.trim() || 'Новое объявление';
  const previewCity = geo?.city || address.split(',')[0]?.trim() || 'Город';
  
  // БАГ №2: Показываем "ОТ X ₽" в превью
  const getMinPrice = () => {
    const availablePrices = [];
    if (prices.price_hour) availablePrices.push({ value: prices.price_hour, period: 'час' });
    if (prices.price_day) availablePrices.push({ value: prices.price_day, period: 'день' });
    if (prices.price_month) availablePrices.push({ value: prices.price_month, period: 'мес' });
    if (availablePrices.length === 0) return null;
    const min = Math.min(...availablePrices.map(p => p.value));
    const period = availablePrices.find(p => p.value === min)?.period;
    return { value: min, period };
  };
  const minPrice = getMinPrice();
  const previewPriceText = minPrice ? `от ${minPrice.value.toLocaleString()} ₽/${minPrice.period}` : 'Цена не указана';
  const previewImage = cardPreviews[0];

  // Progress calculation (только для визуального прогресс-бара)
  const stepStatus = {
    basics: Boolean(title && address && sectionId && categoryId && subcategoryId),
    price: Boolean(prices.price_hour || prices.price_day || prices.price_month),
    photos: cardPhotos.length > 0,
    details: true,
  };
  const completedSteps = Object.values(stepStatus).filter(Boolean).length;
  const totalSteps = 4;
  const progress = (completedSteps / totalSteps) * 100;

  // Load taxonomy
  useEffect(() => {
    taxonomy.listSections().then(setSections).catch(e => setErr(e?.message));
  }, []);
  useEffect(() => {
    if (!sectionId) { setCategories([]); setCategoryId(''); return; }
    taxonomy.listCategories(sectionId as number).then(setCategories).catch(e => setErr(e?.message));
  }, [sectionId]);
  useEffect(() => {
    if (!categoryId) { setSubcategories([]); setSubcategoryId(''); return; }
    taxonomy.listSubcategories(categoryId as number).then(setSubcategories).catch(e => setErr(e?.message));
  }, [categoryId]);

  // Photo previews
  useEffect(() => {
    const previews = cardPhotos.map(f => URL.createObjectURL(f));
    setCardPreviews(previews);
    return () => previews.forEach(u => URL.revokeObjectURL(u));
  }, [cardPhotos]);
  useEffect(() => {
    const previews = detailPhotos.map(f => URL.createObjectURL(f));
    setDetailPreviews(previews);
    return () => previews.forEach(u => URL.revokeObjectURL(u));
  }, [detailPhotos]);

  const updatePrice = (field: PriceField, value: string) => {
    const num = value === '' ? null : Number(value);
    setPrices(prev => ({ ...prev, [field]: num }));
    if (num !== null) setLastPriceSource(field);
  };

  const autoFillPrice = (target: PriceField) => {
    if (!lastPriceSource || !prices[lastPriceSource]) return;
    const converted = convertPrice(prices[lastPriceSource]!, lastPriceSource, target);
    if (converted) setPrices(prev => ({ ...prev, [target]: converted }));
  };

  const handleCardDrop = (files: FileList) => {
    const newFiles = Array.from(files).slice(0, 5);
    setCardPhotos(prev => [...prev, ...newFiles].slice(0, 5));
  };

  const removeCardPhoto = (idx: number) => setCardPhotos(prev => prev.filter((_, i) => i !== idx));
  const removeDetailPhoto = (idx: number) => setDetailPhotos(prev => prev.filter((_, i) => i !== idx));

  // БАГ №1 и №4: Валидация происходит ТОЛЬКО при нажатии на кнопку "Далее"
  const validateStep = (step: Step): boolean => {
    if (step === 'basics') return Boolean(title && address && sectionId && categoryId && subcategoryId);
    if (step === 'price') return Boolean(prices.price_hour || prices.price_day || prices.price_month);
    if (step === 'photos') return cardPhotos.length > 0;
    return true;
  };

  const nextStep = () => {
    // БАГ №1: Проверяем только при нажатии на кнопку
    if (!validateStep(currentStep)) {
      setAttemptedStep(currentStep); // Запоминаем, что была попытка перехода
      return;
    }
    setAttemptedStep(null);
    if (currentStep === 'basics') setCurrentStep('price');
    else if (currentStep === 'price') setCurrentStep('photos');
    else if (currentStep === 'photos') setCurrentStep('details');
  };

  const prevStep = () => {
    setAttemptedStep(null);
    if (currentStep === 'price') setCurrentStep('basics');
    else if (currentStep === 'photos') setCurrentStep('price');
    else if (currentStep === 'details') setCurrentStep('photos');
  };

  const onSubmit = async () => {
    if (!validateStep('basics') || !validateStep('price') || !validateStep('photos')) {
      setErr('Заполните все обязательные поля');
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('address', address);
      fd.append('condition', condition);
      fd.append('section_id', String(sectionId));
      fd.append('category_id', String(categoryId));
      fd.append('subcategory_id', String(subcategoryId));
      cardPhotos.forEach(f => fd.append('card_photos', f));
      detailPhotos.forEach(f => fd.append('detail_photos', f));
      if (description) fd.append('description', description);
      if (prices.price_hour) fd.append('price_hour', String(prices.price_hour));
      if (prices.price_day) fd.append('price_day', String(prices.price_day));
      if (prices.price_month) fd.append('price_month', String(prices.price_month));
      fd.append('deposit', String(deposit));
      if (geo?.latitude) fd.append('latitude', String(geo.latitude));
      if (geo?.longitude) fd.append('longitude', String(geo.longitude));
      if (geo?.city) fd.append('city', geo.city);
      
      await uploadItem(fd);
      setOk('Объявление опубликовано!');
      setTimeout(() => nav('/'), 1500);
    } catch (e: any) {
      setErr(e?.message || 'Ошибка');
    } finally {
      setSaving(false);
    }
  };

  const stepVariants = {
    enter: { x: 100, opacity: 0 },
    center: { x: 0, opacity: 1 },
    exit: { x: -100, opacity: 0 },
  };

  // БАГ №3: Мягкий, ненавязчивый текст про автозаполнение
  const showAutoHint = lastPriceSource && prices[lastPriceSource];
  const missingPrices = [];
  if (lastPriceSource !== 'price_hour' && !prices.price_hour) missingPrices.push('час');
  if (lastPriceSource !== 'price_day' && !prices.price_day) missingPrices.push('день');
  if (lastPriceSource !== 'price_month' && !prices.price_month) missingPrices.push('месяц');

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-8">
      <div className="max-w-6xl mx-auto px-4">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-black bg-gradient-to-r from-gray-900 to-gray-600 bg-clip-text text-transparent">
            Сдать в аренду
          </h1>
          <p className="text-gray-500 mt-2">Заполните форму — и ваш товар увидят тысячи людей</p>
        </div>

        {/* Progress bar */}
        <div className="bg-white rounded-2xl p-1 mb-6 shadow-sm">
          <div className="flex justify-between mb-2 px-4 pt-3">
            {['Основное', 'Цена', 'Фото', 'Детали'].map((label, idx) => (
              <div key={label} className="text-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-all ${
                  idx + 1 <= completedSteps ? 'bg-[#6959FD] text-white shadow-md' : 'bg-gray-200 text-gray-500'
                }`}>
                  {idx + 1}
                </div>
                <div className="text-xs mt-1 text-gray-500 hidden sm:block">{label}</div>
              </div>
            ))}
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden mx-4 mb-3">
            <motion.div className="h-full bg-gradient-to-r from-[#6959FD] to-[#4B3DB0] rounded-full" animate={{ width: `${progress}%` }} transition={{ duration: 0.3 }} />
          </div>
        </div>

        {/* Step content */}
        <div className="grid lg:grid-cols-2 gap-8">
          <div className="bg-white rounded-3xl shadow-lg overflow-hidden border border-gray-100">
            <div className="p-6 md:p-8">
              <AnimatePresence mode="wait">
                {/* STEP 1: BASICS */}
                {currentStep === 'basics' && (
                  <motion.div key="basics" variants={stepVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }} className="space-y-5">
                    <div>
                      <label className="text-sm font-semibold text-gray-700">Название товара *</label>
                      <input value={title} onChange={e => setTitle(e.target.value)} className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20 outline-none transition-all mt-1" placeholder="Например, Перфоратор Bosch" />
                      {attemptedStep === 'basics' && !title && <p className="text-red-500 text-xs mt-1">Укажите название</p>}
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-gray-700">Состояние *</label>
                      <div className="flex gap-3 mt-1">
                        <button type="button" onClick={() => setCondition('new')} className={`flex-1 py-3 rounded-xl font-medium transition-all ${condition === 'new' ? 'bg-[#6959FD] text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>🆕 Новый</button>
                        <button type="button" onClick={() => setCondition('used')} className={`flex-1 py-3 rounded-xl font-medium transition-all ${condition === 'used' ? 'bg-[#6959FD] text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>🔄 Б/у</button>
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-gray-700">Адрес *</label>
                      <AddressSuggest value={address} onChange={setAddress} onResolved={g => { setAddress(g.address); setGeo(g); }} placeholder="Город, улица..." />
                      {attemptedStep === 'basics' && !address && <p className="text-red-500 text-xs mt-1">Укажите адрес</p>}
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="text-sm font-semibold text-gray-700">Раздел *</label>
                        <select value={sectionId} onChange={e => setSectionId(e.target.value ? Number(e.target.value) : '')} className="w-full px-3 py-3 rounded-xl border border-gray-200 mt-1">
                          <option value="">Выбрать</option>
                          {sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                        {attemptedStep === 'basics' && !sectionId && <p className="text-red-500 text-xs mt-1">Выберите раздел</p>}
                      </div>
                      <div>
                        <label className="text-sm font-semibold text-gray-700">Категория *</label>
                        <select value={categoryId} onChange={e => setCategoryId(e.target.value ? Number(e.target.value) : '')} disabled={!sectionId} className="w-full px-3 py-3 rounded-xl border border-gray-200 mt-1">
                          <option value="">{!sectionId ? 'Сначала раздел' : 'Выбрать'}</option>
                          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                        {attemptedStep === 'basics' && !categoryId && sectionId && <p className="text-red-500 text-xs mt-1">Выберите категорию</p>}
                      </div>
                      <div>
                        <label className="text-sm font-semibold text-gray-700">Подкатегория *</label>
                        <select value={subcategoryId} onChange={e => setSubcategoryId(e.target.value ? Number(e.target.value) : '')} disabled={!categoryId} className="w-full px-3 py-3 rounded-xl border border-gray-200 mt-1">
                          <option value="">{!categoryId ? 'Сначала категорию' : 'Выбрать'}</option>
                          {subcategories.map(sc => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
                        </select>
                        {attemptedStep === 'basics' && !subcategoryId && categoryId && <p className="text-red-500 text-xs mt-1">Выберите подкатегорию</p>}
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* STEP 2: PRICE - БАГ №3: мягкий текст-подсказка */}
                {currentStep === 'price' && (
                  <motion.div key="price" variants={stepVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }} className="space-y-5">
                    <div className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-2xl p-5">
                      <p className="text-sm text-gray-500 mb-4">💡 <span className="text-gray-700">Совет:</span> достаточно заполнить одну цену — остальные можно рассчитать автоматически</p>
                      <div className="grid gap-4">
                        {[
                          { key: 'price_hour' as PriceField, label: 'за час', icon: '⏰', suffix: '₽/час' },
                          { key: 'price_day' as PriceField, label: 'за день', icon: '📅', suffix: '₽/день' },
                          { key: 'price_month' as PriceField, label: 'за месяц', icon: '📆', suffix: '₽/месяц' }
                        ].map(({ key, label, icon, suffix }) => (
                          <div key={key} className="flex items-center gap-3">
                            <span className="text-2xl">{icon}</span>
                            <div className="flex-1">
                              <input type="number" min={0} step={100} value={prices[key] ?? ''} onChange={e => updatePrice(key, e.target.value)} className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#6959FD] outline-none" placeholder={suffix} />
                            </div>
                            <span className="text-sm text-gray-500 w-16">{label}</span>
                            {showAutoHint && !prices[key] && (
                              <button type="button" onClick={() => autoFillPrice(key)} className="text-xs text-[#6959FD] font-medium whitespace-nowrap hover:underline">✨ Рассчитать</button>
                            )}
                          </div>
                        ))}
                      </div>
                      {showAutoHint && missingPrices.length > 0 && (
                        <p className="text-xs text-gray-400 mt-3 text-center">
                          🔄 Нажмите «Рассчитать» рядом с полем, чтобы автоматически заполнить {missingPrices.join(', ')}
                        </p>
                      )}
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={deposit} onChange={e => setDeposit(e.target.checked)} className="w-4 h-4" /> <span className="text-sm">💰 Есть залог</span></label>
                    <textarea value={description} onChange={e => setDescription(e.target.value)} rows={4} className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#6959FD] outline-none resize-none" placeholder="Опишите состояние, комплектацию, особенности..." />
                    {attemptedStep === 'price' && !stepStatus.price && <p className="text-red-500 text-sm mt-2">Укажите хотя бы одну цену</p>}
                  </motion.div>
                )}

                {/* STEP 3: PHOTOS - БАГ №4: ошибка только после попытки перехода */}
                {currentStep === 'photos' && (
                  <motion.div key="photos" variants={stepVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }} className="space-y-6">
                    <div>
                      <label className="text-sm font-semibold text-gray-700">Фото для карточки (1–5) *</label>
                      <div onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); handleCardDrop(e.dataTransfer.files); }} className="mt-2 border-2 border-dashed border-gray-300 rounded-2xl p-6 text-center hover:border-[#6959FD] transition-colors bg-gray-50/50">
                        <input type="file" accept="image/*" multiple id="card-photos" className="hidden" onChange={e => e.target.files && handleCardDrop(e.target.files)} />
                        <label htmlFor="card-photos" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#6959FD] text-white font-medium cursor-pointer hover:bg-[#4B3DB0] transition">📸 Выбрать фото</label>
                        <p className="text-xs text-gray-400 mt-3">Или перетащите файлы сюда</p>
                      </div>
                      {cardPreviews.length > 0 && (
                        <div className="grid grid-cols-3 gap-3 mt-4">
                          {cardPreviews.map((url, idx) => (
                            <div key={idx} className="relative group">
                              <img src={url} className="w-full h-28 object-cover rounded-xl shadow-sm" />
                              {idx === 0 && <span className="absolute top-1 left-1 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full">Обложка</span>}
                              <button type="button" onClick={() => removeCardPhoto(idx)} className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-red-500 text-white text-sm hover:bg-red-600 transition">✕</button>
                            </div>
                          ))}
                        </div>
                      )}
                      {attemptedStep === 'photos' && cardPhotos.length === 0 && <p className="text-red-500 text-sm mt-2">Добавьте хотя бы одно фото</p>}
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-gray-700">Дополнительные фото</label>
                      <div className="mt-2 border-2 border-dashed border-gray-300 rounded-2xl p-6 text-center hover:border-[#6959FD] transition-colors bg-gray-50/50">
                        <input type="file" accept="image/*" multiple id="detail-photos" className="hidden" onChange={e => e.target.files && setDetailPhotos(prev => [...prev, ...Array.from(e.target.files!)].slice(0, 8))} />
                        <label htmlFor="detail-photos" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gray-600 text-white font-medium cursor-pointer hover:bg-gray-700 transition">🖼️ Выбрать фото</label>
                      </div>
                      {detailPreviews.length > 0 && (
                        <div className="grid grid-cols-3 gap-3 mt-4">
                          {detailPreviews.map((url, idx) => (
                            <div key={idx} className="relative group">
                              <img src={url} className="w-full h-24 object-cover rounded-xl shadow-sm" />
                              <button type="button" onClick={() => removeDetailPhoto(idx)} className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-red-500 text-white text-sm hover:bg-red-600 transition">✕</button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}

                {/* STEP 4: DETAILS - БАГ №5: проверка цен + отображение всех трёх */}
                {currentStep === 'details' && (
                  <motion.div key="details" variants={stepVariants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.2 }} className="space-y-4">
                    <div className="bg-green-50 rounded-2xl p-5 text-center">
                      <div className="text-5xl mb-3">🎉</div>
                      <h3 className="text-lg font-bold text-gray-800">Почти готово!</h3>
                      <p className="text-sm text-gray-600 mt-1">Проверьте данные в превью и нажмите «Опубликовать»</p>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between py-2 border-b"><span className="text-gray-500">Название:</span><span className="font-medium">{title || '—'}</span></div>
                      <div className="flex justify-between py-2 border-b"><span className="text-gray-500">Адрес:</span><span className="font-medium">{address || '—'}</span></div>
                      <div className="flex justify-between py-2 border-b"><span className="text-gray-500">Цена:</span><span className="font-medium">
                        {[
                          prices.price_hour && `${prices.price_hour.toLocaleString()} ₽/час`,
                          prices.price_day && `${prices.price_day.toLocaleString()} ₽/день`,
                          prices.price_month && `${prices.price_month.toLocaleString()} ₽/мес`
                        ].filter(Boolean).join(' • ') || '—'}
                      </span></div>
                      <div className="flex justify-between py-2 border-b"><span className="text-gray-500">Фото:</span><span className="font-medium">{cardPhotos.length} шт</span></div>
                      {deposit && <div className="flex justify-between py-2 border-b"><span className="text-gray-500">Залог:</span><span className="font-medium text-green-600">Есть</span></div>}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Navigation buttons */}
              <div className="flex justify-between mt-8 pt-4 border-t">
                {currentStep !== 'basics' && (
                  <button onClick={prevStep} className="px-6 py-3 rounded-xl border border-gray-300 text-gray-600 font-medium hover:bg-gray-50 transition">← Назад</button>
                )}
                {currentStep !== 'details' ? (
                  <button onClick={nextStep} className="px-6 py-3 rounded-xl bg-[#6959FD] text-white font-medium hover:bg-[#4B3DB0] transition shadow-md ml-auto">Далее →</button>
                ) : (
                  <button onClick={onSubmit} disabled={saving} className="px-8 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white font-bold disabled:opacity-50 hover:shadow-lg transition ml-auto">
                    {saving ? 'Публикация...' : '🚀 Опубликовать'}
                  </button>
                )}
              </div>
              {err && <p className="text-red-500 text-sm mt-3 text-center">{err}</p>}
              {ok && <p className="text-green-500 text-sm mt-3 text-center">{ok}</p>}
            </div>
          </div>

          {/* Live Preview - БАГ №2: цена отображается как "ОТ X ₽" */}
          <div className="hidden lg:block">
            <div className="sticky top-4">
              <div className="bg-white rounded-2xl p-4 shadow-lg border border-gray-100">
                <h3 className="text-sm font-semibold text-gray-500 mb-3">Превью объявления</h3>
                <ItemPreviewCard
                  imageUrl={previewImage}
                  title={previewTitle}
                  city={previewCity}
                  priceValue={minPrice?.value || null}
                  pricePeriod={minPrice?.period || ''}
                  rightBottomText="Публикация после модерации"
                  placeholderSubtitle="Добавьте фото"
                />
                {minPrice && (
                  <p className="text-xs text-gray-400 text-center mt-3">
                    Показана минимальная цена
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}