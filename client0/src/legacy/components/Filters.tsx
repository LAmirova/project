import { useEffect, useState } from 'react';
import { taxonomy } from '../lib/taxonomy';

type FilterValues = {
  section_id?: number;
  category_id?: number;
  subcategory_id?: number;
  min?: number;
  max?: number;
};

type Props = {
  onChange: (v: FilterValues) => void;
  value?: FilterValues;
};

export default function Filters({ onChange, value }: Props) {
  const [sections, setSections] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [subcategories, setSubcategories] = useState<any[]>([]);
  
  const [sectionId, setSectionId] = useState<number | undefined>(value?.section_id);
  const [categoryId, setCategoryId] = useState<number | undefined>(value?.category_id);
  const [subcategoryId, setSubcategoryId] = useState<number | undefined>(value?.subcategory_id);
  const [min, setMin] = useState<string>(value?.min ? String(value.min) : '');
  const [max, setMax] = useState<string>(value?.max ? String(value.max) : '');

  // Загрузка разделов
  useEffect(() => {
    taxonomy.listSections()
      .then(setSections)
      .catch(() => console.error('Failed to load sections'));
  }, []);

  // Загрузка категорий при изменении раздела
  useEffect(() => {
    if (!sectionId) {
      setCategories([]);
      setCategoryId(undefined);
      setSubcategories([]);
      setSubcategoryId(undefined);
      return;
    }
    
    taxonomy.listCategories(sectionId)
      .then(setCategories)
      .catch(() => console.error('Failed to load categories'));
    
    setCategoryId(undefined);
    setSubcategories([]);
    setSubcategoryId(undefined);
  }, [sectionId]);

  // Загрузка подкатегорий при изменении категории
  useEffect(() => {
    if (!categoryId) {
      setSubcategories([]);
      setSubcategoryId(undefined);
      return;
    }
    
    taxonomy.listSubcategories(categoryId)
      .then(setSubcategories)
      .catch(() => console.error('Failed to load subcategories'));
    
    setSubcategoryId(undefined);
  }, [categoryId]);

  // Синхронизация с внешним value
  useEffect(() => {
    setSectionId(value?.section_id);
    setCategoryId(value?.category_id);
    setSubcategoryId(value?.subcategory_id);
    setMin(value?.min ? String(value.min) : '');
    setMax(value?.max ? String(value.max) : '');
  }, [value]);

  // Отправка изменений наружу (debounced для цены)
  useEffect(() => {
    const timer = setTimeout(() => {
      onChange({
        section_id: sectionId,
        category_id: categoryId,
        subcategory_id: subcategoryId,
        min: min ? Number(min) : undefined,
        max: max ? Number(max) : undefined,
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [sectionId, categoryId, subcategoryId, min, max, onChange]);

  // Обработчики для полей цены
  const handleMinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val === '') {
      setMin('');
    } else if (Number(val) >= 0) {
      setMin(val);
    }
  };

  const handleMaxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val === '') {
      setMax('');
    } else if (Number(val) >= 0) {
      setMax(val);
    }
  };

  return (
    <div className="space-y-5">
      {/* Категории */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          <span className="text-sm font-medium text-gray-700">Категория</span>
        </div>
        
        <div className="space-y-2">
          <select
            value={sectionId ?? ''}
            onChange={(e) => setSectionId(e.target.value ? Number(e.target.value) : undefined)}
            className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20 outline-none transition bg-white text-sm"
          >
            <option value="">Раздел</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={categoryId ?? ''}
            onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : undefined)}
            disabled={!sectionId}
            className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20 outline-none transition bg-white text-sm disabled:bg-gray-50 disabled:text-gray-400"
          >
            <option value="">Категория</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={subcategoryId ?? ''}
            onChange={(e) => setSubcategoryId(e.target.value ? Number(e.target.value) : undefined)}
            disabled={!categoryId}
            className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20 outline-none transition bg-white text-sm disabled:bg-gray-50 disabled:text-gray-400"
          >
            <option value="">Подкатегория</option>
            {subcategories.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Цена */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span className="text-sm font-medium text-gray-700">Цена за сутки</span>
        </div>
        
        <div className="flex gap-2">
          <div className="flex-1">
            <input
              type="number"
              min={0}
              placeholder="от"
              value={min}
              onChange={handleMinChange}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20 outline-none transition text-sm"
            />
          </div>
          <div className="flex-1">
            <input
              type="number"
              min={0}
              placeholder="до"
              value={max}
              onChange={handleMaxChange}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20 outline-none transition text-sm"
            />
          </div>
        </div>
      </div>
    </div>
  );
}