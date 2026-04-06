import type {
  Deal,
  DealSettlementResponse,
  SettlementAction,
  SettlementSummary,
} from '../../lib/types';
import DealStatusBar from './DealStatusBar';
import { useSettlementActions } from './useSettlementActions';
import DealRatingsBlock from '../ratings/DealRatingsBlock';

type DealSettlementViewProps = {
  deal: Deal;
  settlement: DealSettlementResponse;
  onReload: () => Promise<void>;
};

function SummaryRow({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex justify-between text-sm text-gray-700">
      <span className="text-gray-500">{label}</span>
      <span className="font-medium text-gray-900 text-right ml-4">{value}</span>
    </div>
  );
}

/**
 * Форматирование периода аренды.
 */
function formatPeriod(period: any): string | null {
  if (!period) return null;

  const startRaw = period.agreed_start_at || period.start_at;
  const endRaw = period.agreed_end_at || period.end_at;
  if (!startRaw || !endRaw) return null;

  const start = new Date(startRaw);
  const end = new Date(endRaw);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startRaw} — ${endRaw}`;
  }

  const formatter = new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return `${formatter.format(start)} — ${formatter.format(end)}`;
}

/**
 * Форматирование стоимости.
 */
function formatPrice(price: any): string | null {
  if (!price || price.total == null) return null;

  const total =
    typeof price.total === 'number'
      ? price.total.toLocaleString('ru-RU', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : String(price.total);

  const currency = price.currency || 'RUB';

  const symbol = currency === 'RUB' ? '₽' : currency;
  return `${total} ${symbol}`;
}

/**
 * Форматирование информации о подписании.
 */
function formatSigning(signing: any): string | null {
  if (!signing) return null;

  const parts: string[] = [];

  if (signing.method) {
    let methodText = '';
    switch (signing.method) {
      case 'manual':
        methodText = 'ручная подпись';
        break;
      case 'edo':
        methodText = 'ЭДО';
        break;
      default:
        methodText = signing.method;
    }
    parts.push(`способ: ${methodText}`);
  }

  if (signing.chooser_role) {
    const roleText =
      signing.chooser_role === 'owner'
        ? 'владельца'
        : signing.chooser_role === 'renter'
          ? 'арендатора'
          : signing.chooser_role;
    parts.push(`кто выбирает: ${roleText}`);
  }

  if (!parts.length) return null;
  return parts.join(', ');
}

/**
 * Универсальный фолбэк для прочих значений (extraEntries),
 * чтобы не рендерить «голые» объекты.
 */
function formatGenericValue(value: unknown): string | null {
  if (value == null) return null;

  const t = typeof value;
  if (t === 'string' || t === 'number' || t === 'boolean') {
    return String(value);
  }

  if (t === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '[object]';
    }
  }

  return String(value);
}

function SummaryBlock({ summary }: { summary: SettlementSummary }) {
  const { period, price, signing, handover, return: returnInfo, ...rest } = summary || {};

  // не показываем технич. поля в "Итого"
  const hiddenKeys = new Set(['status', 'item_id', 'chat_id']);
  const extraEntries = Object.entries(rest).filter(([key, v]) => {
    if (hiddenKeys.has(key)) return false;
    if (v === null || v === undefined) return false;
    const str = String(v).trim();
    return str !== '';
  });

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-2">
      <div className="text-xs font-semibold uppercase text-gray-500">Итого по сделке</div>

      <SummaryRow label="Период" value={formatPeriod(period)} />
      <SummaryRow label="Стоимость" value={formatPrice(price)} />
      <SummaryRow label="Подписание" value={formatSigning(signing)} />
      <SummaryRow label="Передача" value={formatGenericValue(handover as unknown)} />
      <SummaryRow label="Возврат" value={formatGenericValue(returnInfo as unknown)} />

      {extraEntries.length > 0 && (
        <div className="pt-2 border-t border-dashed border-gray-200 space-y-1">
          {extraEntries.map(([key, value]) => (
            <SummaryRow key={key} label={key} value={formatGenericValue(value)} />
          ))}
        </div>
      )}
    </div>
  );
}

function actionVariantClasses(variant: SettlementAction['variant']): string {
  switch (variant) {
    case 'secondary':
      return 'btn border border-emerald-600 text-emerald-700 bg-white hover:bg-emerald-50';
    case 'danger':
      return 'btn bg-red-600 text-white hover:bg-red-700';
    case 'ghost':
      return 'btn bg-transparent text-gray-700 hover:bg-gray-50';
    case 'primary':
    default:
      return 'btn bg-emerald-600 text-white hover:bg-emerald-700';
  }
}

export default function DealSettlementView({
  deal,
  settlement,
  onReload,
}: DealSettlementViewProps) {
  const { handleAction, pendingKey } = useSettlementActions({
    deal,
    settlement,
    reloadSettlement: onReload,
  });

  const actions = settlement.actions ?? [];

  const primary = actions.filter((a) => (a.variant ?? 'primary') === 'primary');
  const secondary = actions.filter((a) => a.variant === 'secondary');
  const others = actions.filter((a) => !primary.includes(a) && !secondary.includes(a));

  const renderActionButton = (action: SettlementAction) => {
    const variant = action.variant ?? 'primary';
    const classes = actionVariantClasses(variant);
    const loading = pendingKey === action.key;

    return (
      <button
        key={action.key}
        type="button"
        className={`${classes} w-full justify-center`}
        disabled={loading}
        onClick={() => handleAction(action)}
      >
        {loading ? 'Подождите...' : action.label}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <DealStatusBar steps={settlement.steps} />

      <SummaryBlock summary={settlement.summary || {}} />

      {actions.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
          <div className="text-xs font-semibold uppercase text-gray-500">Действия</div>

          {primary.length > 0 && <div className="space-y-2">{primary.map(renderActionButton)}</div>}

          {secondary.length > 0 && (
            <div className="pt-2 border-t border-dashed border-gray-100 space-y-2">
              {secondary.map(renderActionButton)}
            </div>
          )}

          {others.length > 0 && (
            <div className="pt-2 border-t border-dashed border-gray-100 space-y-2">
              {others.map(renderActionButton)}
            </div>
          )}

          <div className="text-[11px] text-gray-500 pt-1">
            Логика доступных действий и переходов между этапами полностью определяется бэкендом
            через <code>/settlement</code>.
          </div>
        </div>
      )}

      <DealRatingsBlock dealId={deal.id} dealStatus={deal.status} />
    </div>
  );
}
