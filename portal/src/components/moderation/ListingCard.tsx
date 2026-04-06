import Card from '@/components/Card'
import { BadgeCheck, Eye, Image, Info, XCircle } from 'lucide-react'
import { Item } from '@/lib/types'
import ImageCarousel from './ImageCarousel'
import { useState } from 'react'
import { fileUrl } from '@/lib/files';

function money(n:number | null | undefined){
  if(n == null) return '—'
  try { return new Intl.NumberFormat('ru-RU', { style:'currency', currency:'RUB' }).format(n) } catch { return `${n} ₽` }
}

export default function ListingCard({ item, onOpenDetails, onDecision }:{ item: Item; onOpenDetails:(i:Item, tab?: 'photos'|'prices'|'overview')=>void; onDecision:(id:number, decision:'approve'|'reject')=>void }){
  const images = (item.photos || []).map(p => fileUrl(p.path));
  const [approving, setApproving] = useState(false)
  const [rejecting, setRejecting] = useState(false)

  return (
    <Card>
      <div className="relative -m-4 mb-4">
        <ImageCarousel images={images} />
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="px-2 py-0.5 text-xs rounded-full bg-white/85 border">#{item.id}</span>
          <span className="px-2 py-0.5 text-xs rounded-full bg-white/85 border">{item.category_name || 'Без категории'}</span>
        </div>
      </div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-medium line-clamp-2">{item.title}</div>
          <div className="text-sm text-gray-500 mt-0.5">{item.address || 'Город не указан'}</div>
        </div>
        <div className="flex gap-1">
          <button className="px-2 py-1 text-sm rounded-lg border hover:bg-gray-50" onClick={()=>onOpenDetails(item, 'overview')}><Info className="inline h-4 w-4 mr-1" />Детали</button>
          <button className="px-2 py-1 text-sm rounded-lg border hover:bg-gray-50" onClick={()=>onOpenDetails(item, 'photos')}><Image className="inline h-4 w-4 mr-1" />Фото</button>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        {item.price_day != null && <span className="px-2 py-0.5 rounded-full bg-gray-100 border">{money(item.price_day)} / день</span>}
        {item.price_hour != null && <span className="px-2 py-0.5 rounded-full bg-gray-100 border">{money(item.price_hour)} / час</span>}
        {item.price_month != null && <span className="px-2 py-0.5 rounded-full bg-gray-100 border">{money(item.price_month)} / месяц</span>}
        {item.deposit && <span className="px-2 py-0.5 rounded-full bg-gray-50 border">Залог</span>}
      </div>
      {item.description && <div className="mt-3 text-sm text-gray-600 line-clamp-2">{item.description}</div>}
      <div className="mt-4 flex items-center gap-2">
        <button className="px-3 py-2 rounded-lg bg-green-600 text-white hover:opacity-90 disabled:opacity-50" disabled={approving} onClick={async ()=>{ setApproving(true); try{ await onDecision(item.id, 'approve') } finally { setApproving(false) } }}><BadgeCheck className="inline h-4 w-4 mr-1" />Одобрить</button>
        <button className="px-3 py-2 rounded-lg bg-red-600 text-white hover:opacity-90 disabled:opacity-50" disabled={rejecting} onClick={async ()=>{ setRejecting(true); try{ await onDecision(item.id, 'reject') } finally { setRejecting(false) } }}><XCircle className="inline h-4 w-4 mr-1" />Отклонить</button>
        <button className="ml-auto px-3 py-2 rounded-lg border hover:bg-gray-50" onClick={()=>onOpenDetails(item, 'photos')}><Eye className="inline h-4 w-4 mr-1" />Подробные фото</button>
      </div>
    </Card>
  )
}