import { useEffect, useMemo, useState } from 'react'
import api from '@/lib/api'
import { Item } from '@/lib/types'
import ListingCard from './ListingCard'
import DetailsDrawer from './DetailsDrawer'

export default function CardGrid(){
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(false)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState<Item | null>(null)
  const [initialTab, setInitialTab] = useState<'overview'|'photos'|'prices'>('overview')

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await api.get('/admin/items', { params: { moderation_status: 'PENDING', limit: 50, search_query: q || undefined } })
      setItems(res.data?.items || res.data || [])
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchData() }, [])
  useEffect(() => { const id = setTimeout(fetchData, 300); return () => clearTimeout(id) }, [q])

  const onOpenDetails = (item:Item, tab?: 'overview'|'photos'|'prices') => {
    setCurrent(item)
    setInitialTab(tab || 'overview')
    setOpen(true)
  }

  // portal/src/components/moderation/CardGrid.tsx

    const onDecision = async (id: number, decision: 'approve' | 'reject') => {
    try {
        if (decision === 'approve') {
            await api.post(`/admin/moderation/approve/${id}`)
            setItems(prev => prev.filter(x => x.id !== id))
            return
        }

        // 👇 Новое: строго требуем причину
        let reason = window.prompt('Укажите причину отклонения (обязательно):', '') || ''
        reason = reason.trim()
        if (!reason) return // админ передумал или ничего не ввёл — не трогаем карточку

        await api.post(`/admin/moderation/reject/${id}`, { reason })
        setItems(prev => prev.filter(x => x.id !== id))
      } catch (e: any) {
        console.error(e)
        alert(e?.response?.data?.detail || 'Не удалось выполнить действие')
      }
    }


  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return items
    return items.filter(x => 
      x.title?.toLowerCase().includes(s) ||
      x.description?.toLowerCase().includes(s) ||
      (x.address || '').toLowerCase().includes(s)
    )
  }, [items, q])

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <input placeholder="Поиск по названию, описанию, адресу..." className="px-3 py-2 rounded-lg border w-full max-w-xl" value={q} onChange={e=>setQ(e.target.value)} />
        <button className="px-3 py-2 rounded-lg border" onClick={fetchData}>Обновить</button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {(loading ? Array.from({ length: 8 }) : filtered).map((it:any, i:number) => (
          <div key={it?.id || i} className="animate-in fade-in duration-150">
            {loading ? <SkeletonCard /> : <ListingCard item={it} onOpenDetails={onOpenDetails} onDecision={onDecision} />}
          </div>
        ))}
      </div>

      <DetailsDrawer open={open} onClose={()=>setOpen(false)} item={current} initialTab={initialTab} />
    </div>
  )
}

function SkeletonCard(){
  return (
    <div className="overflow-hidden rounded-2xl border bg-white">
      <div className="aspect-[4/3] w-full animate-pulse bg-gray-100" />
      <div className="p-4 space-y-3">
        <div className="h-5 w-3/4 animate-pulse rounded bg-gray-100" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-gray-100" />
        <div className="mt-2 flex gap-2">
          <div className="h-6 w-20 animate-pulse rounded-full bg-gray-100" />
          <div className="h-6 w-24 animate-pulse rounded-full bg-gray-100" />
        </div>
        <div className="h-10 w-full animate-pulse rounded bg-gray-100" />
      </div>
    </div>
  )
}