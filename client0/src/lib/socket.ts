// src/lib/socket.ts

export type NotificationEvent = {
  type: string;
  deal_id?: number;
  chat_id?: number;
  [key: string]: any;
};

export type SseStatus = 'online' | 'reconnecting' | 'offline';

let eventSource: EventSource | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

const listeners = new Set<(event: NotificationEvent) => void>();
const statusListeners = new Set<(status: SseStatus) => void>();

const RECONNECT_DELAY = 3000;

let status: SseStatus = 'offline';

function setStatus(next: SseStatus) {
  if (status === next) return;
  status = next;
  statusListeners.forEach((fn) => fn(status));
}

export function getNotificationsStatus() {
  return status;
}

export function subscribeNotificationsStatus(listener: (status: SseStatus) => void) {
  statusListeners.add(listener);
  // push current immediately
  listener(status);
  return () => statusListeners.delete(listener);
}

function emit(event: NotificationEvent) {
  listeners.forEach((fn) => fn(event));
}

export function subscribeNotifications(listener: (event: NotificationEvent) => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function closeSSE() {
  if (!eventSource) return;
  try {
    eventSource.close();
  } catch {
    /* ignore */
  }
  eventSource = null;
}

function scheduleReconnect(token: string) {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectNotifications(token);
  }, RECONNECT_DELAY);
}

// Подключение к SSE (основной реалтайм канал)
export function connectNotifications(token: string | null) {
  if (!token) {
    closeSSE();
    setStatus('offline');
    return () => {};
  }

  // already connected
  if (eventSource) return () => closeSSE();

  setStatus('reconnecting');

  const url = `/api/notifications/stream?access_token=${encodeURIComponent(token)}`;
  eventSource = new EventSource(url);

  eventSource.onopen = () => {
    setStatus('online');
  };

  eventSource.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);
      emit(data);
    } catch {
      // ignore invalid payloads
    }
  };

  eventSource.onerror = () => {
    // Network blip or server down; switch to reconnecting and retry.
    setStatus('reconnecting');
    closeSSE();
    scheduleReconnect(token);
  };

  return () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    closeSSE();
    setStatus('offline');
  };
}
