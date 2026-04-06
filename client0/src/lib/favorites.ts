// ------------------------------- lib/favorites.ts -------------------------------

export const FAVORITES_KEY = 'favorites_items_ids';
const LEGACY_KEY = 'favorites';

/**
 * Чтение массива избранных ID из localStorage.
 * Поддержка миграции со старого ключа "favorites".
 */
function readIds(): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const ls = window.localStorage;

    const raw = ls.getItem(FAVORITES_KEY) ?? ls.getItem(LEGACY_KEY); // миграция со старого ключа

    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => typeof x === 'number');
  } catch {
    return [];
  }
}

/**
 * Запись массива избранных ID в localStorage.
 * Пишем в новый ключ и очищаем старый.
 * Отправляем кастомное событие для обновления UI.
 */
function writeIds(ids: number[]): void {
  if (typeof window === 'undefined') return;
  try {
    const ls = window.localStorage;
    ls.setItem(FAVORITES_KEY, JSON.stringify(ids));
    ls.removeItem(LEGACY_KEY);

    try {
      window.dispatchEvent(
        new CustomEvent('favorites:change', {
          detail: { ids, count: ids.length },
        }),
      );
    } catch {
      window.dispatchEvent(new Event('favorites:change'));
    }
  } catch {
    // ignore
  }
}

/**
 * Новый синхронный API
 */

export function getFavorites(): number[] {
  return readIds();
}

export function isFavorite(id: number): boolean {
  return readIds().includes(id);
}

/**
 * Синхронный toggle — возвращает true, если элемент стал избранным, false — если был удалён.
 */
export function toggleFavoriteSync(id: number): boolean {
  const current = readIds();
  const exists = current.includes(id);
  const next = exists ? current.filter((x) => x !== id) : [...current, id];
  writeIds(next);
  return !exists;
}

export function clearFavorites(): void {
  writeIds([]);
}

export function getFavoritesCount(): number {
  return readIds().length;
}

/**
 * Совместимость со старым кодом:
 * - await getFavorites()
 * - await isFavorite()
 * - await toggleFavorite()
 * - addFavorite/removeFavorite
 */

export async function addFavorite(id: number): Promise<void> {
  const ids = readIds();
  if (ids.includes(id)) return;
  writeIds([...ids, id]);
}

export async function removeFavorite(id: number): Promise<void> {
  const ids = readIds().filter((x) => x !== id);
  writeIds(ids);
}

// старый async-API; можно продолжать делать `await toggleFavorite(id)`
export async function toggleFavorite(id: number): Promise<boolean> {
  return toggleFavoriteSync(id);
}

// если где-то делали await getFavorites(), это по-прежнему работает:
// await на не-Promise значении просто вернёт его как есть.
