import { useEffect, useState, useRef } from 'react';

type GeolocationState = {
  coords: { latitude: number; longitude: number } | null;
  permission: PermissionState | 'prompt' | 'unsupported';
  error: string | null;
};

/**
 * Хук геолокации.
 * - По умолчанию следит за координатами (watch = true).
 * - Возвращает coords, permission и error.
 * - Аккуратно работает без падений при отсутствии поддержки API/SSR.
 */
export function useGeolocation(watch = true): GeolocationState {
  const [state, setState] = useState<GeolocationState>({
    coords: null,
    permission: 'prompt',
    error: null,
  });

  const watchId = useRef<number | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;

    // Нет window (SSR) или браузер не поддерживает геолокацию
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setState((s) => ({ ...s, permission: 'unsupported', error: 'Geolocation is not supported' }));
      return () => {
        mounted.current = false;
      };
    }

    // Обновление стейта только если компонент смонтирован
    const safeSet = (updater: (prev: GeolocationState) => GeolocationState) => {
      if (!mounted.current) return;
      setState(updater);
    };

    const onSuccess = (pos: GeolocationPosition) => {
      safeSet((s) => ({
        ...s,
        coords: { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
        error: null,
      }));
    };

    const onError = (err: GeolocationPositionError) => {
      safeSet((s) => ({
        ...s,
        error: err?.message || 'Failed to get geolocation',
      }));
    };

    // Узнаём разрешение, если доступен Permissions API
    const setupPermission = async () => {
      try {
        if ('permissions' in navigator && (navigator as any).permissions?.query) {
          const result: PermissionStatus = await (navigator as any).permissions.query({
            name: 'geolocation' as PermissionName,
          });
          safeSet((s) => ({ ...s, permission: result.state }));
          // Слушаем изменения разрешения
          const handler = () => safeSet((s) => ({ ...s, permission: result.state }));
          result.addEventListener?.('change', handler);
        } else {
          // Без Permissions API — остаётся "prompt" до первого запроса
          safeSet((s) => ({ ...s, permission: 'prompt' }));
        }
      } catch {
        // Некоторые браузеры кидают по permissions.query — считаем unsupported
        safeSet((s) => ({ ...s, permission: 'unsupported' }));
      }
    };

    setupPermission();

    // Запускаем наблюдение или единичное чтение
    if (watch) {
      // Наблюдение за позицией
      try {
        watchId.current = navigator.geolocation.watchPosition(onSuccess, onError, {
          enableHighAccuracy: true,
          maximumAge: 10_000,
          timeout: 10_000,
        });
      } catch (e: any) {
        onError(e);
      }
    } else {
      // Однократное чтение
      try {
        navigator.geolocation.getCurrentPosition(onSuccess, onError, {
          enableHighAccuracy: true,
          timeout: 10_000,
          maximumAge: 10_000,
        });
      } catch (e: any) {
        onError(e);
      }
    }

    // Очистка
    return () => {
      mounted.current = false;
      if (watchId.current !== null) {
        try {
          navigator.geolocation.clearWatch(watchId.current);
        } catch {
          // ignore
        }
        watchId.current = null;
      }
    };
  }, [watch]);

  return state;
}
