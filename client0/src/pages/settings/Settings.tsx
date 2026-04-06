import { useState } from 'react';

export default function Settings() {
  const [lang, setLang] = useState('ru');
  const [notify, setNotify] = useState(true);
  return (
    <div className="max-w-lg card p-6 space-y-3">
      <div className="text-xl font-semibold">Настройки</div>
      <div className="flex items-center justify-between">
        <div>Язык интерфейса</div>
        <select className="input w-40" value={lang} onChange={(e) => setLang(e.target.value)}>
          <option value="ru">Русский</option>
          <option value="en">English</option>
        </select>
      </div>
      <div className="flex items-center justify-between">
        <div>Уведомления</div>
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
      </div>
      <div className="text-sm text-gray-500">Доп. настройки можно добавить позже.</div>
    </div>
  );
}
