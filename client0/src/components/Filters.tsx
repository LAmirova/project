import { useEffect, useState } from 'react';
import { taxonomy } from '../lib/taxonomy';

type Props = {
  onChange: (v: {
    section_id?: number;
    category_id?: number;
    subcategory_id?: number;
    min?: number;
    max?: number;
  }) => void;
};

export default function Filters({ onChange }: Props) {
  const [sections, setSections] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [subcategories, setSubcategories] = useState<any[]>([]);
  const [sectionId, setSectionId] = useState<number | undefined>(undefined);
  const [categoryId, setCategoryId] = useState<number | undefined>(undefined);
  const [subcategoryId, setSubcategoryId] = useState<number | undefined>(undefined);
  const [min, setMin] = useState<string>('');
  const [max, setMax] = useState<string>('');

  useEffect(() => {
    taxonomy
      .listSections()
      .then(setSections)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (sectionId)
      taxonomy
        .listCategories(sectionId)
        .then(setCategories)
        .catch(() => {});
    setCategoryId(undefined);
    setSubcategories([]);
    setSubcategoryId(undefined);
  }, [sectionId]);
  useEffect(() => {
    if (categoryId)
      taxonomy
        .listSubcategories(categoryId)
        .then(setSubcategories)
        .catch(() => {});
    setSubcategoryId(undefined);
  }, [categoryId]);

  useEffect(() => {
    onChange({
      section_id: sectionId,
      category_id: categoryId,
      subcategory_id: subcategoryId,
      min: min ? Number(min) : undefined,
      max: max ? Number(max) : undefined,
    });
  }, [sectionId, categoryId, subcategoryId, min, max]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
      <select
        className="input"
        value={sectionId ?? ''}
        onChange={(e) => setSectionId(e.target.value ? Number(e.target.value) : undefined)}
      >
        <option value="">Раздел</option>
        {sections.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <select
        className="input"
        value={categoryId ?? ''}
        onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : undefined)}
        disabled={!sectionId}
      >
        <option value="">Категория</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <select
        className="input"
        value={subcategoryId ?? ''}
        onChange={(e) => setSubcategoryId(e.target.value ? Number(e.target.value) : undefined)}
        disabled={!categoryId}
      >
        <option value="">Подкатегория</option>
        {subcategories.map((sc) => (
          <option key={sc.id} value={sc.id}>
            {sc.name}
          </option>
        ))}
      </select>
      <input
        className="input"
        placeholder="Мин. цена/день"
        value={min}
        onChange={(e) => setMin(e.target.value)}
      />
      <input
        className="input"
        placeholder="Макс. цена/день"
        value={max}
        onChange={(e) => setMax(e.target.value)}
      />
    </div>
  );
}
