import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../lib/auth';
import {
  api,
  fileUrl,
  getPassport,
  updatePassport,
  deletePassport,
  type PassportData,
} from '../../lib/api';

/* ------------------------------- helpers ------------------------------- */

function cx(...cls: (string | false | null | undefined)[]) {
  return cls.filter(Boolean).join(' ');
}

function isChanged(draft: PassportData, origin: PassportData, key: keyof PassportData) {
  return (draft as any)?.[key] !== (origin as any)?.[key];
}

function isFilled(v: unknown) {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  return true;
}

function initials(name?: string | null) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] || '?';
  const b = parts[1]?.[0] || '';
  return (a + b).toUpperCase();
}

/**
 * Надёжный заголовок профиля.
 * В /me гарантировано типом есть user.name, поэтому он в приоритете.
 */
function getUserDisplayName(user: any) {
  const fromMe = user?.name; // основной и самый надёжный
  const alt =
    user?.full_name ||
    user?.fio ||
    user?.display_name ||
    [user?.last_name, user?.first_name, user?.middle_name].filter(Boolean).join(' ').trim();

  const v = (fromMe || alt || '').toString().trim();
  return v || user?.phone || 'Профиль';
}

const FIELDS: { key: keyof PassportData; label: string; placeholder?: string }[] = [
  { key: 'series_number', label: 'Серия и номер', placeholder: '0000 000000' },
  { key: 'division_code', label: 'Код подразделения', placeholder: '000-000' },
  { key: 'last_name', label: 'Фамилия' },
  { key: 'first_name', label: 'Имя' },
  { key: 'middle_name', label: 'Отчество' },
  { key: 'gender', label: 'Пол', placeholder: 'М / Ж' },
  { key: 'birth_date', label: 'Дата рождения', placeholder: 'ДД.ММ.ГГГГ или 2001-02-03' },
  { key: 'birth_place', label: 'Место рождения' },
  { key: 'issue_date', label: 'Дата выдачи', placeholder: 'ДД.ММ.ГГГГ или 2001-02-03' },
  { key: 'issue_authority', label: 'Кем выдан' },
];

// Минимально обязательные поля для “договор доступен”
const REQUIRED_KEYS: (keyof PassportData)[] = [
  'series_number',
  'division_code',
  'last_name',
  'first_name',
  'birth_date',
  'birth_place',
  'issue_date',
  'issue_authority',
];

/* --------------------------------- Page --------------------------------- */

export default function Profile() {
  const { user, fetchMe } = useAuth();

  // --- Avatar ---
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // --- Passport ---
  const [passportOpen, setPassportOpen] = useState(false);
  const [passport, setPassport] = useState<PassportData>({});
  const [draft, setDraft] = useState<PassportData>({});
  const [loading, setLoading] = useState(false);

  const [revealed, setRevealed] = useState(false); // данные видны/скрыты
  const [editing, setEditing] = useState(false);

  const [ocrFile, setOcrFile] = useState<File | null>(null);
  const ocrInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      try {
        await fetchMe();
      } catch {
        // ignore
      }

      try {
        const p = await getPassport();
        setPassport(p || {});
        setDraft(p || {});
      } catch {
        // ignore
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setDraft(passport || {});
  }, [passport]);

  const displayName = useMemo(() => {
    // 1. имя из /me
    if (user?.name) return user.name;

    // 2. ФИО из паспорта
    const fio = [passport?.last_name, passport?.first_name, passport?.middle_name]
      .filter(Boolean)
      .join(' ')
      .trim();

    if (fio) return fio;

    // 3. fallback
    return user?.phone || 'Профиль';
  }, [user, passport]);

  const myAvatarUrl = useMemo(() => {
    const p = (user as any)?.avatar_path as string | null | undefined;
    return p ? fileUrl(p) : '';
  }, [user]);

  const maskedNumber = useMemo(() => {
    const v = passport?.series_number || '';
    if (!v) return '';
    return v.replace(/\d/g, '•');
  }, [passport?.series_number]);

  const passportProgress = useMemo(() => {
    const total = REQUIRED_KEYS.length;
    const filled = REQUIRED_KEYS.reduce(
      (acc, k) => acc + (isFilled((passport as any)?.[k]) ? 1 : 0),
      0,
    );
    const pct = total ? Math.round((filled / total) * 100) : 0;
    return { total, filled, pct };
  }, [passport]);

  const passportReady = useMemo(() => {
    return REQUIRED_KEYS.every((k) => isFilled((passport as any)?.[k]));
  }, [passport]);

  const missingRequired = useMemo(() => {
    return REQUIRED_KEYS.filter((k) => !isFilled((passport as any)?.[k]));
  }, [passport]);

  /* ------------------------------ avatar actions ------------------------------ */

  const uploadAvatar = async () => {
    if (!avatarFile) return;
    setAvatarUploading(true);
    try {
      const fd = new FormData();
      fd.append('avatar', avatarFile);
      await api.post('/me/avatar', fd);
      await fetchMe();
      alert('Аватарка обновлена');
    } catch (e: any) {
      alert(e?.response?.data?.detail || e?.message || 'Не удалось обновить аватарку');
    } finally {
      setAvatarUploading(false);
      setAvatarFile(null);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  /* ------------------------------ passport actions ------------------------------ */

  const uploadPassportOCR = async () => {
    if (!ocrFile) return;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('passport_main_page', ocrFile);
      await api.post('/me/upload_passport', fd);
      await fetchMe();
      const p = await getPassport();
      setPassport(p || {});
      setDraft(p || {});
      setPassportOpen(true);
      setRevealed(true);
      setEditing(true);
    } catch (e: any) {
      alert(e?.message || 'Ошибка загрузки/распознавания');
    } finally {
      setLoading(false);
      setOcrFile(null);
      if (ocrInputRef.current) ocrInputRef.current.value = '';
    }
  };

  const saveAll = async () => {
    setLoading(true);
    try {
      const p = await updatePassport({ ...draft });
      setPassport(p || {});
      setDraft(p || {});
      setEditing(false);
      alert('Сохранено');
    } catch (e: any) {
      alert(e?.message || 'Не удалось сохранить');
    } finally {
      setLoading(false);
    }
  };

  const cancelEditing = () => {
    setDraft(passport || {});
    setEditing(false);
  };

  const onDelete = async () => {
    if (!confirm('Удалить все сохранённые паспортные данные?')) return;
    setLoading(true);
    try {
      await deletePassport();
      const p = await getPassport();
      setPassport(p || {});
      setDraft(p || {});
      setEditing(false);
      setRevealed(false);
    } catch (e: any) {
      alert(e?.message || 'Не удалось удалить');
    } finally {
      setLoading(false);
    }
  };

  const togglePassportOpen = () => {
    setPassportOpen((v) => {
      const next = !v;
      if (!next) {
        setRevealed(false);
        setEditing(false);
      }
      return next;
    });
  };

  const openPassportAndStart = () => {
    setPassportOpen(true);
    setRevealed(true);
    setEditing(true);
    window.setTimeout(() => {
      const el = document.getElementById('passport-section');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const toggleAvatarOpen = () => {
    setAvatarOpen((v) => !v);
  };

  /* -------------------------------- Render -------------------------------- */

  return (
    <div className="max-w-3xl card p-6 space-y-6">
      <header className="space-y-2">
        {/* Вместо "Профиль" — ФИО/имя */}
        <h1 className="text-xl font-semibold">{displayName}</h1>

        <div className="text-sm">
          Телефон: <b>{user?.phone}</b>
        </div>
        <div className="text-sm">
          Статус: {user?.is_active ? 'активен' : 'заблокирован'}
          {user?.is_verified ? ' · верифицирован' : ''}
          {user?.is_admin ? ' · админ' : ''}
        </div>
      </header>

      {/* --------- Доступ к сдаче / договору --------- */}
      <section
        className={cx(
          'rounded-2xl border p-4',
          passportReady ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200',
        )}
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-lg" aria-hidden="true">
                {passportReady ? '✅' : '⚠️'}
              </span>
              <div className="font-semibold">
                {passportReady
                  ? 'Вы можете сдавать вещи в аренду (договор доступен)'
                  : 'Для сдачи в аренду нужно заполнить паспортные данные'}
              </div>
            </div>

            <div className="text-sm text-gray-700">
              {passportReady ? (
                <>Паспортные данные заполнены. Вы сможете заключать договор и завершать сделки.</>
              ) : (
                <>
                  Объявления размещать можно, но <b>заключить договор и сдать/брать вещь</b> вы не
                  сможете, пока не заполните паспортные данные.
                </>
              )}
            </div>

            <div className="mt-2">
              <div className="flex items-center justify-between text-xs text-gray-600">
                <span>Готовность к сдаче</span>
                <span>
                  {passportProgress.filled}/{passportProgress.total} ({passportProgress.pct}%)
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-white border border-white">
                <div
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: `${passportProgress.pct}%` }}
                />
              </div>

              {!passportReady && missingRequired.length > 0 ? (
                <div className="mt-2 text-xs text-gray-600">
                  Не заполнено:{' '}
                  <span className="font-mono">
                    {missingRequired.slice(0, 3).join(', ')}
                    {missingRequired.length > 3 ? '…' : ''}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!passportReady ? (
              <button className="btn" type="button" onClick={openPassportAndStart}>
                Заполнить паспортные данные
              </button>
            ) : (
              <button
                className="inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold border border-gray-200 bg-white hover:shadow-sm transition"
                type="button"
                onClick={() => {
                  setPassportOpen(true);
                  setRevealed(false);
                  setEditing(false);
                  window.setTimeout(() => {
                    const el = document.getElementById('passport-section');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 50);
                }}
              >
                Посмотреть паспортные данные
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ---------------------------- Аватарка (скрыто как паспорт) ---------------------------- */}
      <section className="rounded-2xl border overflow-hidden">
        <button
          type="button"
          onClick={toggleAvatarOpen}
          className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50"
        >
          <div className="text-left">
            <div className="font-medium">Аватарка</div>
            <div className="text-xs text-gray-500">Показывается в сообщениях и профиле</div>
          </div>

          <div
            className={cx('text-gray-500 transition-transform', avatarOpen && 'rotate-180')}
            aria-hidden="true"
          >
            ▼
          </div>
        </button>

        {avatarOpen ? (
          <div className="p-4 space-y-3">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-full bg-gray-200 overflow-hidden grid place-items-center shrink-0">
                  {myAvatarUrl ? (
                    <img src={myAvatarUrl} alt="avatar" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-lg font-semibold text-gray-700">
                      {initials((user as any)?.name || (user as any)?.display_name || user?.phone)}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <input
                    ref={avatarInputRef}
                    className="input"
                    type="file"
                    accept="image/*"
                    onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                  />
                  <div className="text-xs text-gray-500">
                    Поддерживаются изображения (JPG/PNG). Желательно квадратное.
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  className="btn"
                  onClick={uploadAvatar}
                  disabled={!avatarFile || avatarUploading}
                >
                  {avatarUploading ? 'Загрузка…' : 'Установить аватарку'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* ---------------------------- Паспорт ---------------------------- */}
      <section id="passport-section" className="rounded-2xl border overflow-hidden">
        <button
          type="button"
          onClick={togglePassportOpen}
          className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50"
        >
          <div className="text-left">
            <div className="font-medium">Паспортные данные</div>
            <div className="text-xs text-gray-500">
              Обязательны для заключения договора и сдачи вещей в аренду.
            </div>
          </div>

          <div
            className={cx('text-gray-500 transition-transform', passportOpen && 'rotate-180')}
            aria-hidden="true"
          >
            ▼
          </div>
        </button>

        {passportOpen ? (
          <div className="p-4 space-y-6">
            <div className="rounded-xl border bg-gray-50 p-3 text-sm text-gray-700">
              <div className="font-semibold">Как быстрее заполнить</div>
              <ul className="mt-1 list-disc pl-5 text-xs text-gray-600 space-y-1">
                <li>Загрузите фото главной страницы — мы распознаем данные (OCR).</li>
                <li>Проверьте и при необходимости отредактируйте поля.</li>
                <li>Нажмите “Сохранить” — после этого можно заключать договор.</li>
              </ul>
            </div>

            <section className="rounded-2xl border p-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-col md:flex-row md:items-center gap-3">
                  <input
                    ref={ocrInputRef}
                    className="input"
                    type="file"
                    accept="image/*"
                    onChange={(e) => setOcrFile(e.target.files?.[0] || null)}
                  />
                  <button
                    className="btn"
                    onClick={uploadPassportOCR}
                    disabled={!ocrFile || loading}
                  >
                    {loading ? 'Загрузка…' : 'Загрузить страницу паспорта (OCR)'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    className="inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold border border-gray-200 bg-white hover:shadow-sm transition"
                    type="button"
                    onClick={() => {
                      const next = !revealed;
                      setRevealed(next);
                      if (next) setEditing(true);
                    }}
                  >
                    {revealed ? 'Скрыть данные' : 'Показать данные'}
                  </button>

                  {editing ? (
                    <>
                      <button className="btn" onClick={saveAll} disabled={loading}>
                        {loading ? 'Сохранение…' : 'Сохранить'}
                      </button>
                      <button
                        className="inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold border border-gray-200 bg-white hover:shadow-sm transition"
                        onClick={cancelEditing}
                        disabled={loading}
                      >
                        Отмена
                      </button>
                    </>
                  ) : (
                    <button
                      className="btn"
                      onClick={() => setEditing(true)}
                      disabled={loading || !revealed}
                      title={!revealed ? 'Сначала нажмите “Показать данные”' : ''}
                    >
                      Редактировать
                    </button>
                  )}

                  <button
                    className="inline-flex items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition"
                    onClick={onDelete}
                    disabled={loading}
                  >
                    Удалить всё
                  </button>
                </div>
              </div>

              <p className="text-xs text-gray-500 mt-2">
                По умолчанию значения скрыты. Для просмотра/редактирования нажмите “Показать
                данные”.
              </p>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-medium">Паспорт · данные</div>
                <div className="text-xs text-gray-500">
                  {passportReady ? 'Готово для договора ✅' : 'Не заполнено полностью ⚠️'}
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                {FIELDS.map(({ key, label, placeholder }) => {
                  const changed = isChanged(draft, passport, key);
                  const required = REQUIRED_KEYS.includes(key);
                  const hasValue =
                    isFilled((passport as any)?.[key]) || isFilled((draft as any)?.[key]);

                  return (
                    <label key={String(key)} className="block">
                      <div className="flex items-center justify-between mb-1">
                        <div className="text-xs text-gray-500">
                          {label}{' '}
                          {required ? (
                            <span
                              className={cx(
                                'ml-1',
                                hasValue ? 'text-emerald-600' : 'text-amber-600',
                              )}
                            >
                              {hasValue ? '•' : '*'}
                            </span>
                          ) : null}
                        </div>
                        {changed && (
                          <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-[2px] rounded">
                            изменено
                          </span>
                        )}
                      </div>

                      <div className="relative">
                        <input
                          className={cx('input w-full', revealed ? '' : 'select-none')}
                          placeholder={placeholder}
                          value={(draft as any)?.[key] ?? ''}
                          onChange={(e) =>
                            setDraft((d) => ({ ...(d || {}), [key]: e.target.value }))
                          }
                          disabled={!editing || !revealed || loading}
                        />
                        {!revealed && !!(passport as any)?.[key] && (
                          <div className="pointer-events-none absolute inset-0 rounded-xl bg-white/60" />
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>

              {!revealed && (passport?.series_number || '').trim() ? (
                <div className="text-xs text-gray-500">
                  Номер скрыт: <span className="font-mono">{maskedNumber}</span>
                </div>
              ) : null}

              {!passportReady ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-gray-700">
                  <div className="font-semibold">Важно</div>
                  <div className="text-xs text-gray-600 mt-1">
                    Чтобы сдавать/брать вещи и заключать договор, заполните обязательные поля и
                    нажмите “Сохранить”.
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        ) : null}
      </section>
    </div>
  );
}
