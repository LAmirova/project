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
import { useTheme } from '../lib/theme';

// внутри компонента Layout:


// добавь кнопку в правую часть хедера:

export default function Layout() {
  const { user } = useAuth();
  const sseStatus = useSseStatus();
  const { lang, setLang } = useI18n();
  const nav = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [favoritesCount, setFavoritesCount] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const { theme, toggleTheme } = useTheme();

  // Эффект для изменения хедера при скролле
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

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
    <div className="min-h-app flex flex-col bg-gray-50">
      
      {/* Header со стеклом и анимацией при скролле */}
{/* Header — без полоски снизу */}
<header className={`
  sticky top-0 z-50 transition-all duration-300 bg-white
  ${scrolled ? 'shadow-md' : ''}
`}>
  <div className="container-base py-3 flex items-center gap-4 flex-wrap md:flex-nowrap">
    
    {/* ЛОГО */}
    <Link 
      to="/" 
      className="group flex items-center gap-2 shrink-0"
    >
      <span className="text-xl font-black bg-gradient-to-r from-gray-900 to-gray-600 bg-clip-text text-transparent">
        ПРОКАТ
      </span>
    </Link>

    {/* КАТАЛОГ */}
    <NavLink
      to="/items"
      className={({ isActive }) => `
        hidden md:block px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200
        ${isActive 
          ? 'bg-[#6959FD]/10 text-[#6959FD]' 
          : 'text-gray-600 hover:text-[#6959FD] hover:bg-gray-100'
        }
      `}
    >
      Каталог
    </NavLink>

    {/* ПОИСК */}
    <div className="flex-1 min-w-[150px]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const input = form.querySelector('input') as HTMLInputElement;
          if (input?.value) {
            window.location.href = `/items?q=${encodeURIComponent(input.value)}`;
          }
        }}
        className="relative group"
      >
        <input
          className="w-full bg-gray-100 rounded-2xl py-2.5 pl-11 pr-4 outline-none text-sm transition-all duration-200 focus:bg-white focus:ring-2 focus:ring-[#6959FD]/30 focus:shadow-md"
          placeholder="Найти товар..."
        />
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 group-focus-within:text-[#6959FD] transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <button className="absolute right-1 top-1/2 -translate-y-1/2 px-4 py-1.5 bg-[#6959FD] text-white text-sm rounded-xl opacity-0 invisible group-focus-within:opacity-100 group-focus-within:visible transition-all duration-200">
          Найти
        </button>
      </form>
    </div>

    {/* ПРАВАЯ ЧАСТЬ */}
    <div className="flex items-center gap-2 ml-auto shrink-0">
      
      {/* ЯЗЫК */}

      <button
  onClick={toggleTheme}
  className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition"
>
  {theme === 'light' ? '🌙' : '☀️'}
</button>
      {/* ИЗБРАННОЕ */}
      <Link
        to="/favorites"
        className="relative flex items-center justify-center h-10 w-10 rounded-full hover:bg-[#6959FD]/10 transition-all duration-200 group"
      >
        <svg className="w-5 h-5 text-gray-600 group-hover:text-[#6959FD] transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
        </svg>
        {favoritesCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-[#6959FD] text-white text-[10px] font-bold min-w-[18px] h-[18px] flex items-center justify-center rounded-full shadow-md animate-bounce-once">
            {favoritesCount}
          </span>
        )}
      </Link>

      {/* АВТОРИЗОВАН */}
      {user && (
        <button
          onClick={() => setSidebarOpen(true)}
          className="flex items-center gap-2 rounded-full border border-gray-200 px-3 py-1.5 hover:border-[#6959FD] hover:bg-[#6959FD]/5 transition-all duration-200 group"
        >
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#6959FD] to-[#4B3DB0] flex items-center justify-center">
            <span className="text-white text-xs font-bold">
              {user?.name?.[0] || 'А'}
            </span>
          </div>
          <span className="text-sm font-medium text-gray-700 group-hover:text-[#6959FD] transition-colors hidden sm:inline">
            {user?.name || 'Аккаунт'}
          </span>
          <svg className="w-4 h-4 text-gray-400 group-hover:text-[#6959FD] transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      )}
      
      {/* НЕ АВТОРИЗОВАН */}
      {!user && (
        <div className="flex gap-2">
          <Link className="px-4 py-2 rounded-xl text-sm font-medium text-[#6959FD] border border-[#6959FD] hover:bg-[#6959FD] hover:text-white transition-all duration-200" to="/login">
            Войти
          </Link>
          <Link className="hidden sm:block px-4 py-2 rounded-xl text-sm font-medium bg-[#6959FD] text-white hover:bg-[#4B3DB0] transition-all duration-200 shadow-md hover:shadow-lg" to="/signup">
            Регистрация
          </Link>
        </div>
      )}

    </div>
  </div>
</header>

{/* Вторая линия навигации (категории) — теперь без лишних линий */}
<div className="bg-white">
  <div className="container-base">
    <div className="flex gap-6 overflow-x-auto py-2 scrollbar-hide">
      {[
        { name: '🏠 Для вас', id: '' },
        { name: '👕 Одежда', id: '1' },
        { name: '🏡 Дом и сад', id: '2' },
        { name: '🔨 Строительство', id: '3' },
        { name: '🧸 Детям', id: '4' },
        { name: '💄 Красота', id: '5' },
        { name: '📱 Электроника', id: '6' },
        { name: '🔌 Бытовая техника', id: '7' },
        { name: '🛋️ Мебель', id: '8' },
        { name: '⚽️ Спорт', id: '9' },

      ].map((cat) => (
        <a
          key={cat.name}
          href={cat.id ? `/items?section_id=${cat.id}` : `/items`}
          className="
            py-2 text-sm text-gray-500 hover:text-[#6959FD] transition-colors whitespace-nowrap
          "
        >
          {cat.name}
        </a>
      ))}
    </div>
  </div>
</div>
      {/* Main */}
      <main className="container-base py-8 flex-1 p-safe pt-6">
        <Outlet />
      </main>

      {/* Footer с градиентом */}
      <footer className="border-t border-gray-100 bg-gradient-to-b from-white to-gray-50 py-8 mt-8">
        <div className="container-base text-center">
          <div className="flex flex-col items-center gap-3">
            <div className="flex gap-6 text-xs text-gray-400">
              <a href="#" className="hover:text-[#6959FD] transition">О проекте</a>
              <a href="#" className="hover:text-[#6959FD] transition">Помощь</a>
              <a href="#" className="hover:text-[#6959FD] transition">Правила</a>
              <a href="#" className="hover:text-[#6959FD] transition">Конфиденциальность</a>
            </div>
            <div className="text-xs text-gray-400">
              © ПРОКАТ {new Date().getFullYear()} — сервис аренды товаров
            </div>
          </div>
        </div>
      </footer>

      <InstallPrompt />
      <IOSInstallPrompt />
      <UserSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      
      {/* Добавляем CSS для анимации избранного */}
      <style>{`

      `}</style>
    </div>
  );
}