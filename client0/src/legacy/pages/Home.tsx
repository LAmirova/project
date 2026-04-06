import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, fileUrl } from '../lib/api';
import type { Item } from '../lib/types';

const FILTERS_STORAGE_KEY = 'itemsListFilters_v1';

// ❌ убрали фикс только на инструменты
function setDefaultFilters(q?: string) {
  try {
    const next: any = {};
    if (q) next.q = q;
    localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
}

function PopularCard({ item }: { item: Item }) {
  const coverPath =
    item.photos?.find((p) => p.is_main)?.path ||
    item.photos?.[0]?.path;

  const cover = coverPath ? fileUrl(coverPath) : '';

  return (
    <Link
      to={`/items/${item.id}`}
      className="bg-white rounded-2xl overflow-hidden hover:shadow-md transition"
    >
      <div className="h-44 bg-gray-100">
        {cover ? (
          <img src={cover} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-400">
            Нет фото
          </div>
        )}
      </div>

      <div className="p-3">
        <div className="font-semibold text-sm line-clamp-2">
          {item.title}
        </div>

        <div className="mt-1 font-bold">
          от {item.price_day || 0} ₽{' '}
          <span className="text-gray-400 text-sm">/ сутки</span>
        </div>

        <div className="text-xs text-gray-500 mt-1">
          {item.address}
        </div>

        <div className="text-xs text-gray-400 mt-1">
          ⭐ 4.6 · 76 отзывов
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

  useEffect(() => {
    document.title = 'ПРОКАТ';
  }, []);

  useEffect(() => {
    setLoadingPopular(true);
    api
      .get('/items', { params: { sort: 'recent', limit: 12 } as any })
      .then(({ data }) => {
        const arr: Item[] = Array.isArray(data)
          ? data
          : data?.items ?? [];

        setPopular(arr.slice(0, 12));
      })
      .catch(() => setPopular([]))
      .finally(() => setLoadingPopular(false));
  }, []);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setDefaultFilters(q.trim());
    nav('/items');
  };

  return (
    <div className="space-y-10">

      {/* КАТЕГОРИИ */}
      <section>
        <div className="mt-6 flex gap-4 overflow-x-auto">
          {[
            {
              title: 'Игровые консоли',
              img: 'https://images.unsplash.com/photo-1606813907291-d86efa9b94db',
            },
            {
              title: 'Фото и видео',
              img: 'https://static.tildacdn.com/tild3430-6539-4061-b239-383837613034/1643593-1560338836.jpg',
            },
            {
              title: 'Инструменты',
              img: 'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789',
            },
            {
              title: 'Техника',
              img: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8',
            },
            {
              title: 'Кемпинг',
              img: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee',
            },
          ].map((c, i) => (
            <div
              key={i}
              className="min-w-[260px] h-[140px] rounded-2xl overflow-hidden relative"
            >
              <img src={c.img} className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-black/40 flex items-end p-3 text-white font-semibold text-lg">
                {c.title}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* HERO */}
      <section className="bg-white rounded-2xl p-8 shadow-sm">
        <h1 className="text-3xl font-bold">
          Аренда любых товаров рядом с домом
        </h1>

        <p className="mt-2 text-gray-600">
          Найдите нужную вещь за пару кликов
        </p>

        <div className="mt-4 flex gap-3">
          <button className="btn" onClick={() => nav('/items')}>
            Арендовать
          </button>
          <Link className="btn-secondary" to="/new">
            Сдать
          </Link>
        </div>
      </section>

      {/* ПОПУЛЯРНОЕ */}
      <section>
        <h2 className="text-xl font-bold mb-4">Часто арендуют</h2>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6">
          {loadingPopular &&
            Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl h-48 animate-pulse" />
            ))}

          {!loadingPopular &&
            popular.map((it) => <PopularCard key={it.id} item={it} />)}
        </div>
      </section>
    </div>
  );
}