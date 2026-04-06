export function fileUrl(p?: string) {
  if (!p) return '';
  if (/^https?:\/\//i.test(p)) return p;

  // Базовый хост: либо VITE_FILES_BASE_URL, либо API без /api
  const api = (import.meta.env.VITE_API_BASE_URL as string) || '';
  const base =
    (import.meta.env.VITE_FILES_BASE_URL as string) ||
    api.replace(/\/api\/?$/, '');

  const normalized = p.startsWith('/') ? p : `/${p}`;
  return `${base}${normalized}`;
}
