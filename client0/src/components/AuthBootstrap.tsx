import { useEffect } from 'react';
import { useAuth } from '../lib/auth';
import { connectNotifications } from '../lib/socket';

export default function AuthBootstrap({ children }: { children: React.ReactNode }) {
  const { init, hydrated, token } = useAuth();

  // Инициализация auth
  useEffect(() => {
    init();
  }, [init]);

  // Подключение к realtime-уведомлениям после гидрации и наличия токена
  useEffect(() => {
    if (!hydrated || !token) return;

    const disconnect = connectNotifications(token);

    // отрубить сокет при смене пользователя/разлогине/анмаунте
    return () => {
      disconnect();
    };
  }, [hydrated, token]);

  // Пока auth не проглотили локальное состояние — ничего не рендерим
  if (!hydrated) return null;

  return <>{children}</>;
}
