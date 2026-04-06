// src/pages/SignPublicPage.tsx
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  API_BASE,
  getSignPublicInfo,
  sendSignCode,
  verifySignCode,
  finalizeSign,
  type SignPublicInfo,
} from '../../lib/api';

type Step = 'idle' | 'code_sent' | 'verified' | 'done';

export default function SignPublicPage() {
  const { token } = useParams<{ token: string }>();

  const [info, setInfo] = useState<SignPublicInfo | null>(null);
  const [step, setStep] = useState<Step>('idle');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showPdf, setShowPdf] = useState(true);

  useEffect(() => {
    if (!token) return;

    (async () => {
      try {
        setLoading(true);
        const data = await getSignPublicInfo(token);
        setInfo(data);
      } catch (e: any) {
        setError(e?.message || 'Не удалось загрузить данные подписи');
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const downloadHref = useMemo(() => {
    if (!token) return '';
    const apiBase = (API_BASE || '/api').replace(/\/$/, '');
    // ВАЖНО: грузим PDF строго через API_BASE, а не через домен фронта
    return `${apiBase}/sign/public/${token}/file`;
  }, [token]);

  const inlinePdfSrc = useMemo(() => {
    if (!downloadHref) return '';
    // Параметры ниже работают в большинстве встроенных PDF-вьюверов
    return `${downloadHref}#toolbar=0&navpanes=0&scrollbar=1`;
  }, [downloadHref]);

  if (!token) {
    return <div className="p-4">Не передан токен сессии.</div>;
  }

  const handleSendCode = async () => {
    setError(null);
    setSuccessMsg(null);
    try {
      setLoading(true);
      await sendSignCode(token);
      setStep('code_sent');
      setSuccessMsg('Код отправлен по СМС.');
    } catch (e: any) {
      setError(e?.message || 'Не удалось отправить код');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setError(null);
    setSuccessMsg(null);
    try {
      setLoading(true);
      await verifySignCode(token, code);
      setStep('verified');
      setSuccessMsg('Код подтверждён. Теперь можно подписать договор.');
    } catch (e: any) {
      setError(e?.message || 'Неверный код или истёк срок действия');
    } finally {
      setLoading(false);
    }
  };

  const handleFinalize = async () => {
    setError(null);
    setSuccessMsg(null);
    try {
      setLoading(true);
      const res = await finalizeSign(token);
      setStep('done');

      if ('audit_id' in (res as any) && (res as any).audit_id) {
        setSuccessMsg(`Договор подписан. Идентификатор квитанции: ${(res as any).audit_id}`);
      } else {
        setSuccessMsg('Договор подписан.');
      }
    } catch (e: any) {
      setError(e?.message || 'Не удалось завершить подписание');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 px-4">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-sm p-6 space-y-4">
        <h1 className="text-xl font-semibold text-slate-900">Подписание договора по СМС</h1>

        {loading && <div className="text-sm text-slate-500">Загрузка...</div>}

        {error && (
          <div className="text-sm text-red-600 border border-red-200 rounded-md px-3 py-2 bg-red-50">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="text-sm text-emerald-700 border border-emerald-200 rounded-md px-3 py-2 bg-emerald-50">
            {successMsg}
          </div>
        )}

        {info && (
          <div className="space-y-1 text-sm">
            <div>
              <span className="text-slate-500">Документ: </span>
              <span className="font-medium">{info.file_name}</span>
            </div>

            <div className="text-xs text-slate-500 break-all">Хеш SHA-256: {info.file_hash}</div>

            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowPdf((v) => !v)}
                  className="text-sm text-emerald-700 hover:text-emerald-800 underline"
                >
                  {showPdf ? 'Скрыть договор' : 'Показать договор'}
                </button>

                <a
                  href={downloadHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-slate-600 hover:text-slate-800 underline"
                >
                  Открыть в отдельной вкладке
                </a>
              </div>

              {showPdf && (
                <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                  <iframe
                    title="Договор (PDF)"
                    src={inlinePdfSrc}
                    className="w-full"
                    style={{ height: 520 }}
                  />
                  <div className="px-3 py-2 text-[11px] text-slate-500 bg-white border-t border-slate-200">
                    Если PDF не отображается, используйте ссылку «Открыть в отдельной вкладке».
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="border-t border-dashed border-slate-200 pt-4 space-y-3">
          <button
            type="button"
            onClick={handleSendCode}
            disabled={loading || step === 'code_sent' || step === 'verified' || step === 'done'}
            className="w-full btn bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60"
          >
            Отправить код по СМС
          </button>

          <div className="space-y-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Введите код из СМС"
              className="w-full border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={handleVerify}
              disabled={loading || !code || step === 'verified' || step === 'done'}
              className="w-full btn border border-slate-300 text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              Подтвердить код
            </button>
          </div>

          <button
            type="button"
            onClick={handleFinalize}
            disabled={loading || step !== 'verified'}
            className="w-full btn bg-slate-900 hover:bg-black text-white disabled:opacity-40"
          >
            Подписать договор
          </button>
        </div>

        <div className="text-[11px] text-slate-500 pt-2">
          Ввод одноразового кода считается согласием с условиями договора и порождает юридически
          значимую подпись (ПЭП).
        </div>
      </div>
    </div>
  );
}
