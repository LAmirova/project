// Lightweight Yandex Maps loader and helpers (no external deps)
declare global {
  interface Window {
    ymaps: any;
  }
}

export function loadYMaps(apiKey?: string, lang: string = 'ru_RU'): Promise<any> {
  return new Promise((resolve, reject) => {
    const w = window as any;
    if (w.ymaps && typeof w.ymaps.ready === 'function') {
      w.ymaps.ready(() => resolve(w.ymaps));
      return;
    }
    const src = `https://api-maps.yandex.ru/2.1/?apikey=${encodeURIComponent(apiKey || '')}&lang=${lang}`;
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => w.ymaps.ready(() => resolve(w.ymaps));
    s.onerror = () => reject(new Error('Failed to load Yandex Maps API'));
    document.head.appendChild(s);
  });
}
