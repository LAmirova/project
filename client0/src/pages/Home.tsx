import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, fileUrl } from '../lib/api';
import type { Item } from '../lib/types';

const FILTERS_STORAGE_KEY = 'itemsListFilters_v1';

function setToolsOnlyFilter() {
  // Для закрытого теста фиксируем одну категорию (инструменты)
  // Не трогаем структуру/навигацию каталога — просто подставляем дефолтный фильтр.
  try {
    const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
    const prev = raw ? JSON.parse(raw) : {};
    const next = { ...prev};
    localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function PopularCard({ item }: { item: Item }) {
  const coverPath =
    item.photos?.find((p) => p.is_main)?.path ||
    item.photos?.find((p) => p.type === 'CARD')?.path ||
    item.photos?.[0]?.path;

  const cover = coverPath ? fileUrl(coverPath) : '';

  return (
    <Link
      to={`/items/${item.id}`}
      className="card overflow-hidden hover:border-gray-300 transition"
    >
      <div className="aspect-[4/3] bg-gray-100">
        {cover ? (
          <img
            src={cover}
            alt={item.title || 'Инструмент'}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full grid place-items-center text-sm text-gray-400">
            Нет фото
          </div>
        )}
      </div>
      <div className="p-3">
        <div className="text-sm font-semibold line-clamp-2">{item.title || 'Инструмент'}</div>
        <div className="mt-1 text-xs text-gray-500 truncate">
          {(item as any).city || item.address?.split(',')[0] || ''}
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
    document.title = 'Прокат';
  }, []);

  useEffect(() => {
    // На главной сразу делаем “инструменты” дефолтом для теста.
    setToolsOnlyFilter();
  }, []);

  useEffect(() => {
    setLoadingPopular(true);
    api
      .get('/items', { params: {  sort: 'recent', limit: 8 } as any })
      .then(({ data }) => {
        const arr: Item[] = Array.isArray(data) ? (data as any) : ((data as any)?.items ?? []);
        const onlyPublished = arr.filter(
          (it: any) => it.status === 'published' || it.status == null,
        );
        setPopular(onlyPublished.slice(0, 8));
      })
      .catch(() => setPopular([]))
      .finally(() => setLoadingPopular(false));
  }, []);

  const howItWorks = useMemo(
    () => [
      { title: 'Найдите', desc: 'Выберите инструмент рядом с домом' },
      { title: 'Забронируйте', desc: 'Даты и условия — в пару кликов' },
      { title: 'Получите и верните', desc: 'Сделка фиксируется, есть договор и журнал' },
    ],
    [],
  );

  const faqs = useMemo(
    () => [
      { q: 'Это безопасно?', a: 'Да. Сделка фиксируется, есть договор и журнал действий.' },
      { q: 'Как платить?', a: 'Оплата и условия — в карточке сделки. Всё прозрачно.' },
      {
        q: 'Что если инструмент сломался?',
        a: 'В сделке фиксируются состояние, сроки и договорённости.',
      },
    ],
    [],
  );

  const goCatalog = () => {
    setToolsOnlyFilter();
    nav('/items');
  };

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setToolsOnlyFilter();
    try {
      const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
      const prev = raw ? JSON.parse(raw) : {};
      const next = { ...prev, q: q.trim() };
      localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    nav('/items');
  };

  return (
    <div className="space-y-10">
      {/* Заголовок + действия */}
      <section className="card p-6">
        <h1 className="text-2xl md:text-3xl font-bold">Аренда инструмента рядом с домом.</h1>
        <p className="mt-2 text-gray-600">Сделка фиксируется: есть договор и журнал действий.</p>

        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <button className="btn" onClick={goCatalog}>
            Найти инструмент
          </button>
          <Link className="btn-secondary" to="/new" onClick={() => setToolsOnlyFilter()}>
            Сдать инструмент
          </Link>
        </div>

        <form onSubmit={onSearch} className="mt-5 flex gap-2">
          <input
            className="input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Поиск по инструментам"
            aria-label="Поиск"
          />
          <button className="btn" type="submit">
            Поиск
          </button>
        </form>

        <div className="mt-3">
          <button className="btn-ghost" onClick={goCatalog}>
            В каталог →
          </button>
        </div>
      </section>

      {/* Как это работает */}
      <section>
        <h2 className="text-lg font-semibold">Как это работает</h2>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
          {howItWorks.map((s, i) => (
            <div key={i} className="card p-4">
              <div className="text-sm font-semibold">
                {i + 1}. {s.title}
              </div>
              <div className="mt-1 text-sm text-gray-600">{s.desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Популярное */}
      <section>
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">Популярное</h2>
          <button className="btn-ghost" onClick={goCatalog}>
            Все инструменты
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">
          {loadingPopular &&
            Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="card overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-gray-200" />
                <div className="p-3 space-y-2">
                  <div className="h-3 bg-gray-200 rounded w-4/5" />
                  <div className="h-3 bg-gray-200 rounded w-2/3" />
                </div>
              </div>
            ))}

          {!loadingPopular && popular.map((it) => <PopularCard key={it.id} item={it} />)}

          {!loadingPopular && popular.length === 0 && (
            <div className="card p-4 text-sm text-gray-600 col-span-2 md:col-span-4">
              Пока нет популярных инструментов — откройте каталог.
            </div>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section>
        <h2 className="text-lg font-semibold">Вопросы</h2>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
          {faqs.map((f, i) => (
            <div key={i} className="card p-4">
              <div className="text-sm font-semibold">{f.q}</div>
              <div className="mt-1 text-sm text-gray-600">{f.a}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
