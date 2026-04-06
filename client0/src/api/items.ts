import type { Item } from '@/types';
import { http } from './http';

export type ListItemsParams = {
  q?: string;
  section_id?: number;
  category_id?: number;
  subcategory_id?: number;
  city?: string;
  sort?: string;
  offset?: number;
  limit?: number;
};

export type UploadItemPayload = {
  id?: number;
  title: string;
  description?: string;
  address?: string;
  section_id?: number;
  category_id?: number;
  subcategory_id?: number;
  price_hour?: number | null;
  price_day?: number | null;
  price_month?: number | null;
  condition?: 'new' | 'used';
  deposit?: boolean;
  tags?: string[] | null;
  brand?: string | null;
  serial_number?: string | null;
};

function toFormData(payload: Record<string, any>, files?: { cardPhotos?: File[]; detailPhotos?: File[] }) {
  const fd = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    if (value instanceof File) {
      fd.append(key, value);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((v) => fd.append(key, String(v)));
      return;
    }
    fd.append(key, String(value));
  });

  (files?.cardPhotos ?? []).forEach((f) => fd.append('card_photos', f));
  (files?.detailPhotos ?? []).forEach((f) => fd.append('detail_photos', f));
  return fd;
}

export async function listItems(params: ListItemsParams = {}): Promise<{ total?: number; items: Item[] } | Item[]> {
  const { data } = await http.get<any>('/items', { params });
  return data;
}

export async function getItem(id: number): Promise<Item> {
  const { data } = await http.get<Item>(`/items/${id}`);
  return data;
}

export async function contactOwner(itemId: number): Promise<{ chat_id: number }> {
  const { data } = await http.post<{ chat_id: number }>(`/items/${itemId}/contact-owner`);
  return data;
}

export async function deleteItem(id: number): Promise<void> {
  await http.delete(`/items/${id}`);
}

/**
 * Создать/обновить объявление.
 *
 * Бэкенд в legacy использует POST /items и принимает либо FormData,
 * либо payload + массивы card_photos/detail_photos.
 */
export async function uploadItem(payload: UploadItemPayload, files?: { cardPhotos?: File[]; detailPhotos?: File[] }): Promise<any> {
  const fd = toFormData(payload as any, files);
  const { data } = await http.post<any>('/items', fd, { isFormData: true });
  return data;
}
