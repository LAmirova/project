import { useEffect, useState } from 'react'
import api from '@/lib/api'
import Card from '@/components/Card'
import { StatsByCategory } from '@/lib/types'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

export default function Reports(){
  const [byCat, setByCat] = useState<StatsByCategory[]>([])
  const [byStatus, setByStatus] = useState<{status:string, count:number}[]>([])

  useEffect(() => {
    api.get('/admin/stats/items_by_category').then(r => setByCat(r.data)).catch(()=>{})
    api.get('/admin/stats/items_by_status').then(r => setByStatus(r.data)).catch(()=>{})
  }, [])

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <Card title="Количество объявлений по категориям">
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byCat}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="category" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" />
            </BarChart>
          </ResponsiveContainer>
        </div>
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
