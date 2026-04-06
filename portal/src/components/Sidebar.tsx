import { NavLink } from 'react-router-dom'
import { ShieldCheck, ListChecks, BarChart3, Home } from 'lucide-react'
import { Braces } from 'lucide-react'
import { Layers } from 'lucide-react' // любая иконка на вкус

const linkCls = ({ isActive }: {isActive: boolean}) => 
  `flex items-center gap-3 px-4 py-2 rounded-xl transition hover:bg-gray-200/70 ${isActive ? 'bg-gray-200 font-semibold' : ''}`

export default function Sidebar(){
  return (
    <aside className="fixed left-0 top-0 h-full border-r bg-white w-[var(--sidebar-width)]">
      <div className="p-4">
        <div className="text-xl font-bold">Admin</div>
        <div className="text-xs text-gray-500">панель управления</div>
      </div>
      <nav className="px-2 space-y-2">
        <NavLink to="/" className={linkCls}><Home className="w-4 h-4"/> Главная</NavLink>
        <NavLink to="/moderation" className={linkCls}><ListChecks className="w-4 h-4"/> Модерация</NavLink>
        <NavLink to="/settings/taxonomy" className={linkCls}><Layers className="w-4 h-4" /> Таксономия</NavLink> {/* ← НОВОЕ */}
        <NavLink to="/reports" className={linkCls}><BarChart3 className="w-4 h-4"/> Отчеты</NavLink>
        <div className="px-4 mt-6 mb-2 text-xs uppercase text-gray-500">Настройки</div>
        <NavLink to="/settings/moderation" className={linkCls}><ShieldCheck className="w-4 h-4"/> Модерация</NavLink>
        <NavLink to="/templates" className={linkCls}><Braces className="w-4 h-4"/> Шаблоны</NavLink>
      </nav>
    </aside>
  )
}
