// src/components/deals/DealStatusBar.tsx
import type { SettlementStep } from '../../lib/types';

type Props = {
  steps: SettlementStep[];
};

export default function DealStatusBar({ steps }: Props) {
  if (!steps || steps.length === 0) {
    return null;
  }

  // индекс текущего шага:
  // 1) ищем active === true
  // 2) если нет — первый, который ещё не done
  const hasActive = steps.findIndex((s) => s.active) >= 0;
  const currentIndex = hasActive
    ? steps.findIndex((s) => s.active)
    : steps.findIndex((s) => !s.done);

  return (
    <div className="space-y-1">
      <div className="text-[11px] font-semibold uppercase text-gray-500">Этапы сделки</div>
      <div className="flex flex-col gap-1">
        {steps.map((step, index) => {
          const isCurrent = step.active || (!step.done && index === currentIndex);
          const isDone = step.done && index < currentIndex;

          const dotClass = isDone ? 'bg-emerald-600' : isCurrent ? 'bg-emerald-500' : 'bg-gray-300';

          const textClass = isCurrent
            ? 'text-gray-900 font-medium'
            : isDone
              ? 'text-gray-700'
              : 'text-gray-400';

          return (
            <div key={step.key} className="flex items-center gap-2 text-xs">
              <div className={`w-2 h-2 rounded-full ${dotClass}`} />
              <div className={textClass}>{step.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
