import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../lib/auth';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useState } from 'react';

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

  return (
    <div className="max-w-md mx-auto card p-6">
      <h2 className="text-xl font-semibold mb-4">Вход</h2>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
        <div>
          <label className="block text-sm mb-1">Телефон</label>
          <input className="input" placeholder="+7..." {...register('phone')} />
          {errors.phone && <p className="text-red-600 text-xs mt-1">{errors.phone.message}</p>}
        </div>
        <div>
          <label className="block text-sm mb-1">Пароль</label>
          <input className="input" type="password" {...register('password')} />
          {errors.password && (
            <p className="text-red-600 text-xs mt-1">{errors.password.message}</p>
          )}
        </div>
        <button className="btn w-full" disabled={loading}>
          {loading ? 'Входим...' : 'Войти'}
        </button>
      </form>
      <div className="text-sm text-gray-600 mt-3">
        Нет аккаунта?{' '}
        <Link className="text-blue-700" to="/signup">
          Зарегистрироваться
        </Link>
         
      </div>
         <div className="text-sm text-gray-600 mt-3">
          Для теста: +79123121212 Qwerty123!{' '}
         </div>
    </div>
  );
}
