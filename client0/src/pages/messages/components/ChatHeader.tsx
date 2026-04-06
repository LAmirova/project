import { Link } from 'react-router-dom';

type Props = {
  user: {
    id: number;
    first_name: string;
    patronymic: string;
    avatar_url?: string | null;
    rating?: number;
  };
};

export default function ChatHeader({ user }: Props) {
  return (
    <div className="flex items-center gap-3 border-b p-3">
      <Link to={`/users/${user.id}`}>
        {user.avatar_url ? (
          <img src={user.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" />
        ) : (
          <div className="h-10 w-10 rounded-full bg-gray-300 flex items-center justify-center font-bold">
            {user.first_name[0]}
          </div>
        )}
      </Link>

      <Link to={`/users/${user.id}`} className="hover:underline">
        <div className="font-semibold">
          {user.first_name} {user.patronymic}
        </div>
        {user.rating !== undefined && (
          <div className="text-xs text-gray-500">★ {user.rating.toFixed(1)}</div>
        )}
      </Link>
    </div>
  );
}
