// src/lib/uploader.ts
import { api, API_BASE, API_ORIGIN } from './api';

type UploadResult = string[];

function toAbsoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  if (pathOrUrl.startsWith('/')) return `${API_ORIGIN}${pathOrUrl}`;
  return `${API_BASE.replace(/\/+$/, '')}/${pathOrUrl.replace(/^\/+/, '')}`;
}

/** Читаем OpenAPI и ищем multipart/form-data аплоад */
async function discoverUploadInOpenAPI(): Promise<{ url: string; field: string } | null> {
  try {
    const candidates = [
      `${API_ORIGIN}/openapi.json`,
      `${API_BASE.replace(/\/+$/, '')}/openapi.json`,
      `/openapi.json`,
    ];
    let schema: any | null = null;
    for (const u of candidates) {
      try {
        const { data } = await api.get(u, { baseURL: '' }); // абсолютный запрос
        if (data?.paths) {
          schema = data;
          break;
        }
      } catch {}
    }
    if (!schema) return null;

    let best: { url: string; method: string; field: string; score: number } | null = null;

    for (const [p, ops] of Object.entries<any>(schema.paths || {})) {
      for (const [method, op] of Object.entries<any>(ops || {})) {
        const rb = op?.requestBody?.content?.['multipart/form-data'];
        if (!rb) continue;
        const props = rb.schema?.properties || {};
        const fields = Object.keys(props);
        const field = fields.find((k) => /files|photos|images|file/i.test(k)) || fields[0];
        if (!field) continue;
        const score =
          (/upload|photo|image|file/i.test(p) ? 10 : 0) + (method.toLowerCase() === 'post' ? 5 : 0);
        const abs = toAbsoluteUrl(p);
        if (!best || score > best.score) best = { url: abs, method, field, score };
      }
    }
    if (!best) return null;
    return { url: best.url, field: best.field };
  } catch {
    return null;
  }
}

export async function uploadFiles(files: File[] | FileList): Promise<UploadResult> {
  const fArr = Array.from(files as File[]);

  // 1) Явные переменные окружения (если заведёшь)
  const envUrl = (
    typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_UPLOAD_URL : undefined
  ) as string | undefined;
  const envField =
    ((typeof import.meta !== 'undefined'
      ? (import.meta as any).env?.VITE_UPLOAD_FIELD
      : undefined) as string | undefined) || 'files';
  if (envUrl) {
    const fd = new FormData();
    fArr.forEach((f) => fd.append(envField, f));
    const { data } = await api.post(envUrl, fd, { isFormData: true, baseURL: '' });
    if (Array.isArray(data)) return data as string[];
    if (data?.urls && Array.isArray(data.urls)) return data.urls;
    if (data?.files && Array.isArray(data.files)) return data.files;
  }

  // 2) OpenAPI discovery
  const discovered = await discoverUploadInOpenAPI();
  if (discovered) {
    const fd = new FormData();
    fArr.forEach((f) => fd.append(discovered.field, f));
    const { data } = await api.post(discovered.url, fd, { isFormData: true, baseURL: '' });
    if (Array.isArray(data)) return data as string[];
    if (data?.urls && Array.isArray(data.urls)) return data.urls;
    if (data?.files && Array.isArray(data.files)) return data.files;
  }

  // 3) Fallback-пути
  const fallback: Array<[string, string]> = [
    ['/api/upload', 'files'],
    ['/api/uploads', 'files'],
    ['/api/files', 'files'],
    ['/api/media', 'files'],
    ['/api/images', 'images'],
    ['/api/photos', 'photos'],
    ['/api/admin/upload', 'files'],
    ['/api/admin/uploads', 'files'],
    ['/api/admin/images', 'images'],
    ['/api/admin/photos', 'photos'],
    ['/api/items/upload', 'files'],
    ['/api/items/photos', 'photos'],
  ];

  for (const [url, field] of fallback) {
    try {
      const fd = new FormData();
      fArr.forEach((f) => fd.append(field, f));
      const { data } = await api.post(url, fd, { isFormData: true, baseURL: '' });
      if (Array.isArray(data)) return data as string[];
      if (data?.urls && Array.isArray(data.urls)) return data.urls;
      if (data?.files && Array.isArray(data.files)) return data.files;
    } catch {}
  }

  return [];
}
