import { Navigate, Route, Routes } from 'react-router-dom'
import Login from '@/pages/Login'
import Dashboard from '@/pages/Dashboard'
import ModerationQueue from '@/pages/moderation/Queue'
import Review from '@/pages/moderation/Review'
import ModerationSettings from '@/pages/settings/Moderation'
import Reports from '@/pages/Reports'
import Layout from '@/components/Layout'
import { useAuthStore } from '@/lib/auth'
import TemplateStudio from '@/pages/templates/Studio'
import TaxonomySettings from '@/pages/settings/Taxonomy'

export default function App(){
  const token = useAuthStore(s => s.token)
  if(!token){
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        {/* Неавторизованных ведём на /login */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/moderation" element={<ModerationQueue />} />
        <Route path="/moderation/:id" element={<Review />} />
        <Route path="/settings/moderation" element={<ModerationSettings />} />
        <Route path="/settings/taxonomy" element={<TaxonomySettings />} />  {/* ← НОВОЕ */}
        <Route path="/reports" element={<Reports />} />
        {/* ДОБАВЛЕНО: роут студии шаблонов для авторизованных */}
        <Route path="/templates" element={<TemplateStudio />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
