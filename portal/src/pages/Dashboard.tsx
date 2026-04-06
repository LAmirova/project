import { useEffect, useState } from 'react'
import api from '@/lib/api'
import Card from '@/components/Card'
import { StatsByCategory, StatsByStatus } from '@/lib/types'

export default function Dashboard(){
  const [byCat, setByCat] = useState<StatsByCategory[]>([])
  const [byStatus, setByStatus] = useState<StatsByStatus[]>([])

  useEffect(() => {
    api.get('/admin/stats/items_by_category').then(r => setByCat(r.data)).catch(()=>{})
    api.get('/admin/stats/items_by_status').then(r => setByStatus(r.data)).catch(()=>{})
  }, [])

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <Card title="Объявления по категориям">
        <ul className="space-y-2">
          {byCat.map((x, i) => (
            <li key={i} className="flex items-center justify-between">
              <span className="text-gray-700">{x.category}</span>
              <span className="font-semibold">{x.count}</span>
            </li>
          ))}
          {byCat.length === 0 && <div className="text-sm text-gray-500">Нет данных</div>}
        </ul>
      </Card>

      <Card title="Статусы объявлений">
        <ul className="space-y-2">
          {byStatus.map((x, i) => (
            <li key={i} className="flex items-center justify-between">
              <span className="text-gray-700">{x.status}</span>
              <span className="font-semibold">{x.count}</span>
            </li>
          ))}
          {byStatus.length === 0 && <div className="text-sm text-gray-500">Нет данных</div>}
        </ul>
      </Card>
    </div>
  )
}
