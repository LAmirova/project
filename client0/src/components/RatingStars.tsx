type Props = {
  avg: number; // 0..5
  size?: number; // px
  className?: string;
};

export default function RatingStars({ avg, size = 14, className }: Props) {
  const v = Math.max(0, Math.min(5, avg));
  const stars = [1, 2, 3, 4, 5];

  return (
    <div
      className={className ?? ''}
      style={{ display: 'inline-flex', gap: 2, alignItems: 'center' }}
      aria-label={`Рейтинг ${v.toFixed(1)} из 5`}
      title={`${v.toFixed(1)} / 5`}
    >
      {stars.map((i) => {
        const fill = Math.max(0, Math.min(1, v - (i - 1))); // 0..1
        return (
          <span
            key={i}
            style={{
              position: 'relative',
              display: 'inline-block',
              lineHeight: 1,
              fontSize: size,
            }}
          >
            <span style={{ color: '#cbd5e1' }}>★</span>
            <span
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                overflow: 'hidden',
                width: `${fill * 100}%`,
                color: '#f59e0b',
              }}
            >
              ★
            </span>
          </span>
        );
      })}
    </div>
  );
}
