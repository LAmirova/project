import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../lib/auth';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const schema = z.object({
  phone: z.string().min(5, 'Введите телефон'),
  password: z.string().min(8, 'Минимум 8 символов'),
});

type Form = z.infer<typeof schema>;

export default function Login() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Form>({ resolver: zodResolver(schema) });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [copiedField, setCopiedField] = useState<'phone' | 'password' | null>(null);
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation() as any;
  const from = loc.state?.from?.pathname || '/';

  const onSubmit = async (values: Form) => {
    setLoading(true);
    try {
      await login(values);
      nav(from, { replace: true });
    } catch (e: any) {
      alert(e?.response?.data?.detail || 'Ошибка входа');
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async (text: string, field: 'phone' | 'password') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch (err) {
      console.error('Ошибка копирования:', err);
    }
  };

  return (
    <div className="min-h-screen pt-8 px-4">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-lg mx-auto"
      >
        <div className="bg-white rounded-2xl shadow-md p-8 md:p-10">
          
          <h2 className="text-3xl font-bold text-gray-900 mb-2">
            Вход
          </h2>
          
          <p className="text-gray-500 text-sm mb-8">
            Войдите в аккаунт, чтобы продолжить
          </p>
          
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Телефон
              </label>
              <input
                className={`
                  w-full px-4 py-3 rounded-xl border
                  transition-all duration-200 outline-none
                  ${errors.phone 
                    ? 'border-red-300 focus:border-red-500 bg-red-50/30' 
                    : 'border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20'
                  }
                `}
                placeholder="+7 (999) 123-45-67"
                {...register('phone')}
              />
              <AnimatePresence>
                {errors.phone && (
                  <motion.p
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="text-red-500 text-xs mt-1"
                  >
                    {errors.phone.message}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Пароль
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className={`
                    w-full px-4 pr-12 py-3 rounded-xl border
                    transition-all duration-200 outline-none
                    ${errors.password 
                      ? 'border-red-300 focus:border-red-500 bg-red-50/30' 
                      : 'border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20'
                    }
                  `}
                  placeholder="Введите пароль"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition"
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
              <AnimatePresence>
                {errors.password && (
                  <motion.p
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="text-red-500 text-xs mt-1"
                  >
                    {errors.password.message}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
            
            <button
              type="submit"
              disabled={loading}
              className="
                w-full py-3.5 rounded-xl
                bg-[#6959FD]
                text-white font-semibold text-base
                hover:bg-[#4B3DB0]
                transition-all duration-200
                disabled:opacity-50 disabled:cursor-not-allowed
              "
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Входим...
                </span>
              ) : (
                'Войти'
              )}
            </button>
          </form>
          
          <div className="mt-6 text-center">
            <p className="text-sm text-gray-500">
              Нет аккаунта?{' '}
              <Link
                to="/signup"
                className="font-semibold text-[#6959FD] hover:text-[#4B3DB0] transition-colors"
              >
                Зарегистрироваться
              </Link>
            </p>
          </div>
          
          {/* Тестовые данные с кнопками копирования */}
          <div className="mt-8 p-4 rounded-xl bg-gray-50 border border-gray-100">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                🧪 Тестовые данные
              </span>
            </div>
            <div className="space-y-3 text-sm">
              {/* Телефон */}
              <div className="flex items-center justify-between group">
                <span className="text-gray-500">Телефон:</span>
                <div className="flex items-center gap-2">
                  <code className="font-mono text-gray-800 bg-white px-2 py-1 rounded border border-gray-200">
                    +79123121212
                  </code>
                  <button
                    onClick={() => copyToClipboard('+79123121212', 'phone')}
                    className="relative w-8 h-8 rounded-lg bg-white border border-gray-200 hover:bg-[#6959FD] hover:border-[#6959FD] hover:text-white transition-all duration-200 flex items-center justify-center group/btn"
                  >
                    {copiedField === 'phone' ? (
                      <span className="text-green-500 text-sm">✓</span>
                    ) : (
                      <span className="text-gray-400 group-hover/btn:text-white text-sm">📋</span>
                    )}
                  </button>
                </div>
              </div>
              
              {/* Пароль */}
              <div className="flex items-center justify-between group">
                <span className="text-gray-500">Пароль:</span>
                <div className="flex items-center gap-2">
                  <code className="font-mono text-gray-800 bg-white px-2 py-1 rounded border border-gray-200">
                    Qwerty123!
                  </code>
                  <button
                    onClick={() => copyToClipboard('Qwerty123!', 'password')}
                    className="relative w-8 h-8 rounded-lg bg-white border border-gray-200 hover:bg-[#6959FD] hover:border-[#6959FD] hover:text-white transition-all duration-200 flex items-center justify-center group/btn"
                  >
                    {copiedField === 'password' ? (
                      <span className="text-green-500 text-sm">✓</span>
                    ) : (
                      <span className="text-gray-400 group-hover/btn:text-white text-sm">📋</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}