// src/components/deals/PrimaryAction.tsx
// Старый компонент решал, какие действия доступны, на основе deal.status.
// В новой архитектуре всё поведение определяет settlement (/deals/{id}/settlement),
// а кнопки и переходы живут в DealSettlementView + useSettlementActions.
//
// Оставляем пустую заглушку, чтобы не ломать существующие импорты.

export default function PrimaryAction() {
  return null;
}
