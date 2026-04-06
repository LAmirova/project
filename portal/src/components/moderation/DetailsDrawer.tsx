import { useEffect, useMemo, useState } from 'react'
import { Item } from '@/lib/types'
import Card from '@/components/Card'
import ImageCarousel from './ImageCarousel'
import Lightbox from './Lightbox'
import { fileUrl } from '@/lib/files'
import TaxonomyPicker from './TaxonomyPicker'
import api from '@/lib/api'

function money(n: number | null | undefined) {
  if (n == null) return '—'
  try {
    return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' }).format(n)
  } catch {
    return `${n} ₽`
  }
}

type TabKey = 'overview' | 'photos' | 'prices' | 'attributes' | 'seller' | 'moderation'

export default function DetailsDrawer({
  open,
  onClose,
  item,
  initialTab = 'overview'
}: {
  open: boolean
  onClose: () => void
  item: Item | null
  initialTab?: TabKey
}) {
  const [tab, setTab] = useState<TabKey>(initialTab)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState(0)

  // Таксономия для вкладки "Модерация"
  const [taxonomy, setTaxonomy] = useState<{
    section_id: number | null
    category_id: number | null
    subcategory_id: number | null
  }>({
    section_id: item?.section_id ?? null,
    category_id: item?.category_id ?? null,
    subcategory_id: item?.subcategory_id ?? null
  })

  const [savingTax, setSavingTax] = useState(false)
  const [approving, setApproving] = useState(false)
  const [rejecting, setRejecting] = useState(false)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab, open])

  // Сброс локальной таксономии при смене объявления
  useEffect(() => {
    setTaxonomy({
      section_id: item?.section_id ?? null,
      category_id: item?.category_id ?? null,
      subcategory_id: item?.subcategory_id ?? null
    })
  }, [item?.id])

  const images = useMemo(() => (item?.photos || []).map((p) => fileUrl(p.path)), [item?.photos])

  if (!open || !item) return null

  const saveTaxonomy = async () => {
    if (!item) return
    setSavingTax(true)
    try {
      await api.patch(`/admin/items/${item.id}/taxonomy`, taxonomy)
      // простая обратная связь, если нет тостов
      // eslint-disable-next-line no-alert
      alert('Таксономия сохранена')
    } catch (e: any) {
      // eslint-disable-next-line no-alert
      alert(e?.response?.data?.detail || 'Не удалось сохранить таксономию')
    } finally {
      setSavingTax(false)
    }
  }

  const approveItem = async () => {
    if (!item) return
    if (!taxonomy.section_id || !taxonomy.category_id || !taxonomy.subcategory_id) {
      // eslint-disable-next-line no-alert
      alert('Назначьте Раздел, Категорию и Подкатегорию перед одобрением')
      return
    }
    setApproving(true)
    try {
      // безопасно: сперва убедимся, что таксономия применена
      await api.patch(`/admin/items/${item.id}/taxonomy`, taxonomy)
      await api.post(`/admin/items/${item.id}/approve`)
      onClose?.()
    } catch (e: any) {
      // eslint-disable-next-line no-alert
      alert(e?.response?.data?.detail || 'Не удалось одобрить объявление')
    } finally {
      setApproving(false)
    }
  }

  const rejectItem = async () => {
    if (!item) return
    const reason = prompt('Причина отклонения (обязательно)')?.trim()
    if (!reason) {
      alert('Укажите причину отклонения')
      return
    }
    setRejecting(true)
    try {
      await api.post(`/admin/items/${item.id}/reject`, { reason })
      onClose?.()
    } catch (e: any) {
    alert(e?.response?.data?.detail || 'Не удалось отклонить объявление')
    } finally {
      setRejecting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="absolute right-0 top-0 h-full w-full max-w-[860px] bg-white shadow-2xl flex flex-col">
        <div className="p-4 border-b flex items-center justify-between">
          <div className="font-semibold truncate pr-3">{item.title}</div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
            <span className="px-2 py-0.5 rounded-full bg-gray-100 border">ID: {item.id}</span>
            {item.section_name && (
              <span className="px-2 py-0.5 rounded-full bg-gray-100 border">{item.section_name}</span>
            )}
            {item.category_name && (
              <span className="px-2 py-0.5 rounded-full bg-gray-100 border">{item.category_name}</span>
            )}
            {item.subcategory_name && (
              <span className="px-2 py-0.5 rounded-full bg-gray-100 border">
                {item.subcategory_name}
              </span>
            )}
            {item.moderation_status && (
              <span className="px-2 py-0.5 rounded-full bg-gray-100 border">
                Модерация: {item.moderation_status}
              </span>
            )}
          </div>
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          <div className="flex flex-wrap gap-2 mb-4">
            {(['overview', 'photos', 'prices', 'attributes', 'seller', 'moderation'] as TabKey[]).map(
              (t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-3 py-1.5 rounded-lg border text-sm ${
                    tab === t ? 'bg-gray-900 text-white' : 'hover:bg-gray-50'
                  }`}
                >
                  {t === 'overview'
                    ? 'Сводка'
                    : t === 'photos'
                    ? 'Фото'
                    : t === 'prices'
                    ? 'Цены'
                    : t === 'attributes'
                    ? 'Характеристики'
                    : t === 'seller'
                    ? 'Продавец'
                    : 'Модерация'}
                </button>
              )
            )}
          </div>

          {tab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ImageCarousel images={images} withThumbs />
              <div className="space-y-3">
                {item.address && <div className="text-gray-600">{item.address}</div>}
                {item.description && (
                  <div className="text-sm leading-relaxed whitespace-pre-wrap">{item.description}</div>
                )}
                <div className="flex flex-wrap gap-2">
                  {item.price_hour != null && (
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 border">
                      {money(item.price_hour)} / час
                    </span>
                  )}
                  {item.price_day != null && (
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 border">
                      {money(item.price_day)} / день
                    </span>
                  )}
                  {item.price_month != null && (
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 border">
                      {money(item.price_month)} / месяц
                    </span>
                  )}
                  {item.deposit && (
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 border">Залог</span>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setTab('photos')}
                    className="px-3 py-2 rounded-lg border hover:bg-gray-50"
                  >
                    Подробные фото
                  </button>
                  <button
                    onClick={() => setTab('prices')}
                    className="px-3 py-2 rounded-lg border hover:bg-gray-50"
                  >
                    Все цены
                  </button>
                  <button
                    onClick={() => setTab('moderation')}
                    className="px-3 py-2 rounded-lg border hover:bg-gray-50"
                  >
                    К модерации
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'photos' && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {images.map((src, i) => (
                <button
                  key={src + i}
                  onClick={() => {
                    setLightboxIndex(i)
                    setLightboxOpen(true)
                  }}
                  className="group relative aspect-square overflow-hidden rounded-xl"
                >
                  <img
                    src={src}
                    alt="Фото"
                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10" />
                </button>
              ))}
              {images.length === 0 && <div className="text-sm text-gray-500">Нет фотографий</div>}
              <Lightbox
                open={lightboxOpen}
                onClose={() => setLightboxOpen(false)}
                images={images}
                startIndex={lightboxIndex}
              />
            </div>
          )}

          {tab === 'prices' && (
            <Card title="Структура цен">
              <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
                <div className="text-gray-500">Почасовая</div>
                <div className="font-medium">{money(item.price_hour)}</div>
                <div className="text-gray-500">Посуточная</div>
                <div className="font-medium">{money(item.price_day)}</div>
                <div className="text-gray-500">Помесячная</div>
                <div className="font-medium">{money(item.price_month)}</div>
                <div className="text-gray-500">Залог</div>
                <div className="font-medium">{item.deposit ? 'Да' : 'Нет'}</div>
              </div>
            </Card>
          )}

          {tab === 'attributes' && (
            <div className="space-y-4">
              <Card title="Характеристики">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="text-gray-500">Состояние</div>
                  <div className="font-medium">{item.condition || '—'}</div>

                  <div className="text-gray-500">Доступность</div>
                  <div className="font-medium">{item.availability_status || '—'}</div>

                  <div className="text-gray-500">Статус</div>
                  <div className="font-medium">{item.status || '—'}</div>

                  <div className="text-gray-500">Модерация</div>
                  <div className="font-medium">{item.moderation_status || '—'}</div>

                  <div className="text-gray-500">Раздел</div>
                  <div className="font-medium">{item.section_name || '—'}</div>

                  <div className="text-gray-500">Категория</div>
                  <div className="font-medium">{item.category_name || '—'}</div>

                  <div className="text-gray-500">Подкатегория</div>
                  <div className="font-medium">{item.subcategory_name || '—'}</div>
                </div>
              </Card>

              <Card title="Паспорт изделия">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="text-gray-500">Бренд</div>
                  <div className="font-medium">{(item as any).brand ?? '—'}</div>

                  <div className="text-gray-500">Серийный №</div>
                  <div className="font-medium">{(item as any).serial_number ?? '—'}</div>

                  <div className="text-gray-500">Комплектация</div>
                  <div className="font-medium">
                    {Array.isArray((item as any).equipment_list) &&
                    (item as any).equipment_list.length > 0
                      ? (item as any).equipment_list.join(', ')
                      : '—'}
                  </div>

                  <div className="text-gray-500">Повреждения</div>
                  <div className="font-medium">{(item as any).damage_description ?? '—'}</div>

                  <div className="text-gray-500">Теги</div>
                  <div className="font-medium">
                    {Array.isArray((item as any).tags) && (item as any).tags.length > 0
                      ? (item as any).tags.join(', ')
                      : '—'}
                  </div>

                  <div className="text-gray-500">Адрес</div>
                  <div className="font-medium">{item.address || '—'}</div>
                </div>
              </Card>

              <Card title="Описание">
                <div className="text-sm leading-relaxed whitespace-pre-wrap">
                  {item.description || '—'}
                </div>
              </Card>
            </div>
          )}

          {tab === 'seller' && (
            <Card title="Продавец">
              <div className="text-sm text-gray-600">
                Интегрируйте поля продавца, если API их возвращает.
              </div>
            </Card>
          )}

          {tab === 'moderation' && (
            <div className="space-y-4">
              <Card title="Категоризация (Раздел → Категория → Подкатегория)">
                <TaxonomyPicker value={taxonomy} onChange={setTaxonomy} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={saveTaxonomy}
                    disabled={savingTax}
                    className={`px-3 py-2 rounded-lg border ${
                      savingTax ? 'opacity-60 cursor-not-allowed' : 'hover:bg-gray-50'
                    }`}
                  >
                    {savingTax ? 'Сохранение…' : 'Сохранить таксономию'}
                  </button>
                  <button
                    onClick={approveItem}
                    disabled={approving}
                    className={`px-3 py-2 rounded-lg text-white ${
                      approving ? 'bg-green-500/70 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'
                    }`}
                  >
                    {approving ? 'Одобрение…' : 'Одобрить'}
                  </button>
                  <button
                    onClick={rejectItem}
                    disabled={rejecting}
                    className={`px-3 py-2 rounded-lg text-white ${
                      rejecting ? 'bg-red-500/70 cursor-not-allowed' : 'bg-red-600 hover:bg-red-700'
                    }`}
                  >
                    {rejecting ? 'Отклонение…' : 'Отклонить'}
                  </button>
                </div>
              </Card>

              <Card title="Предпросмотр карточки">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <ImageCarousel images={images} withThumbs />
                  <div className="space-y-2 text-sm">
                    <div className="text-gray-800 font-medium">{item.title}</div>
                    {item.description && (
                      <div className="text-gray-600 whitespace-pre-wrap">{item.description}</div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {item.price_day != null && (
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 border">
                          {money(item.price_day)} / день
                        </span>
                      )}
                      {item.deposit && (
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 border">Залог</span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500">
                      {taxonomy.section_id ? 'Раздел выбран • ' : 'Раздел не выбран • '}
                      {taxonomy.category_id ? 'Категория выбрана • ' : 'Категория не выбрана • '}
                      {taxonomy.subcategory_id ? 'Подкатегория выбрана' : 'Подкатегория не выбрана'}
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
