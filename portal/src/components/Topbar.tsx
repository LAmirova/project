import { useAuthStore } from '@/lib/auth'

export default function Topbar(){
  const user = useAuthStore(s => s.user)
  const logout = useAuthStore(s => s.logout)

  return (
    <header className="sticky top-0 z-20 bg-white border-b px-6 py-3 flex items-center justify-between">
      <div className="font-semibold">Административная панель</div>
      <div className="flex items-center gap-4">
        <div className="text-sm text-gray-600">{user?.phone}</div>
        <button onClick={logout} className="px-3 py-1.5 rounded-lg bg-gray-900 text-white hover:opacity-90">Выйти</button>
      </div>
    </header>
  )
}
