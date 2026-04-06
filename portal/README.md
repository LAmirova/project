# Admin Panel для вашего FastAPI-проекта

**Точно под ваш проект**: авторизация по телефону/паролю через `/api/login` (OAuth2PasswordRequestForm), загрузка текущего пользователя `/api/me`, проверка `is_admin`.

## Разделы
- **Главная** — краткие метрики (`/api/admin/stats/items_by_category`, `/api/admin/stats/items_by_status`).
- **Модерация** — очередь (`/api/admin/items?moderation_status=PENDING`) и карточка ревью (POST `/api/admin/moderation/approve/:id`, `/api/admin/moderation/reject/:id`).
- **Настройки → Модерация** — `GET/PUT /api/admin/moderation/setting` (поле `moderation_mode`: `manual|ai`).
- **Отчеты** — график по категориям и список по статусам.

## Запуск
```bash
npm i
cp .env.example .env
npm run dev
```
Откройте `http://localhost:5173`. При необходимости поменяйте `VITE_API_BASE_URL`.

## Поведение авторизации
1. POST `/api/login` (form: `username`=телефон, `password`).
2. Сохраняется `access_token` из ответа.
3. GET `/api/me` — если `is_admin=false`, вход отклоняется в UI.
4. Все дальнейшие запросы отправляются с `Authorization: Bearer <token>`.
