// src/api/http.ts
// Чистый HTTP-клиент (fetch). Никаких UI-зависимостей.

export const API_BASE =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_BASE?.replace(/\/$/, '')) ||
  '/api';

/**
 * Происхождение (origin) API — без /api. Нужно, чтобы собирать абсолютные URL файлов.
 */
export const API_ORIGIN = (() => {
  if (!API_BASE) return '';
  try {
    if (API_BASE.startsWith('http://') || API_BASE.startsWith('https://')) {
      const u = new URL(API_BASE);
      return u.origin;
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
  } catch {
    // ignore
  }
  return '';
})();

/** Собрать абсолютный URL для файла (фото, договор и т.п.) */
export function fileUrl(path: string | null | undefined): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const base = API_ORIGIN || '';
  const needsSlash = !path.startsWith('/');
  return `${base}${needsSlash ? '/' : ''}${path}`;
}

export type RequestOptions = {
  params?: Record<string, any>;
  baseURL?: string; // по умолчанию API_BASE
  absoluteBase?: string; // '' => абсолютный URL, без префикса API_BASE
  isFormData?: boolean;
  headers?: Record<string, string>;
};

function toQuery(params?: Record<string, any>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) {
      v.forEach((vv) => sp.append(k, String(vv)));
    } else {
      sp.set(k, String(v));
    }
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

function authHeaders(): Record<string, string> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

function buildUrl(path: string, opts?: RequestOptions): string {
  const base = opts?.absoluteBase ?? (opts?.baseURL === '' ? '' : opts?.baseURL ?? API_BASE);

  if (/^https?:\/\//i.test(path)) {
    return `${path}${toQuery(opts?.params)}`;
  }

  const needsSlash = !(path.startsWith('/') || base === '');
  return `${base}${needsSlash ? '/' : ''}${path}${toQuery(opts?.params)}`;
}

async function doRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: any,
  options: RequestOptions = {},
): Promise<{ data: T }>
{
  const url = buildUrl(path, options);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...authHeaders(),
    ...(options.headers || {}),
  };

  const init: RequestInit = {
    method,
    credentials: 'include',
    headers,
  };

  if (method !== 'GET' && method !== 'DELETE') {
    if (body instanceof FormData || options.isFormData) {
      (init as any).body = body;
    } else if (body !== undefined) {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json';
      (init as any).body = JSON.stringify(body);
    }
  }

  const res = await fetch(url, init);
  const text = await res.text();

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    let meta: any = null;

    if (text) {
      try {
        const json = JSON.parse(text);
        meta = json;
        const m = (json as any).detail ?? (json as any).error ?? (json as any).message;
        if (typeof m === 'string' && m.trim()) message = m;
      } catch {
        if (text.trim()) message = text.trim();
      }
    }

    const err = new Error(message) as Error & { meta?: any; status?: number };
    err.meta = meta;
    err.status = res.status;
    throw err;
  }

  if (!text) {
    return { data: undefined as unknown as T };
  }

  try {
    return { data: JSON.parse(text) as T };
  } catch {
    return { data: text as unknown as T };
  }
}

/** Упрощённый axios-подобный клиент */
export const http = {
  get<T = any>(path: string, opts?: RequestOptions) {
    return doRequest<T>('GET', path, undefined, opts);
  },
  post<T = any>(path: string, body?: any, opts?: RequestOptions) {
    return doRequest<T>('POST', path, body, opts);
  },
  put<T = any>(path: string, body?: any, opts?: RequestOptions) {
    return doRequest<T>('PUT', path, body, opts);
  },
  patch<T = any>(path: string, body?: any, opts?: RequestOptions) {
    return doRequest<T>('PATCH', path, body, opts);
  },
  delete<T = any>(path: string, opts?: RequestOptions) {
    return doRequest<T>('DELETE', path, undefined, opts);
  },
};
