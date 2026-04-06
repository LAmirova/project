type Props = { page: number; pageSize: number; total: number; onPage: (p: number) => void };
export default function Pagination({ page, pageSize, total, onPage }: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2 mt-6">
      <button
        className="btn bg-white text-gray-800 border"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Назад
      </button>
      <div className="text-sm text-gray-600">
        Стр. {page} из {pages}
      </div>
      <button
        className="btn bg-white text-gray-800 border"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Вперёд
      </button>
    </div>
  );
}
