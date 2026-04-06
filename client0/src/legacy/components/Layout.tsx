// ------------------------------- components/Layout.tsx -------------------------------
import { useEffect, useState } from 'react';
import { Outlet, Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import UserSidebar from './UserSidebar';
import InstallPrompt from './InstallPrompt';
import IOSInstallPrompt from './IOSInstallPrompt';
import { useSseStatus } from '@/hooks/useSseStatus';
import { getFavorites, FAVORITES_KEY } from '../lib/favorites';

export default function Layout() {
  const { user } = useAuth();
  const sseStatus = useSseStatus();
  const { lang, setLang } = useI18n();
  const nav = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [favoritesCount, setFavoritesCount] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncFromStorage = () => {
      try {
        setFavoritesCount(getFavorites().length);
      } catch {
        setFavoritesCount(0);
      }
    };

    syncFromStorage();

    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === FAVORITES_KEY) {
        syncFromStorage();
      }
    };

    const handleCustom = () => {
      syncFromStorage();
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('favorites:change', handleCustom);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('favorites:change', handleCustom);
    };
  }, []);

  return (
    <div className="min-h-app flex flex-col">
      {/* Header */}
<header className="bg-white sticky top-0 z-50 p-safe">
  <div className="container-base py-3 flex items-center gap-4">

    {/* ЛЕВАЯ ЧАСТЬ */}
    <div className="flex items-center gap-4">

      {/* ЛОГО */}
      <Link to="/" className="text-2xl font-bold tracking-tight whitespace-nowrap">
        прокат
      </Link>

      {/* КАТАЛОГ */}
      <NavLink
        to="/items"
        className={({ isActive }) =>
          `
          px-4 py-2 rounded-xl text-sm font-medium transition
          isActive ? 'text-[#6959FD]' : 'text-gray-600 hover:text-black'
          `
        }
      >
        Каталог
      </NavLink>
    </div>

    {/* ПОИСК ПО ЦЕНТРУ */}
    <div className="flex-1">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const input = form.querySelector('input') as HTMLInputElement;
          if (input?.value) {
            window.location.href = `/items?q=${encodeURIComponent(input.value)}`;
          }
        }}
        className="flex items-center bg-gray-100 rounded-2xl overflow-hidden"
      >
        <input
          className="flex-1 bg-transparent px-4 py-2 outline-none text-sm"
          placeholder="Поиск товаров"
        />
        <button className="px-4 py-2 bg-[#6959FD] text-white text-sm">
          Поиск
        </button>
      </form>
    </div>

    {/* ПРАВАЯ ЧАСТЬ */}
    <div className="flex items-center gap-3 ml-auto">


      {/* ЯЗЫК */}
      <select
        className="input w-20 h-10"
        value={lang}
        onChange={(e) => setLang(e.target.value)}
      >
        <option value="ru">RU</option>
        <option value="en">EN</option>
      </select>

      {/* ИЗБРАННОЕ */}
      <Link
        to="/favorites"
        className="
          relative flex items-center justify-center
          h-10 w-10 rounded-full
          hover:bg-blue-50 transition
        "
      >
        ❤️
        {favoritesCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-[#6959FD] text-white text-xs px-1 rounded-full">
            {favoritesCount}
          </span>
        )}
      </Link>


      {/* АВТОРИЗОВАН */}
      {user && (
        <button
          onClick={() => setSidebarOpen(true)}
          className="
            h-10 flex items-center gap-2
            rounded-full border px-3
            hover:bg-gray-50 transition
          "
        >
          <span className="text-sm font-medium">
            {user?.name || 'Аккаунт'}
          </span>
          ▾
        </button>
      )}
            {/* НЕ АВТОРИЗОВАН */}
      {!user && (
        <>
          <Link className="btn" to="/login">
            Войти
          </Link>
          <Link className="btn-secondary" to="/signup">
            Регистрация
          </Link>
        </>
      )}

    </div>
  </div>
</header>

<div className="bg-white">
  <div className="container-base flex gap-6 overflow-x-auto text-sm">

    {[
      { name: 'Для вас', id: '' },
      { name: 'Одежда', id: '1' },
      { name: 'Дом и сад', id: '2' },
      { name: 'Строительство', id: '3' },
      { name: 'Детям', id: '4' },
      { name: 'Красота', id: '5' },
      { name: 'Электроника', id: '6' },
      { name: 'Бытовая техника', id: '7' },
      { name: 'Мебель', id: '8' },
    ].map((cat) => (
      <a
        key={cat.name}
        href={cat.id ? `/items?section_id=${cat.id}` : `/items`}
        className="
          py-3
          text-gray-600
          hover:text-[#6959FD]
          transition
          whitespace-nowrap
        "
      >
        {cat.name}
      </a>
    ))}

  </div>
</div>

      {/* Main */}
      <main className="container-base py-6 flex-1 p-safe pt-4">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="border-t py-8 text-center text-xs text-gray-500 p-safe standalone:pb-safe">
        © ПРОКАТ {new Date().getFullYear()}
      </footer>

      <InstallPrompt />
      <IOSInstallPrompt />
      <UserSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
    </div>
  );
}
