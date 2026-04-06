// ------------------------------- src/lib/api.ts -------------------------------
import type {
  Deal,
  DealListResponse,
  DealSettlementResponse,
  DealPriceOffer,
  DealPriceOfferCreate,
  SignMethod,
} from './types';

/**
 * Базовый URL API.
 */
export const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta as any).env?.VITE_API_BASE?.replace(/\/$/, '')) ||
  '/api';

/**
 * Происхождение (origin) API — без /api.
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

/* --------------------------- низкоуровневый клиент --------------------------- */

export type RequestOptions = {
  params?: Record<string, any>;
  baseURL?: string; // по умолчанию API_BASE
  absoluteBase?: string; // '' => абсолютный URL, без префикса API_BASE
  isFormData?: boolean;
  headers?: Record<string, string>; // дополнительные заголовки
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
  const base = opts?.absoluteBase ?? (opts?.baseURL === '' ? '' : (opts?.baseURL ?? API_BASE));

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
): Promise<{ data: T }> {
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
      // для FormData не ставим Content-Type вручную — браузер проставит boundary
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
        const m = json.detail ?? json.error ?? json.message;
        if (typeof m === 'string' && m.trim()) {
          message = m;
        }
      } catch {
        if (text.trim()) {
          message = text.trim();
        }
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
    const json = JSON.parse(text);
    return { data: json as T };
  } catch {
    return { data: text as unknown as T };
  }
}

/** Упрощённый axios-подобный клиент */
export const api = {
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

/* -------------------------------- Deals -------------------------------- */

/** Создать новую сделку: POST /deals */
export async function createDeal(payload: {
  item_id: number;
  start_at: string;
  end_at: string;
  /** Можно не передавать — бэкенд сам выберет подходящий тариф по длительности и тарифам предмета */
  tariff_type?: string;
}): Promise<Deal> {
  const { data } = await api.post<Deal>('/deals', payload);
  return data;
}

/** Получить полную карточку сделки: GET /deals/{id} */
export async function getDeal(id: number): Promise<Deal> {
  const { data } = await api.get<Deal>(`/deals/${id}`);
  return data;
}

/** Получить сделку по чату: GET /deals/by-chat/{chat_id} */
export async function getDealByChat(chatId: number): Promise<Deal | null> {
  const { data } = await api.get<Deal | null>(`/deals/by-chat/${chatId}`);
  return data;
}

/** Список сделок: GET /deals?role=&status=&offset=&limit= */
export async function listDeals(
  params: {
    role?: 'owner' | 'renter';
    status?: string;
    offset?: number;
    limit?: number;
  } = {},
): Promise<DealListResponse> {
  const qs: Record<string, any> = {};
  if (params.role) qs.role = params.role;
  if (params.status) qs.status = params.status;
  if (params.offset != null) qs.offset = params.offset;
  if (params.limit != null) qs.limit = params.limit;

  const { data } = await api.get<DealListResponse>('/deals', { params: qs });
  return data;
}

/** Решение владельца по сделке: POST /deals/{id}/owner-decision */
export async function ownerDecision(dealId: number, accept: boolean): Promise<Deal> {
  const { data } = await api.post<Deal>(`/deals/${dealId}/owner-decision`, {
    accept,
  });
  return data;
}

/** Выбор способа подписи: POST /deals/{id}/sign-method */
export async function chooseSignMethod(dealId: number, method: SignMethod): Promise<Deal> {
  const { data } = await api.post<Deal>(`/deals/${dealId}/sign-method`, { sign_method: method });
  return data;
}

/** Скачать договор: GET /deals/{id}/contract */
export function downloadContract(dealId: number): void {
  const url = buildUrl(`/deals/${dealId}/contract`, {});
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener');
  }
}

/** Загрузка подписанного/бумажного договора: POST /deals/{id}/documents/contract/manual-upload */
export async function manualUploadContract(dealId: number, file: File): Promise<Deal> {
  const fd = new FormData();
  // имя поля должно совпадать с signed_file в FastAPI-эндпоинте
  fd.append('signed_file', file);
  const { data } = await api.post<Deal>(`/deals/${dealId}/documents/contract/manual-upload`, fd, {
    isFormData: true,
  });
  return data;
}

/** Старый эндпоинт загрузки подписанного договора (на всякий случай) */
export async function uploadSignedContract(dealId: number, file: File): Promise<Deal> {
  // прокидываем на актуальный ручной upload
  return manualUploadContract(dealId, file);
}

/** СОЗДАТЬ сессию подписи для сделки: POST /sign/deal/{dealId}/session */
export async function createDealSignSession(
  dealId: number,
  role: 'owner' | 'renter',
): Promise<{ public_url: string; token: string; session_id: number }> {
  const { data } = await api.post<{
    public_url: string;
    token: string;
    session_id: number;
  }>(`/sign/deal/${dealId}/session`, { role });
  return data;
}

/* -------- публичный SMS-флоу по токену -------- */

export type SignPublicInfo = {
  status: string;
  file_name: string;
  file_hash: string;
  created_at: string;
  expires_at: string | null;
  allow_download_url: string; // относительный URL файла
};

/** Получить информацию по публичной сессии подписи: GET /sign/public/{token} */
export async function getSignPublicInfo(token: string): Promise<SignPublicInfo> {
  const { data } = await api.get<SignPublicInfo>(`/sign/public/${token}`);
  return data;
}

/** Скачать файл договора в публичном флоу: GET /sign/public/{token}/file */
export function downloadSignPublicFile(token: string): void {
  const url = buildUrl(`/sign/public/${token}/file`, {});
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener');
  }
}

/** запросить повторный код подписи (по токену): POST /sign/send-code */
export async function sendSignCode(token: string): Promise<void> {
  await api.post(`/sign/send-code`, { token });
}

/** проверить код подписи (по токену): POST /sign/verify */
export async function verifySignCode(token: string, code: string): Promise<void> {
  await api.post(`/sign/verify`, { token, code });
}

/** Финализировать подпись (по токену): POST /sign/finalize */
export async function finalizeSign(token: string): Promise<Deal | { ok: true }> {
  // Бэкенд для /sign/finalize возвращает обычный JSON {"ok": true},
  // но на всякий случай тип расширен.
  const { data } = await api.post<Deal | { ok: true }>(`/sign/finalize`, { token });
  return data;
}

/** Решение по handover (выдача вещи) */
export async function handoverDecision(
  dealId: number,
  payload: { status: 'ok' | 'issues' | 'decline'; comment?: string },
): Promise<Deal> {
  // Маппим на HandoverDecision { kind, notes }
  const body = {
    kind: payload.status,
    notes: payload.comment,
  };
  const { data } = await api.post<Deal>(`/deals/${dealId}/handover/decision`, body);
  return data;
}

/** Инициация возврата: POST /deals/{id}/return/init */
export async function initReturn(dealId: number): Promise<Deal> {
  const { data } = await api.post<Deal>(`/deals/${dealId}/return/init`);
  return data;
}

// обратная совместимость со старым именем
export const startReturn = initReturn;

/** Подтверждение возврата: POST /deals/{id}/return/confirm */
export async function confirmReturn(
  dealId: number,
  _payload?: { status: 'ok' | 'issues'; comment?: string },
): Promise<Deal> {
  // Бэкенду тело не нужно — достаточно факта вызова от стороны сделки
  const { data } = await api.post<Deal>(`/deals/${dealId}/return/confirm`, undefined);
  return data;
}

/** Отмена сделки с причиной: POST /deals/{id}/cancel */
export async function cancelDeal(dealId: number, reason: string): Promise<Deal> {
  // Эндпоинт ожидает reason как form-data
  const fd = new FormData();
  fd.append('reason', reason);
  const { data } = await api.post<Deal>(`/deals/${dealId}/cancel`, fd, { isFormData: true });
  return data;
}

/** Загрузка медиа по сделке (выдача/возврат): POST /deals/{id}/return/media */
export async function uploadDealMedia(
  dealId: number,
  phase: 'handover' | 'return',
  files: File[],
): Promise<void> {
  if (!files.length) return;

  // Бэкенд ждёт phase и image в теле form-data, один файл за раз
  for (const file of files) {
    const fd = new FormData();
    fd.append('phase', phase);
    fd.append('image', file);
    await api.post(`/deals/${dealId}/return/media`, fd, { isFormData: true });
  }
}

/** Получить settlement-состояние сделки: GET /deals/{id}/settlement */
export async function getDealSettlement(id: number): Promise<DealSettlementResponse> {
  const { data } = await api.get<DealSettlementResponse>(`/deals/${id}/settlement`);
  return data;
}

/* -------------------------- Deal price offers -------------------------- */

export async function listDealPriceOffers(dealId: number): Promise<DealPriceOffer[]> {
  const { data } = await api.get<DealPriceOffer[]>(`/deals/${dealId}/price-offers`);
  return data;
}

export async function createDealPriceOffer(
  dealId: number,
  payload: DealPriceOfferCreate,
): Promise<DealPriceOffer> {
  const { data } = await api.post<DealPriceOffer>(`/deals/${dealId}/price-offers`, payload);
  return data;
}

export async function acceptDealPriceOffer(dealId: number, offerId: number): Promise<Deal> {
  const { data } = await api.post<Deal>(`/deals/${dealId}/price-offers/${offerId}/accept`);
  return data;
}

export async function rejectDealPriceOffer(dealId: number, offerId: number): Promise<Deal> {
  const { data } = await api.post<Deal>(`/deals/${dealId}/price-offers/${offerId}/reject`);
  return data;
}

/** Проверить KYC по сделке: POST /deals/{id}/kyc/check */
export async function checkDealKyc(id: number): Promise<Deal> {
  const { data } = await api.post<Deal>(`/deals/${id}/kyc/check`);
  return data;
}

/* ------------------------------- Passport ------------------------------- */

export type PassportData = {
  series_number?: string | null;
  division_code?: string | null;
  last_name?: string | null;
  first_name?: string | null;
  middle_name?: string | null;
  birth_date?: string | null;
  birth_place?: string | null;
  issued_by?: string | null;
  issued_at?: string | null;
  registration_address?: string | null;
  [key: string]: any;
};

export async function getPassport(): Promise<PassportData> {
  const { data } = await api.get<PassportData>('/me/passport');
  return data;
}

export async function updatePassport(payload: Partial<PassportData>): Promise<PassportData> {
  const { data } = await api.put<PassportData>('/me/passport', payload);
  return data;
}

export async function deletePassport(): Promise<void> {
  await api.delete('/me/passport');
}

/* ------------------------------- Items --------------------------------- */

/**
 * Создать/обновить вещь.
 *
 * 1) Новый вариант (используется в ItemForm):
 *    uploadItem(payload, { cardPhotos, detailPhotos })
 *
 * 2) Старый вариант (используется в NewItem):
 *    uploadItem(formData)
 */
export async function uploadItem(formData: FormData): Promise<any>;
export async function uploadItem(
  payload: Record<string, any>,
  files: { cardPhotos?: File[]; detailPhotos?: File[] },
): Promise<any>;
export async function uploadItem(
  arg1: FormData | Record<string, any>,
  arg2?: { cardPhotos?: File[]; detailPhotos?: File[] },
): Promise<any> {
  let fd: FormData;

  if (arg1 instanceof FormData) {
    // путь NewItem: уже собранная форма
    fd = arg1;
  } else {
    // путь ItemForm: собираем FormData сами
    fd = new FormData();

    Object.entries(arg1).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      // числа/булевы/строки → в строку
      if (value instanceof File) {
        fd.append(key, value);
      } else if (Array.isArray(value)) {
        value.forEach((v) => fd.append(key, String(v)));
      } else {
        fd.append(key, String(value));
      }
    });

    const cardPhotos = arg2?.cardPhotos ?? [];
    const detailPhotos = arg2?.detailPhotos ?? [];

    cardPhotos.forEach((f) => fd.append('card_photos', f));
    detailPhotos.forEach((f) => fd.append('detail_photos', f));
  }

  const { data } = await api.post<any>('/items', fd, {
    isFormData: true,
  });
  return data;
}

/**
 * Загрузка "живых" ассетов объявления (фото/видео).
 *
 * Используется в NewItem как uploadLiveAssets(files) и ходит на /files/live.
 * Тип ответа NewItem описывает локально (LiveUploadResponse),
 * поэтому здесь оставляем any, чтобы TS не ругался.
 */
export async function uploadLiveAssets(files: File[]): Promise<any> {
  if (!files.length) return null;
  const fd = new FormData();
  files.forEach((file) => fd.append('file[]', file));
  const { data } = await api.post<any>('/files/live', fd, {
    isFormData: true,
  });
  return data;
}

/** Создать или получить чат с владельцем объявления: POST /items/{id}/contact-owner */
export async function contactOwner(itemId: number): Promise<{ chat_id: number }> {
  const { data } = await api.post<{ chat_id: number }>(`/items/${itemId}/contact-owner`);
  return data;
}
