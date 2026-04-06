import { useState } from 'react';
import { api } from '../../lib/api';
import { Link, useNavigate } from 'react-router-dom';

export default function Signup() {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);
  const nav = useNavigate();

  const onRegister = async () => {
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

  return (
    <div className="max-w-md mx-auto card p-6 space-y-3">
      <h2 className="text-xl font-semibold mb-2">Регистрация</h2>

      {step === 1 && (
        <div className="space-y-2">
          <label className="block text-sm">Телефон</label>
          <input
            className="input"
            placeholder="+7..."
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <button className="btn w-full" disabled={loading || !phone} onClick={onRegister}>
            {loading ? 'Отправляем...' : 'Получить код'}
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-2">
          <div className="text-sm text-gray-600">
            На номер <b>{phone}</b> отправлен код.
          </div>
          <label className="block text-sm">Код</label>
          <input className="input" value={code} onChange={(e) => setCode(e.target.value)} />
          <div className="flex gap-2">
            <button className="btn flex-1" disabled={loading || !code} onClick={onVerify}>
              {loading ? 'Проверяем...' : 'Подтвердить'}
            </button>
            <button
              className="btn bg-white text-gray-900 border"
              disabled={loading}
              onClick={onRegister}
            >
              Отправить код ещё раз
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-2">
          <label className="block text-sm">Пароль (мин. 8, с цифрой и заглавной)</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="btn w-full" disabled={loading || !password} onClick={onSetPassword}>
            {loading ? 'Сохраняем...' : 'Завершить'}
          </button>
        </div>
      )}

      <div className="text-sm text-gray-600">
        Уже есть аккаунт?{' '}
        <Link className="text-blue-700" to="/login">
          Войти
        </Link>
      </div>
    </div>
  );
}
