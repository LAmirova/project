// ------------------------------ src/lib/taxonomy.ts ------------------------------
import { api } from '@/lib/api';

/** Публичные DTO таксономии */
export type SectionOut = { id: number; name: string };
export type CategoryOut = { id: number; name: string; section_id: number };
export type SubcategoryOut = { id: number; name: string; category_id: number };

export type TaxonomyTree = {
  id: number;
  name: string;
  categories: {
    id: number;
    name: string;
    subcategories: { id: number; name: string }[];
  }[];
}[];

/** ✅ Алиасы типов для полной совместимости со старым кодом */
export type Section = SectionOut;
export type Category = CategoryOut;
export type Subcategory = SubcategoryOut;

/** === Публичные ручки (без админки) === */
export async function fetchSections(): Promise<SectionOut[]> {
  const { data } = await api.get<SectionOut[]>('/taxonomy/sections');
  return data;
}

export async function fetchCategories(section_id: number): Promise<CategoryOut[]> {
  const { data } = await api.get<CategoryOut[]>('/taxonomy/categories', { params: { section_id } });
  return data;
}

export async function fetchSubcategories(category_id: number): Promise<SubcategoryOut[]> {
  const { data } = await api.get<SubcategoryOut[]>('/taxonomy/subcategories', {
    params: { category_id },
  });
  return data;
}

/** (опционально) целое дерево */
export async function fetchTaxonomyTree(): Promise<TaxonomyTree> {
  const { data } = await api.get<TaxonomyTree>('/taxonomy/tree');
  return data;
}

/** ✅ Алиасы-функции под старые названия (на случай прямых импортов) */
export const listSections = fetchSections;
export const listCategories = fetchCategories;
export const listSubcategories = fetchSubcategories;

/** ✅ Объект-обёртка для совместимости со старым интерфейсом */
export const taxonomy = {
  /** новые имена */
  sections: (): Promise<SectionOut[]> => fetchSections(),
  categories: (section_id: number): Promise<CategoryOut[]> => fetchCategories(section_id),
  subcategories: (category_id: number): Promise<SubcategoryOut[]> =>
    fetchSubcategories(category_id),
  tree: (): Promise<TaxonomyTree> => fetchTaxonomyTree(),

  /** старые имена — чтобы не править существующие вызовы */
  listSections: (): Promise<SectionOut[]> => fetchSections(),
  listCategories: (section_id: number): Promise<CategoryOut[]> => fetchCategories(section_id),
  listSubcategories: (category_id: number): Promise<SubcategoryOut[]> =>
    fetchSubcategories(category_id),
};
