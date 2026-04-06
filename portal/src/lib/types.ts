export type ItemStatus = 'draft' | 'published' | 'moderation' | 'archived'
export type ModerationStatus = 'pending' | 'assigned' | 'approved' | 'rejected' | 'ai_pending_classification' | 'ai_pending_creation' | 'ai_approved' | 'ai_rejected'
export type AvailabilityStatus = 'available' | 'reserved' | 'unavailable'

export type Section = { id:number; name:string }
export type Category = { id:number; name:string; section_id:number }
export type Subcategory = { id:number; name:string; category_id:number }

export type Photo = { id: number; path: string; is_main: boolean }

export type Item = {
  id: number
  title: string
  description?: string
  address: string
  price_hour?: number | null
  price_day?: number | null
  price_month?: number | null
  condition: string
  deposit: boolean
  tags?: string[] | null
  brand?: string | null
  serial_number?: string | null
  equipment_list?: string[] | null
  damage_description?: string | null
  status: ItemStatus
  moderation_status: ModerationStatus
  availability_status: AvailabilityStatus
  rejection_reason?: string | null
  created_at?: string
  updated_at?: string
  photos: Photo[]
  section_id?: number | null
  category_id?: number | null
  subcategory_id?: number | null
}

export type StatsByCategory = { category: string; count: number }
export type StatsByStatus = { status: string; count: number }

export type ModerationSetting = { moderation_mode: 'manual' | 'ai' }
