// src/hooks/useSseStatus.ts
import { useEffect, useState } from 'react';
import {
  getNotificationsStatus,
  subscribeNotificationsStatus,
  type SseStatus,
} from '../lib/socket';

export function useSseStatus() {
  const [status, setStatus] = useState<SseStatus>(() => getNotificationsStatus());

  useEffect(() => {
    const off = subscribeNotificationsStatus(setStatus);

    const onOnline = () => setStatus('reconnecting');
    const onOffline = () => setStatus('offline');

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      off();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return status;
}
