import { useEffect, useState } from 'react'
import api from '@/lib/api'
import Card from '@/components/Card'
import { ModerationSetting } from '@/lib/types'

export default function ModerationSettingsPage(){
  const [data, setData] = useState<ModerationSetting>({ moderation_mode: 'manual' })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.get('/admin/moderation/setting').then(r => setData(r.data)).catch(()=>{})
  }, [])

  const save = async () => {
    setSaving(true)
    try {
      await api.put('/admin/moderation/setting', data)
      alert('Сохранено')
    } catch (e) {
      console.error(e)
      alert('Не удалось сохранить')
    } finally { setSaving(false) }
  }

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <Card title="Режим модерации">
        <div className="space-y-4">
          <div>
            <div className="text-sm text-gray-600 mb-1">Режим</div>
            <select className="w-full border rounded-lg px-3 py-2"
                    value={data.moderation_mode}
                    onChange={e=>setData({ moderation_mode: e.target.value as 'manual' | 'ai' })}>
              <option value="manual">Ручной</option>
              <option value="ai">AI</option>
            </select>
          </div>
          <button onClick={save} className="px-4 py-2 rounded-lg bg-gray-900 text-white hover:opacity-90" disabled={saving}>
            {saving ? 'Сохраняем...' : 'Сохранить'}
          </button>
        </div>
      </Card>

      <Card title="Справка">
        <div className="text-sm text-gray-600 space-y-2">
          <p>Эндпоинты вашего проекта: <code>/api/admin/moderation/setting</code> (GET/PUT).</p>
        </div>
      </Card>
    </div>
  )
}
