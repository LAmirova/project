type ItemPreviewCardProps = {
  imageUrl?: string;
  title: string;
  city: string;
  priceValue: number | null;
  pricePeriod?: string; // "за день" | "за час" | "за месяц"
  rightBottomText?: string; // нижняя правая подпись (в превью — "Публикация после модерации", в каталоге — состояние и т.п.)
  placeholderSubtitle?: string; // текст второй строки плейсхолдера, если нет фото
  ratingAvg?: number | null;
  ratingCount?: number | null;
};

function RatingStars({ avg }: { avg: number }) {
  const stars = [1, 2, 3, 4, 5];
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`Рейтинг ${avg.toFixed(1)} из 5`}>
      {stars.map((i) => {
        const fill = Math.max(0, Math.min(1, avg - (i - 1)));
        return (
          <span key={i} className="relative inline-block leading-none text-[14px]">
            <span className="text-slate-300">★</span>
            <span
              className="absolute left-0 top-0 overflow-hidden text-amber-500"
              style={{ width: `${fill * 100}%` }}
            >
              ★
            </span>
          </span>
        );
      })}
    </div>
  );
}

export default function ItemPreviewCard({
  imageUrl,
  title,
  city,
  priceValue,
  pricePeriod,
  rightBottomText,
  placeholderSubtitle,
  ratingAvg,
  ratingCount,
}: ItemPreviewCardProps) {
  return (
    <div className="card overflow-hidden">
      <div className="aspect-[4/3] bg-gray-100 relative">
        {imageUrl ? (
          <img src={imageUrl} alt={title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
            <div className="text-sm font-semibold">Нет фото</div>
            {placeholderSubtitle && <div className="text-xs mt-1">{placeholderSubtitle}</div>}
          </div>
        )}
      </div>

      <div className="p-4 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold line-clamp-2">{title}</h3>

            {ratingAvg != null && (ratingCount ?? 0) > 0 && (
              <div className="mt-1 flex items-center gap-2">
                <RatingStars avg={ratingAvg} />
                <span className="text-[11px] text-gray-500">
                  {ratingAvg.toFixed(1)} ({ratingCount})
                </span>
              </div>
            )}
          </div>

          {priceValue != null && (
            <div className="text-right">
              <div className="text-base font-semibold text-gray-900">{priceValue}</div>
              {pricePeriod && <div className="text-[11px] text-gray-500">{pricePeriod}</div>}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-gray-500">
          <span className="truncate">{city}</span>
          {rightBottomText && <span className="shrink-0">{rightBottomText}</span>}
        </div>
      </div>
    </div>
  );
}
