// src/pages/Forbidden.tsx
import { Link } from 'react-router-dom';

export default function Forbidden() {
  return (
    <div className="min-h-app p-safe flex items-center justify-center">
      <div className="card p-6 w-full max-w-md text-center space-y-3">
        <div className="text-2xl font-semibold">Доступ запрещён</div>
        <div className="text-gray-600">У вас нет прав для просмотра этой страницы.</div>
        <div className="flex justify-center gap-2">
          <Link to="/" className="btn">
            На главную
          </Link>
          <Link to="/items" className="btn btn-secondary">
            Каталог
          </Link>
        </div>
      </div>
    </div>
  );
}
