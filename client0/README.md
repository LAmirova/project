# Бейс Tools — фронтенд

## Главное правило

**Новый UI — стандарт.** Старое приложение (marketplace) сохранено как legacy и **выключено по умолчанию**.

- Новый UI: `src/ui/*`
- Активные роуты: `/tools`, `/tools/:id`
- Legacy-код: `src/legacy/*` (не развивать, не смешивать)

## Как включить legacy (если очень надо)

Создайте `.env` на базе `.env.example` и поставьте:

`VITE_ENABLE_LEGACY=1`

По умолчанию legacy выключен и все маршруты ведут на `/tools`.


## Как добавить новую категорию (по шаблону)

Правило: **одна категория = один роут**. Сейчас эталон — `tools`.

Что делать:

1) Скопировать страницы:
- `src/pages/BaseToolsHome.tsx` → `src/pages/BaseXxxHome.tsx`
- `src/pages/ToolListing.tsx` → `src/pages/XxxListing.tsx`

2) Создать мок-данные (на время тестового запуска):
- `src/lib/mock/xxx.ts` по примеру `src/lib/mock/tools.ts`

3) Подключить роуты в `src/App.tsx`:
- `/xxx`
- `/xxx/:id`

Шаблон страниц уже вынесен в:
- `src/pages/_templates/CategoryHomeTemplate.tsx`
- `src/pages/_templates/CategoryItemTemplate.tsx`

**Важно:** на страницах — только layout. Вся визуалка — через `src/ui/*`.
