import React from 'react';

type StarRatingProps = {
  value: number; // 1..5
  onChange?: (v: number) => void;
  readOnly?: boolean;
};

export default function StarRating({ value, onChange, readOnly }: StarRatingProps) {
  const stars = [1, 2, 3, 4, 5];
  const v = Math.max(1, Math.min(5, value || 1));

  return (
    <div className="inline-flex items-center gap-1">
      {stars.map((s) => {
        const filled = s <= v;
        return (
          <button
            key={s}
            type="button"
            className={'leading-none text-xl ' + (readOnly ? 'cursor-default' : 'cursor-pointer')}
            onClick={() => {
              if (readOnly) return;
              onChange?.(s);
            }}
            disabled={!!readOnly}
            aria-label={`${s} star${s === 1 ? '' : 's'}`}
          >
            {filled ? '★' : '☆'}
          </button>
        );
      })}
    </div>
  );
}
