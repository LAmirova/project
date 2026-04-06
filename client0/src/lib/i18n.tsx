import React, { createContext, useContext, useMemo, useState } from 'react';

type Dict = Record<string, string>;
const RU: Dict = {
  search_placeholder: 'Поиск по названию...',
  find: 'Найти',
  favorites: 'Избранное',
  add_to_fav: 'Добавить в избранное',
  in_fav: 'В избранном',
};
const EN: Dict = {
  search_placeholder: 'Search by title...',
  find: 'Find',
  favorites: 'Favorites',
  add_to_fav: 'Add to favorites',
  in_fav: 'In favorites',
};

const dicts: Record<string, Dict> = { ru: RU, en: EN };
const Ctx = createContext<{ t: (k: string) => string; lang: string; setLang: (l: string) => void }>(
  {
    t: (k) => k,
    lang: 'ru',
    setLang: () => {},
  },
);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<string>(localStorage.getItem('lang') || 'ru');
  const t = useMemo(() => {
    const d = dicts[lang] || RU;
    return (k: string) => d[k] || k;
  }, [lang]);
  return (
    <Ctx.Provider
      value={{
        t,
        lang,
        setLang: (l) => {
          localStorage.setItem('lang', l);
          setLang(l);
        },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
export function useI18n() {
  return useContext(Ctx);
}
