import { useForm } from 'react-hook-form'
import api from '@/lib/api'
import { useAuthStore } from '@/lib/auth'

type Form = { phone: string; password: string }

export default function Login(){
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    defaultValues: { phone: '', password: '' }
  })
  const login = useAuthStore(s => s.login)

  const onSubmit = async (data: Form) => {
    try {
      // Project uses OAuth2PasswordRequestForm at /api/login with username=PHONE, password
      const form = new URLSearchParams()
      form.set('username', data.phone)
      form.set('password', data.password)
      const res = await api.post('/login', form, { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
      const { access_token } = res.data
      // fetch /api/me to ensure admin rights
      const me = await api.get('/me', { headers: { 'Authorization': `Bearer ${access_token}` } })
      if (!me.data.is_admin) {
        alert('Недостаточно прав. Эта панель только для админов.')
        return
      }
      // save in store
      login(access_token, me.data)
    } catch (e) {
      console.error(e)
      alert('Не удалось войти. Проверьте телефон и пароль.')
    }
  }

  return (
    <div className="min-h-screen grid place-items-center p-6">
      <div className="w-full max-w-md bg-white p-6 rounded-2xl border shadow-sm">
        <div className="text-2xl font-bold mb-2">Вход администратора</div>
        <p className="text-sm text-gray-600 mb-6">Телефон и пароль из вашего проекта</p>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm mb-1">Телефон</label>
            <input className="w-full border rounded-lg px-3 py-2" placeholder="+79990001122"
                   {...register('phone', { required: true })} />
            {errors.phone && <div className="text-xs text-red-500 mt-1">Обязательное поле</div>}
          </div>
          <div>
            <label className="block text-sm mb-1">Пароль</label>
            <input className="w-full border rounded-lg px-3 py-2" type="password" {...register('password', { required: true })} />
            {errors.password && <div className="text-xs text-red-500 mt-1">Обязательное поле</div>}
          </div>
          <button disabled={isSubmitting} className="w-full rounded-lg bg-gray-900 text-white py-2.5 hover:opacity-90 disabled:opacity-60">
            {isSubmitting ? 'Входим...' : 'Войти'}
          </button>
        </form>
      </div>
    </div>
  )
}
