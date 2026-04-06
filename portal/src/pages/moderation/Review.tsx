import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import api from '@/lib/api'
import Card from '@/components/Card'
import { Item } from '@/lib/types'

export default function Review() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [item, setItem] = useState<Item | null>(null)
  const [loading, setLoading] = useState(true)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/admin/items', { params: { limit: 1, item_id: id } })
        const found = Array.isArray(res.data) ? res.data[0] : null
        setItem(found || null)
      } catch (e) {
        console.error(e)
      } finally {
        setLoading(false)
      }
    })()
  }, [id])

  const approve = async () => {
    setSubmitting(true)
    try {
      await api.post(`/admin/moderation/approve/${id}`)
      navigate('/moderation')
    } catch (e: any) {
      console.error(e)
      alert(e?.response?.data?.detail || 'Не удалось одобрить объявление')
    } finally {
      setSubmitting(false)
    }
  }

  const reject = async () => {
    const r = reason.trim()
    if (!r) return
    setSubmitting(true)
    try {
      await api.post(`/admin/moderation/reject/${id}`, { reason: r })
      navigate('/moderation')
    } catch (e: any) {
      console.error(e)
      alert(e?.response?.data?.detail || 'Не удалось отклонить объявление')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <div>Загрузка...</div>
  if (!item) return <div>Объявление не найдено</div>

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-4">
        <Card title="Основное">
          <div className="space-y-2">
            <div className="text-xl font-semibold">{item.title}</div>
            <div className="text-gray-600 whitespace-pre-wrap">{item.description || '—'}</div>
            <div className="text-sm text-gray-500">{item.address}</div>
          </div>
        </Card>

        <Card title="Фотографии">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {(item.photos || []).map((p) => (
              <img
                key={p.id}
                src={p.path}
                className="w-full h-40 object-cover rounded-xl border"
                alt=""
              />
            ))}
            {(item.photos || []).length === 0 && (
              <div className="text-sm text-gray-500">Нет фотографий</div>
            )}
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Card title="Параметры">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="text-gray-500">ID</div><div>#{item.id}</div>
            <div className="text-gray-500">Статус</div><div>{item.status}</div>
            <div className="text-gray-500">Модерация</div><div>{item.moderation_status}</div>
            <div className="text-gray-500">Цена/сут</div><div>{item.price_day ?? '—'}</div>
            <div className="text-gray-500">Цена/мес</div><div>{item.price_month ?? '—'}</div>
          </div>
        </Card>

        <Card title="Решение модератора">
          <div className="space-y-3">
            <label className="block text-sm font-medium">
              Причина отклонения <span className="text-red-600">*</span>
            </label>
            <textarea
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Причина отклонения (обязательно)"
              className="w-full border rounded-lg px-3 py-2 min-h-[100px]"
            />
            <div className="flex gap-2">
              <button
                onClick={approve}
                className="px-4 py-2 rounded-lg bg-green-600 text-white hover:opacity-90 disabled:opacity-50"
                disabled={submitting}
              >
                Одобрить
              </button>
              <button
                onClick={reject}
                className="px-4 py-2 rounded-lg bg-red-600 text-white hover:opacity-90 disabled:opacity-50"
                disabled={submitting || reason.trim().length === 0}
                title={reason.trim().length === 0 ? 'Укажите причину отклонения' : undefined}
              >
                Отклонить
              </button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
