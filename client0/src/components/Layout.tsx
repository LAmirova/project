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
      <header className="border-b bg-white p-safe">
        <div className="container-base py-2 flex items-center gap-3">
          {/* Лого */}
          <Link to="/" className="font-semibold text-lg focus-visible whitespace-nowrap">
            АрендаСити
          </Link>

          {/* Каталог (спокойная навигация вместо "кнопки") */}
          <NavLink
            to="/items"
            className={({ isActive }) =>
              (isActive ? 'text-blue-700 font-medium' : 'text-gray-700 hover:text-gray-900') +
              ' text-sm px-2 py-1 rounded-lg focus-visible whitespace-nowrap'
            }
          >
            Каталог
          </NavLink>

          {/* Правый блок */}
          <div className="flex items-center gap-3 ml-auto">
            {/* RU — фиксируем высоту, чтобы линия была ровной */}
            <select
              className="input w-28 h-10 focus-visible"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              aria-label="Выбор языка"
            >
              <option value="ru">RU</option>
              <option value="en">EN</option>
            </select>

            {/* ⭐ ИЗБРАННОЕ — ВАРИАНТ B (icon-button, без бордера, нормальный hover) */}
            <Link
              to="/favorites"
              aria-label={`Избранное${favoritesCount > 0 ? `: ${favoritesCount}` : ''}`}
              className="
                relative inline-flex items-center justify-center
                h-10 w-10
                rounded-full
                bg-transparent
                transition
                hover:bg-blue-50
                active:bg-blue-100
                focus-visible
              "
            >
              <img
                src="/img/heart-red.png"
                alt=""
                className="h-10 w-10 object-contain shrink-0"
                draggable={false}
              />

              {favoritesCount > 0 && (
                <span
                  className="
                    absolute -top-1 -right-1
                    flex h-5 min-w-5 items-center justify-center
                    rounded-full
                    bg-blue-600
                    px-1
                    text-xs font-semibold text-white
                    shadow-sm
                  "
                >
                  {favoritesCount}
                </span>
              )}
            </Link>

            {!user && (
              <>
                <Link className="btn focus-visible" to="/login">
                  Войти
                </Link>
                <Link className="btn bg-gray-900 hover:bg-black focus-visible" to="/signup">
                  Регистрация
                </Link>
              </>
            )}

            {user && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="
                  h-10
                  flex items-center gap-2
                  rounded-full border
                  px-3
                  hover:bg-gray-50
                  transition touch-target
                  focus-visible
                "
                aria-haspopup="dialog"
                aria-label="Открыть меню аккаунта"
              >
                <span className="text-sm font-medium">{user?.name || 'Аккаунт'}</span>
                <span className="text-gray-400" aria-hidden>
                  ▾
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="container-base py-6 flex-1 p-safe pt-4">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="border-t py-8 text-center text-xs text-gray-500 p-safe standalone:pb-safe">
        © АрендаСити {new Date().getFullYear()}
      </footer>

      <InstallPrompt />
      <IOSInstallPrompt />
      <UserSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
    </div>
  );
}
