import { NavLink } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export default function UserSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, logout } = useAuth();

  return (
    <div
      className={`fixed inset-0 z-50 transition-all duration-300 ${open ? 'visible' : 'invisible'}`}
      role="dialog"
      aria-modal="true"
    >
      {/* Тень */}
      <button
        className={`absolute inset-0 bg-black/40 transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`}
        onClick={onClose}
        aria-label="Закрыть боковую панель"
      />

      {/* Панель */}
      <aside
        className={`absolute top-0 right-0 h-full w-[85%] max-w-sm bg-white shadow-sm transform transition-transform duration-300
        ${open ? 'translate-x-0' : 'translate-x-full'}`}
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        <div className="h-full overflow-y-auto p-5 flex flex-col">
          {/* Заголовок */}
          <div className="mb-6 border-b pb-4">
            <div className="text-lg font-semibold">{user?.name || 'Аккаунт'}</div>
            <div className="text-sm text-gray-500">{user?.email}</div>
          </div>

          {/* Ссылки */}
          <nav className="flex-1 flex flex-col gap-1.5">
            <NavLink
              to="/my/items"
              onClick={onClose}
              className="hover:bg-gray-100 rounded-lg px-3 py-2 focus-visible touch-target"
            >
              📦 Мои объявления
            </NavLink>
            <NavLink
              to="/deals"
              onClick={onClose}
              className="hover:bg-gray-100 rounded-lg px-3 py-2 focus-visible touch-target"
            >
              📃 Сделки
            </NavLink>
            <NavLink
              to="/messages"
              onClick={onClose}
              className="hover:bg-gray-100 rounded-lg px-3 py-2 focus-visible touch-target"
            >
              💬 Сообщения
            </NavLink>
            <NavLink
              to="/notifications"
              onClick={onClose}
              className="hover:bg-gray-100 rounded-lg px-3 py-2 focus-visible touch-target"
            >
              🔔 Уведомления
            </NavLink>
            <NavLink
              to="/reviews"
              onClick={onClose}
              className="hover:bg-gray-100 rounded-lg px-3 py-2 focus-visible touch-target"
            >
              ⭐ Отзывы
            </NavLink>
            <NavLink
              to="/favorites"
              onClick={onClose}
              className="hover:bg-gray-100 rounded-lg px-3 py-2 focus-visible touch-target"
            >
              ❤️ Избранное
            </NavLink>
            <NavLink
              to="/settings"
              onClick={onClose}
              className="hover:bg-gray-100 rounded-lg px-3 py-2 focus-visible touch-target"
            >
              ⚙️ Настройки
            </NavLink>
            <NavLink
              to="/profile"
              onClick={onClose}
              className="hover:bg-gray-100 rounded-lg px-3 py-2 focus-visible touch-target"
            >
              👤 Профиль
            </NavLink>
          </nav>

          <button
            onClick={() => {
              logout();
              onClose();
            }}
            className="mt-4 btn bg-gray-100 text-gray-800 hover:bg-gray-200 focus-visible touch-target"
          >
            🚪 Выйти
          </button>
        </div>
      </aside>
    </div>
  );
}
