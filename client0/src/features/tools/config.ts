// src/features/tools/config.ts

// Тупо и надёжно: фиксируем "Tools" через section_id (как в legacy).
// При необходимости можно переопределить в env.
export const TOOLS_SECTION_ID: number = Number(
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_TOOLS_SECTION_ID) || 1,
);
