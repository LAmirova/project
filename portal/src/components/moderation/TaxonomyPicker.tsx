import { useEffect, useState } from 'react'
import api from '@/lib/api'
import type { Section, Category, Subcategory } from '@/lib/types'

type Props = {
  value: { section_id?: number|null; category_id?: number|null; subcategory_id?: number|null }
  onChange: (v: Props['value']) => void
}

export default function TaxonomyPicker({ value, onChange }: Props){
  const [sections, setSections] = useState<Section[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [subcategories, setSubcategories] = useState<Subcategory[]>([])
  const { section_id, category_id, subcategory_id } = value

  useEffect(() => { api.get('/admin/taxonomy/sections').then(r => setSections(r.data)) }, [])
  useEffect(() => {
    if(section_id) api.get('/admin/taxonomy/categories', { params:{ section_id }}).then(r => setCategories(r.data))
    else { setCategories([]); onChange({ section_id: null, category_id: null, subcategory_id: null }) }
  }, [section_id])
  useEffect(() => {
    if(category_id) api.get('/admin/taxonomy/subcategories', { params:{ category_id }}).then(r => setSubcategories(r.data))
    else { setSubcategories([]); onChange({ ...value, subcategory_id: null }) }
  }, [category_id])

  const createSection = async () => {
    const name = prompt('Название раздела'); if(!name) return
    const r = await api.post('/admin/taxonomy/sections', { name })
    setSections(prev => [...prev, r.data]); onChange({ section_id: r.data.id, category_id: null, subcategory_id: null })
  }
  const createCategory = async () => {
    if(!section_id) return alert('Сначала выберите раздел')
    const name = prompt('Название категории'); if(!name) return
    const r = await api.post('/admin/taxonomy/categories', { name, section_id })
    setCategories(prev => [...prev, r.data]); onChange({ ...value, category_id: r.data.id, subcategory_id: null })
  }
  const createSubcategory = async () => {
    if(!category_id) return alert('Сначала выберите категорию')
    const name = prompt('Название подкатегории'); if(!name) return
    const r = await api.post('/admin/taxonomy/subcategories', { name, category_id })
    setSubcategories(prev => [...prev, r.data]); onChange({ ...value, subcategory_id: r.data.id })
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-sm text-gray-500">Раздел</label>
          <button type="button" onClick={createSection} className="text-xs text-gray-600 hover:underline">Создать</button>
        </div>
        <select className="w-full rounded-lg border px-3 py-2"
          value={section_id ?? ''}
          onChange={e => onChange({ section_id: e.target.value ? Number(e.target.value) : null, category_id: null, subcategory_id: null })}>
          <option value="">— не выбрано —</option>
          {sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-sm text-gray-500">Категория</label>
          <button type="button" onClick={createCategory} className="text-xs text-gray-600 hover:underline">Создать</button>
        </div>
        <select className="w-full rounded-lg border px-3 py-2"
          value={category_id ?? ''}
          onChange={e => onChange({ ...value, category_id: e.target.value ? Number(e.target.value) : null, subcategory_id: null })}>
          <option value="">— не выбрано —</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-sm text-gray-500">Подкатегория</label>
          <button type="button" onClick={createSubcategory} className="text-xs text-gray-600 hover:underline">Создать</button>
        </div>
        <select className="w-full rounded-lg border px-3 py-2"
          value={subcategory_id ?? ''}
          onChange={e => onChange({ ...value, subcategory_id: e.target.value ? Number(e.target.value) : null })}>
          <option value="">— не выбрано —</option>
          {subcategories.map(sc => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
        </select>
      </div>
    </div>
  )
}
