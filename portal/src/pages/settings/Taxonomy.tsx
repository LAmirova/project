/** @format UTF-8 */
import { useEffect, useMemo, useState } from 'react'
import api from '@/lib/api'
import type { Section, Category, Subcategory } from '@/lib/types'

export default function TaxonomySettings() {
  const [sections, setSections] = useState<Section[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [subcategories, setSubcategories] = useState<Subcategory[]>([])

  const [sectionId, setSectionId] = useState<number | ''>('')
  const [categoryId, setCategoryId] = useState<number | ''>('')

  const [sectionName, setSectionName] = useState('')
  const [categoryName, setCategoryName] = useState('')
  const [subcategoryName, setSubcategoryName] = useState('')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [qSections, setQSections] = useState('')
  const [qCategories, setQCategories] = useState('')
  const [qSubcategories, setQSubcategories] = useState('')

  const filteredSections = useMemo(
    () => sections.filter(s => s.name.toLowerCase().includes(qSections.toLowerCase())),
    [sections, qSections]
  )
  const filteredCategories = useMemo(
    () => categories.filter(c => c.name.toLowerCase().includes(qCategories.toLowerCase())),
    [categories, qCategories]
  )
  const filteredSubcategories = useMemo(
    () => subcategories.filter(sc => sc.name.toLowerCase().includes(qSubcategories.toLowerCase())),
    [subcategories, qSubcategories]
  )

  useEffect(() => {
    fetchSections()
  }, [])

  useEffect(() => {
    if (sectionId) fetchCategories(Number(sectionId))
    else {
      setCategories([])
      setCategoryId('')
      setSubcategories([])
    }
  }, [sectionId])

  useEffect(() => {
    if (categoryId) fetchSubcategories(Number(categoryId))
    else setSubcategories([])
  }, [categoryId])

  async function fetchSections() {
    try {
      const r = await api.get('/admin/taxonomy/sections')
      setSections(r.data)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e.message)
    }
  }

  async function fetchCategories(secId: number) {
    try {
      const r = await api.get('/admin/taxonomy/categories', { params: { section_id: secId } })
      setCategories(r.data)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e.message)
    }
  }

  async function fetchSubcategories(catId: number) {
    try {
      const r = await api.get('/admin/taxonomy/subcategories', { params: { category_id: catId } })
      setSubcategories(r.data)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e.message)
    }
  }

  async function onCreateSection(e: React.FormEvent) {
    e.preventDefault()
    if (!sectionName.trim()) return
    setLoading(true)
    try {
      const r = await api.post('/admin/taxonomy/sections', { name: sectionName.trim() })
      setSections(prev => [...prev, r.data])
      setSectionName('')
      setSectionId(r.data.id)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e.message)
    } finally {
      setLoading(false)
    }
  }

  async function onCreateCategory(e: React.FormEvent) {
    e.preventDefault()
    if (!categoryName.trim() || !sectionId) return
    setLoading(true)
    try {
      const r = await api.post('/admin/taxonomy/categories', {
        name: categoryName.trim(),
        section_id: Number(sectionId),
      })
      setCategories(prev => [...prev, r.data])
      setCategoryName('')
      setCategoryId(r.data.id)
    } catch (e: any) {
      setError(e?.response?.data?.detail || e.message)
    } finally {
      setLoading(false)
    }
  }

  async function onCreateSubcategory(e: React.FormEvent) {
    e.preventDefault()
    if (!subcategoryName.trim() || !categoryId) return
    setLoading(true)
    try {
      const r = await api.post('/admin/taxonomy/subcategories', {
        name: subcategoryName.trim(),
        category_id: Number(categoryId),
      })
      setSubcategories(prev => [...prev, r.data])
      setSubcategoryName('')
    } catch (e: any) {
      setError(e?.response?.data?.detail || e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="space-y-6"
      style={{ fontFamily: 'Inter, system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif' }}
    >
      <div>
        <h1 className="text-2xl font-bold">Таксономия</h1>
        <p className="text-gray-600">Создание разделов, категорий и подкатегорий вручную</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-xl">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* -------- Разделы -------- */}
        <section className="bg-white border rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Разделы</h2>
            <input
              className="px-2 py-1 text-sm border rounded-lg"
              placeholder="Поиск..."
              value={qSections}
              onChange={e => setQSections(e.target.value)}
            />
          </div>

          <form onSubmit={onCreateSection} className="flex gap-2 mb-3">
            <input
              className="flex-1 border rounded-lg px-3 py-2"
              placeholder="Название раздела"
              value={sectionName}
              onChange={e => setSectionName(e.target.value)}
            />
            <button disabled={loading} className="px-3 py-2 rounded-lg bg-gray-900 text-white">
              Создать
            </button>
          </form>

          <ul className="space-y-1 max-h-72 overflow-auto">
            {filteredSections.map(s => (
              <li key={s.id}>
                <button
                  type="button"
                  className={`w-full text-left px-2 py-1 rounded-lg ${
                    sectionId === s.id ? 'bg-gray-200 font-medium' : 'hover:bg-gray-100'
                  }`}
                  onClick={() => {
                    setSectionId(s.id)
                    setCategoryId('')
                  }}
                >
                  #{s.id} — {s.name}
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* -------- Категории -------- */}
        <section className="bg-white border rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Категории</h2>
            <input
              className="px-2 py-1 text-sm border rounded-lg"
              placeholder="Поиск..."
              value={qCategories}
              onChange={e => setQCategories(e.target.value)}
            />
          </div>

          <form onSubmit={onCreateCategory} className="flex gap-2 mb-3">
            <select
              className="border rounded-lg px-3 py-2"
              value={sectionId as any}
              onChange={e => setSectionId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">Раздел...</option>
              {sections.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              className="flex-1 border rounded-lg px-3 py-2"
              placeholder="Название категории"
              value={categoryName}
              onChange={e => setCategoryName(e.target.value)}
            />
            <button
              disabled={loading || !sectionId}
              className="px-3 py-2 rounded-lg bg-gray-900 text-white"
            >
              Создать
            </button>
          </form>

          {sectionId ? (
            <ul className="space-y-1 max-h-72 overflow-auto">
              {filteredCategories.map(c => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={`w-full text-left px-2 py-1 rounded-lg ${
                      categoryId === c.id ? 'bg-gray-200 font-medium' : 'hover:bg-gray-100'
                    }`}
                    onClick={() => setCategoryId(c.id)}
                  >
                    #{c.id} — {c.name}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-sm text-gray-500">Сначала выберите раздел</div>
          )}
        </section>

        {/* -------- Подкатегории -------- */}
        <section className="bg-white border rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Подкатегории</h2>
            <input
              className="px-2 py-1 text-sm border rounded-lg"
              placeholder="Поиск..."
              value={qSubcategories}
              onChange={e => setQSubcategories(e.target.value)}
            />
          </div>

          <form onSubmit={onCreateSubcategory} className="flex gap-2 mb-3">
            <select
              className="border rounded-lg px-3 py-2"
              value={categoryId as any}
              onChange={e => setCategoryId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">Категория...</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              className="flex-1 border rounded-lg px-3 py-2"
              placeholder="Название подкатегории"
              value={subcategoryName}
              onChange={e => setSubcategoryName(e.target.value)}
            />
            <button
              disabled={loading || !categoryId}
              className="px-3 py-2 rounded-lg bg-gray-900 text-white"
            >
              Создать
            </button>
          </form>

          {categoryId ? (
            <ul className="space-y-1 max-h-72 overflow-auto">
              {filteredSubcategories.map(sc => (
                <li key={sc.id} className="px-2 py-1 rounded-lg hover:bg-gray-100">
                  #{sc.id} — {sc.name}
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-sm text-gray-500">Сначала выберите категорию</div>
          )}
        </section>
      </div>
    </div>
  )
}
