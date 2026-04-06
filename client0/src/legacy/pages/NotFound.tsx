import { Link } from 'react-router-dom';
export default function NotFound() {
  return (
    <div className="text-center py-24">
      <div className="text-5xl font-bold mb-4">404</div>
      <p className="text-gray-600 mb-6">Страница не найдена</p>
      <Link to="/" className="btn">
        На главную
      </Link>
    </div>
  );
}
