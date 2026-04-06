// src/components/Protected.tsx
import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export default function Protected({ children }: { children: ReactNode }) {
  const { token, hydrated } = useAuth();
  const loc = useLocation();

  if (!hydrated) {
    return (
      <div className="min-h-app p-safe flex items-center justify-center">
        <div className="text-gray-600">Загрузка…</div>
      </div>
    );
  }

  if (!token) return <Navigate to="/login" replace state={{ from: loc }} />;

  return <>{children}</>;
}
