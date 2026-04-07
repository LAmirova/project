import { NavLink } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../lib/auth';

export default function UserSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, logout } = useAuth();

  const menuItems = [
    { to: "/my/items", icon: "📦", label: "Мои объявления" },
    { to: "/deals", icon: "📃", label: "Сделки" },
    { to: "/messages", icon: "💬", label: "Сообщения" },
    { to: "/notifications", icon: "🔔", label: "Уведомления" },
    { to: "/reviews", icon: "⭐", label: "Отзывы" },
    { to: "/favorites", icon: "❤️", label: "Избранное" },
    { to: "/settings", icon: "⚙️", label: "Настройки" },
    { to: "/profile", icon: "👤", label: "Профиль" },
  ];

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          {/* Backdrop с размытием */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Sidebar */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute right-0 top-0 h-full w-[90%] sm:w-[400px] bg-gradient-to-br from-white via-gray-50 to-white shadow-2xl"
            style={{
              paddingTop: 'env(safe-area-inset-top)',
              paddingBottom: 'env(safe-area-inset-bottom)',
            }}
          >
            {/* Декоративный элемент сверху */}
            <div className="absolute top-0 left-0 right-0 h-32 bg-gradient-to-br from-[#6959FD]/20 to-purple-500/20 rounded-b-3xl blur-2xl" />

            <div className="relative h-full flex flex-col">
              {/* Header с аватаркой */}
              <div className="px-6 pt-8 pb-6 border-b border-gray-100">
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.1 }}
                  className="flex items-center gap-4"
                >
                  {/* Аватар с градиентом */}
                  <div className="relative">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#6959FD] to-[#4B3DB0] flex items-center justify-center shadow-lg">
                      <span className="text-2xl font-bold text-white">
                        {user?.name?.[0]?.toUpperCase() || 'А'}
                      </span>
                    </div>
                    <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-white shadow-md" />
                  </div>
                  
                  {/* Инфо */}
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-800">
                      {user?.name || 'Гость'}
                    </h3>
                    <p className="text-sm text-gray-500 truncate">
                      {user?.email || 'Войдите в аккаунт'}
                    </p>
                  </div>
                  
                  {/* Кнопка закрытия */}
                  <button
                    onClick={onClose}
                    className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors"
                  >
                    <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </motion.div>
              </div>

              {/* Навигация */}
              <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1.5">
                {menuItems.map((item, idx) => (
                  <motion.div
                    key={item.to}
                    initial={{ x: 20, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    transition={{ delay: 0.1 + idx * 0.02 }}
                  >
                    <NavLink
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) => `
                        group relative flex items-center gap-3 px-4 py-3 rounded-xl
                        transition-all duration-200
                        ${isActive 
                          ? 'bg-gradient-to-r from-[#6959FD]/10 to-purple-500/10 text-[#6959FD] shadow-sm' 
                          : 'text-gray-600 hover:bg-gray-50 hover:shadow-sm'
                        }
                      `}
                    >
                      {({ isActive }) => (
                        <>
                          {/* Иконка с анимацией при ховере */}
                          <span className={`
                            text-xl transition-transform duration-200
                            group-hover:scale-110
                            ${isActive ? 'scale-110' : ''}
                          `}>
                            {item.icon}
                          </span>
                          
                          <span className="flex-1 font-medium text-sm">
                            {item.label}
                          </span>
                          
                          {/* Активный индикатор */}
                          {isActive && (
                            <motion.div
                              layoutId="activeIndicator"
                              className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-gradient-to-b from-[#6959FD] to-purple-500 rounded-r-full"
                              transition={{ type: 'spring', duration: 0.3 }}
                            />
                          )}
                          
                          {/* Стрелка при ховере */}
                          <motion.span
                            initial={{ x: -5, opacity: 0 }}
                            whileHover={{ x: 0, opacity: 1 }}
                            className="text-gray-400 text-sm"
                          >
                            →
                          </motion.span>
                        </>
                      )}
                    </NavLink>
                  </motion.div>
                ))}
              </nav>

              {/* Footer с кнопкой выхода */}
              <div className="p-4 border-t border-gray-100">
                <motion.button
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.3 }}
                  onClick={() => {
                    logout();
                    onClose();
                  }}
                  className="
                    w-full group relative overflow-hidden
                    px-4 py-3 rounded-xl
                    bg-gradient-to-r from-gray-50 to-gray-100
                    hover:from-red-50 hover:to-red-100
                    border border-gray-200 hover:border-red-200
                    transition-all duration-300
                  "
                >
                  <span className="relative flex items-center justify-center gap-2 text-gray-700 group-hover:text-red-600 font-medium transition-colors">
                    <svg className="w-5 h-5 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    Выйти из аккаунта
                  </span>
                </motion.button>
                
                {/* Версия приложения */}
                <p className="text-center text-xs text-gray-400 mt-4">
                  Версия 2.0.0 — © 2026
                </p>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}