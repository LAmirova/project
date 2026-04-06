export type ToolsCategory = {
  key: string;
  title: string;
  subtitle: string;
};

export type ToolsListing = {
  id: string;
  title: string;
  price: string;
  meta: string;
};

export type ToolsListingDetail = ToolsListing & {
  desc: string;
};

export const toolsCategories: ToolsCategory[] = [
  { key: "all", title: "Все", subtitle: "Показать всё" },
  { key: "drill", title: "Перфораторы", subtitle: "Ударные и обычные" },
  { key: "driver", title: "Шуруповёрты", subtitle: "Аккумуляторные" },
  { key: "ladder", title: "Лестницы", subtitle: "3–6 метров" },
  { key: "vac", title: "Пылесосы", subtitle: "Строительные" },
  { key: "kits", title: "Наборы", subtitle: "Инструменты" },
];

const base: ToolsListingDetail[] = [
  {
    id: "1",
    title: "Перфоратор Bosch",
    price: "600 ₽/день",
    meta: "Берлин • сегодня",
    desc: "Надёжный перфоратор для бетона и кирпича.",
  },
  {
    id: "2",
    title: "Шуруповёрт Makita",
    price: "450 ₽/день",
    meta: "Берлин • вчера",
    desc: "Аккумуляторный, 2 батареи, кейс.",
  },
  {
    id: "3",
    title: "Лестница 3 м",
    price: "300 ₽/день",
    meta: "Берлин • 2 дня назад",
    desc: "Складная, устойчивая, для дома и ремонта.",
  },
  {
    id: "4",
    title: "Пылесос строительный",
    price: "550 ₽/день",
    meta: "Берлин • 3 дня назад",
    desc: "Для мелкой пыли и мусора после работ.",
  },
  {
    id: "5",
    title: "Болгарка 125 мм",
    price: "350 ₽/день",
    meta: "Берлин • 4 дня назад",
    desc: "Резка/шлифовка, защитный кожух на месте.",
  },
  {
    id: "6",
    title: "Набор инструментов",
    price: "400 ₽/день",
    meta: "Берлин • 5 дней назад",
    desc: "Базовый набор для мелкого ремонта.",
  },
];

export const toolsListings: ToolsListing[] = base.map(({ desc, ...x }) => x);
export const toolsListingById: Record<string, ToolsListingDetail> = Object.fromEntries(
  base.map((x) => [x.id, x])
);

/**
 * Самая тупая фильтрация для тестового запуска:
 * - query: ищем подстрокой в title
 * - categoryKey: матч по ключевым словам в title
 */
export function getToolsListings(params: { query: string; categoryKey: string }): ToolsListing[] {
  const q = params.query.trim().toLowerCase();
  const cat = params.categoryKey;

  return toolsListings.filter((x) => {
    const t = x.title.toLowerCase();

    const okQuery = !q || t.includes(q);
    const okCat =
      cat === "all" ||
      (cat === "drill" && t.includes("перф")) ||
      (cat === "driver" && t.includes("шуруп")) ||
      (cat === "ladder" && t.includes("лест")) ||
      (cat === "vac" && t.includes("пылес")) ||
      (cat === "kits" && t.includes("набор"));

    return okQuery && okCat;
  });
}

export function getToolsListingById(id: string): ToolsListingDetail | undefined {
  return toolsListingById[id];
}
