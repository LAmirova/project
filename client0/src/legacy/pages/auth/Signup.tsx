import { useState } from 'react';
import { api } from '../../lib/api';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';

export default function Signup() {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const nav = useNavigate();

  const onRegister = async () => {
    if (!phone) return;
    setLoading(true);
    try {
      await api.post('/register', { phone });
      setStep(2);
    } catch (e: any) {
      alert(e?.response?.data?.detail || 'Ошибка регистрации');
    } finally {
      setLoading(false);
    }
  };

  const onVerify = async () => {
    if (!code) return;
    setLoading(true);
    try {
      await api.post('/verify', { phone, code });
      setStep(3);
    } catch (e: any) {
      alert(e?.response?.data?.detail || 'Ошибка верификации');
    } finally {
      setLoading(false);
    }
  };

  const onSetPassword = async () => {
    if (!password) return;
    setLoading(true);
    try {
      await api.post('/set-password', { phone, password });
      alert('Аккаунт создан, войдите');
      nav('/login');
    } catch (e: any) {
      alert(e?.response?.data?.detail || 'Ошибка установки пароля');
    } finally {
      setLoading(false);
    }
  };

  const stepVariants = {
    enter: { x: 100, opacity: 0 },
    center: { x: 0, opacity: 1 },
    exit: { x: -100, opacity: 0 },
  };

  return (
<div className="min-h-screen pt-8 px-4">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-lg"
      >
        <div className="bg-white rounded-2xl shadow-md p-8 md:p-10">
          
          {/* Заголовок */}
          <h2 className="text-3xl font-bold text-gray-900 mb-2">
            Регистрация
          </h2>
          
          <p className="text-gray-500 text-sm mb-8">
            {step === 1 && 'Создайте аккаунт, чтобы начать'}
            {step === 2 && `Введите код из SMS, отправленный на номер ${phone}`}
            {step === 3 && 'Придумайте надёжный пароль'}
          </p>

          {/* STEP 1: Телефон */}
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.25 }}
                className="space-y-5"
              >
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Телефон
                  </label>
                  <input
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20 outline-none transition-all"
                    placeholder="+7 (999) 123-45-67"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                
                <button
                  className="w-full py-3.5 rounded-xl bg-[#6959FD] text-white font-semibold text-base hover:bg-[#4B3DB0] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={loading || !phone}
                  onClick={onRegister}
                >
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Отправляем...
                    </span>
                  ) : (
                    'Получить код'
                  )}
                </button>
              </motion.div>
            )}

            {/* STEP 2: Код подтверждения */}
            {step === 2 && (
              <motion.div
                key="step2"
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.25 }}
                className="space-y-5"
              >
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Код из SMS
                  </label>
                  <input
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20 outline-none transition-all text-center text-2xl tracking-widest"
                      placeholder="000000"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      maxLength={6}
                    />
                    <p className="text-xs text-gray-400 mt-2 text-center">
                      Код отправлен на номер {phone}
                    </p>
                  </div>
                  
                  <div className="flex gap-3">
                    <button
                      className="flex-1 py-3.5 rounded-xl bg-[#6959FD] text-white font-semibold hover:bg-[#4B3DB0] transition-all disabled:opacity-50"
                      disabled={loading || !code}
                      onClick={onVerify}
                    >
                      {loading ? 'Проверяем...' : 'Подтвердить'}
                    </button>
                    <button
                      className="py-3.5 px-5 rounded-xl border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-all disabled:opacity-50"
                      disabled={loading}
                      onClick={onRegister}
                    >
                      Отправить ещё
                    </button>
                  </div>
                </motion.div>
              )}

              {/* STEP 3: Пароль */}
              {step === 3 && (
                <motion.div
                  key="step3"
                  variants={stepVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.25 }}
                  className="space-y-5"
                >
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Пароль
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        className="w-full px-4 pr-12 py-3 rounded-xl border border-gray-200 focus:border-[#6959FD] focus:ring-2 focus:ring-[#6959FD]/20 outline-none transition-all"
                        placeholder="Придумайте пароль"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition"
                      >
                        {showPassword ? '🙈' : '👁️'}
                      </button>
                    </div>
                    <p className="text-xs text-gray-400 mt-2">
                      Минимум 8 символов, цифра и заглавная буква
                    </p>
                  </div>
                  
                  <button
                    className="w-full py-3.5 rounded-xl bg-[#6959FD] text-white font-semibold text-base hover:bg-[#4B3DB0] transition-all disabled:opacity-50"
                    disabled={loading || !password}
                    onClick={onSetPassword}
                  >
                    {loading ? 'Сохраняем...' : 'Завершить'}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Ссылка на вход */}
            <div className="mt-6 text-center">
              <p className="text-sm text-gray-500">
                Уже есть аккаунт?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-[#6959FD] hover:text-[#4B3DB0] transition-colors"
                >
                  Войти
                </Link>
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }