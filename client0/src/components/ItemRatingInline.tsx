import { useItemRating } from '../lib/itemRating';
import RatingStars from './RatingStars';

type Props = {
  itemId: number;
  className?: string;
};

export default function ItemRatingInline({ itemId, className }: Props) {
  const stat = useItemRating(itemId);

  if (!stat) return null;
  if (stat.avg == null) return null;
  if ((stat.count ?? 0) <= 0) return null;

  return (
    <div className={className ?? ''} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <RatingStars avg={stat.avg} />
      <span className="text-[11px] text-gray-500">
        {stat.avg.toFixed(1)} ({stat.count})
      </span>
    </div>
  );
}
