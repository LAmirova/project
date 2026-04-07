import { type FormEvent, useEffect, useMemo, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api, fileUrl } from '../lib/api';
import type { Item } from '../lib/types';

const FILTERS_STORAGE_KEY = 'itemsListFilters_v1';

function setDefaultFilters(q?: string) {
  try {
    const next: any = {};
    if (q) next.q = q;
    localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
}

// Функция для получения минимальной цены и периода
const getBestPrice = (item: Item) => {
  const prices = [];
  if (item.price_hour) prices.push({ value: item.price_hour, period: 'час', label: 'час' });
  if (item.price_day) prices.push({ value: item.price_day, period: 'день', label: 'сутки' });
  if (item.price_month) prices.push({ value: item.price_month, period: 'мес', label: 'месяц' });
  
  if (prices.length === 0) return null;
  
  const min = prices.reduce((a, b) => a.value < b.value ? a : b);
  return min;
};

// Функция для получения остальных цен (кроме лучшей)
const getOtherPrices = (item: Item, bestPriceValue: number) => {
  const others = [];
  if (item.price_hour && item.price_hour !== bestPriceValue) {
    others.push({ value: item.price_hour, label: 'час' });
  }
  if (item.price_day && item.price_day !== bestPriceValue) {
    others.push({ value: item.price_day, label: 'сутки' });
  }
  if (item.price_month && item.price_month !== bestPriceValue) {
    others.push({ value: item.price_month, label: 'мес' });
  }
  return others;
};

function PopularCard({ item }: { item: Item }) {
  const coverPath =
    item.photos?.find((p) => p.is_main)?.path ||
    item.photos?.[0]?.path;

  const cover = coverPath ? fileUrl(coverPath) : '';
  const bestPrice = getBestPrice(item);
  const otherPrices = bestPrice ? getOtherPrices(item, bestPrice.value) : [];

  return (
    <Link
      to={`/items/${item.id}`}
      className="group block bg-white rounded-xl border border-gray-100 overflow-hidden hover:shadow-md transition-all duration-200"
    >
      <div className="relative overflow-hidden">
        <div className="aspect-[4/3] bg-gray-100">
          {cover ? (
            <img 
              src={cover} 
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" 
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400">
              Нет фото
            </div>
          )}
        </div>
        
        {item.condition && (
          <span className="absolute left-2 top-2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px]">
            {item.condition === 'new' ? 'Новый' : 'Б/у'}
          </span>
        )}
      </div>

      <div className="p-2.5">
        <h3 className="font-medium text-xs line-clamp-2 text-gray-900 mb-1">
          {item.title}
        </h3>

        {/* Рейтинг */}
        <div className="flex items-center gap-1 mb-1.5">
          <span className="text-[10px] text-gray-500">★ 4.6</span>
          <span className="text-[10px] text-gray-400">· 76 отзывов</span>
        </div>

        {/* Адрес */}
        {item.address && (
          <p className="text-[10px] text-gray-400 line-clamp-1 mb-2">
            {item.address}
          </p>
        )}

        {/* Цены */}
        <div className="flex items-start justify-between gap-1 mt-1 pt-1.5 border-t border-gray-50">
          {bestPrice && (
            <div className="flex-shrink-0">
              <div className="flex items-baseline gap-0.5 bg-emerald-50 px-1.5 py-1 rounded-lg">
                <span className="text-[9px] text-emerald-600 font-medium">от</span>
                <span className="text-sm font-bold text-emerald-700">
                  {bestPrice.value.toLocaleString()} ₽
                </span>
                <span className="text-[9px] text-emerald-500">/{bestPrice.label}</span>
              </div>
            </div>
          )}

          {otherPrices.length > 0 && (
            <div className="flex flex-col items-end gap-0.5">
              {otherPrices.map((price, idx) => (
                <div key={idx} className="text-[9px] text-gray-400">
                  {price.value.toLocaleString()} ₽/{price.label}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}

export default function Home() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [popular, setPopular] = useState<Item[]>([]);
  const [loadingPopular, setLoadingPopular] = useState(false);
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(true);

  useEffect(() => {
    document.title = 'Прокат — сервис аренды товаров';
  }, []);

  useEffect(() => {
    setLoadingPopular(true);
    api
      .get('/items', { params: { sort: 'recent', limit: 12 } as any })
      .then(({ data }) => {
        const arr: Item[] = Array.isArray(data) ? data : data?.items ?? [];
        setPopular(arr.slice(0, 12));
      })
      .catch(() => setPopular([]))
      .finally(() => setLoadingPopular(false));
  }, []);

  const checkScrollButtons = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setShowLeftArrow(scrollLeft > 0);
      setShowRightArrow(scrollLeft + clientWidth < scrollWidth - 10);
    }
  };

  useEffect(() => {
    const container = scrollRef.current;
    if (container) {
      checkScrollButtons();
      container.addEventListener('scroll', checkScrollButtons);
      window.addEventListener('resize', checkScrollButtons);
      return () => {
        container.removeEventListener('scroll', checkScrollButtons);
        window.removeEventListener('resize', checkScrollButtons);
      };
    }
  }, []);

  const scrollLeft = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: -300, behavior: 'smooth' });
    }
  };

  const scrollRight = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: 300, behavior: 'smooth' });
    }
  };

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setDefaultFilters(q.trim());
    nav('/items');
  };

  const categories = [
    { title: 'Игровые консоли', img: 'https://avatars.mds.yandex.net/i?id=c3e5c80f2f86e2d316269ad1cb4f46e3_l-10700817-images-thumbs&n=13' },
    { title: 'Фото и видео', img: 'https://static.tildacdn.com/tild3430-6539-4061-b239-383837613034/1643593-1560338836.jpg' },
    { title: 'Инструменты', img: 'https://baltiya-tk.ru/upload/images/articles/perforator4.jpg' },
    { title: 'Техника', img: 'https://avatars.mds.yandex.net/i?id=76608bd5ba1251c17dcc6d97072df364_l-5204674-images-thumbs&n=13' },
    { title: 'Кемпинг', img: 'https://img.freepik.com/premium-photo/campsite-by-fire_1313404-1351.jpg?semt=ais_hybrid&w=740' },
    { title: 'Спорт', img: 'https://media.zenfs.com/en/wfla_article_174/4b006ae1aa9d269df64d8fd973515409' },
    { title: 'Музыка', img: 'https://img.freepik.com/premium-photo/photo-man-plays-acoustic-guitar-closeup_575980-23216.jpg' },
    { title: 'Детям', img: 'https://всекастинги.рф/upload/iblock/6f4/df0suc6ukpad7i10v1h6tb0rjvchmxpm.jpg' },
    { title: 'Автотовары', img: 'https://avatars.mds.yandex.net/i?id=4c1c9f7ca12379621242bbbae7ddb8c9_l-7012335-images-thumbs&n=13' },
    { title: 'Сад', img: 'https://static.onlinetrade.ru/img/items/b/gazonokosilka_benzinovaya_nesamokhodnaya_agk_46_ayger_1715945872_2.jpg' },
    { title: 'Электроника', img: 'https://images.unsplash.com/photo-1498049794561-7780e7231661' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-12">
      
      {/* Категории */}
      <section>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-semibold text-gray-900">Категории</h2>
          <button 
            onClick={() => nav('/items')} 
            className="text-sm text-gray-400 hover:text-[#6959FD] transition"
          >
            Все категории
          </button>
        </div>

        <div className="relative group">
          {showLeftArrow && (
            <button
              onClick={scrollLeft}
              className="absolute left-0 top-1/2 -translate-y-1/2 z-10 bg-white rounded-full p-2 shadow-md border border-gray-100 hover:shadow-lg transition-all"
            >
              <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          )}

          <div
            ref={scrollRef}
            className="flex gap-4 overflow-x-auto scrollbar-hide"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {categories.map((c, i) => (
              <div
                key={i}
                className="min-w-[200px] h-[120px] rounded-xl overflow-hidden relative flex-shrink-0 cursor-pointer hover:scale-[1.02] transition-transform duration-200 shadow-sm"
                onClick={() => {
                  setDefaultFilters(c.title);
                  nav('/items');
                }}
              >
                <img src={c.img} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex items-end p-3">
                  <span className="text-white font-medium text-sm">{c.title}</span>
                </div>
              </div>
            ))}
          </div>

          {showRightArrow && (
            <button
              onClick={scrollRight}
              className="absolute right-0 top-1/2 -translate-y-1/2 z-10 bg-white rounded-full p-2 shadow-md border border-gray-100 hover:shadow-lg transition-all"
            >
              <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}
        </div>
      </section>

      {/* Hero секция */}
      <section className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-fuchsia-500 via-purple-600 to-cyan-500 p-0.5 shadow-xl">
        <div className="relative bg-white rounded-3xl p-8 md:p-12 overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-400 rounded-full filter blur-3xl opacity-20 animate-pulse"></div>
          <div className="absolute bottom-0 left-0 w-96 h-96 bg-fuchsia-500 rounded-full filter blur-3xl opacity-20 animate-pulse delay-1000"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-purple-600 rounded-full filter blur-3xl opacity-10 animate-pulse delay-500"></div>
          
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-black leading-tight relative z-10 text-gray-900">
            Аренда любых <br />
            <span className="bg-gradient-to-r from-cyan-500 via-purple-600 to-fuchsia-600 bg-clip-text text-transparent">
              товаров рядом с домом
            </span>
          </h1>
          
          <p className="text-base md:text-lg text-gray-500 mt-4 max-w-2xl relative z-10">
            Найдите нужную вещь за пару кликов. От перфоратора до PlayStation.
          </p>
          
          <div className="flex gap-4 mt-6 relative z-10">
            <button 
              onClick={() => nav('/items')} 
              className="bg-gradient-to-r from-cyan-500 to-fuchsia-600 text-white font-bold px-6 py-3 rounded-full hover:scale-105 transition-transform shadow-md shadow-fuchsia-500/30"
            >
              Арендовать
            </button>
            
            <Link 
              to="/new" 
              className="border-2 border-gray-200 bg-white text-gray-600 font-bold px-6 py-3 rounded-full hover:border-fuchsia-500 hover:text-fuchsia-600 hover:scale-105 transition-all"
            >
              Сдать вещь
            </Link>
          </div>
        </div>
      </section>

      {/* Популярное */}
      <section>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-semibold text-gray-900">Часто арендуют</h2>
          <button 
            onClick={() => nav('/items')} 
            className="text-sm text-gray-400 hover:text-[#6959FD] transition"
          >
            Смотреть все
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {loadingPopular &&
            Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="bg-gray-100 rounded-xl h-64 animate-pulse" />
            ))}

          {!loadingPopular &&
            popular.map((it, idx) => (
              <motion.div
                key={it.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
              >
                <PopularCard item={it} />
              </motion.div>
            ))}
        </div>
      </section>
    </div>
  );
}