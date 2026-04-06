import { useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'ios-a2hs-dismissed-until';

function isStandalone() {
  // iOS Safari: window.navigator.standalone; PWA стандарт: matchMedia
  const mql = window.matchMedia?.('(display-mode: standalone)');
  return (mql?.matches ?? false) || (window.navigator as any).standalone === true;
}

function isIOSSafari() {
  // Только Safari на iOS умеет A2HS
  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isSafariVendor = /apple/i.test(navigator.vendor || ''); // "Apple Computer, Inc."
  const isWebkit = /webkit/.test(ua);
  const isCriOS = /crios/.test(ua); // Chrome on iOS
  const isFxiOS = /fxios/.test(ua); // Firefox on iOS
  return isIOS && isSafariVendor && isWebkit && !isCriOS && !isFxiOS;
}

function dismissedUntilFuture(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const until = Number(raw);
    return Number.isFinite(until) && Date.now() < until;
  } catch {
    return false;
  }
}

export default function IOSInstallPrompt() {
  const [visible, setVisible] = useState(false);

  const canShow = useMemo(() => {
    if (typeof window === 'undefined') return false;
    if (isStandalone()) return false; // уже установлено
    if (!isIOSSafari()) return false; // не iOS Safari
    if (dismissedUntilFuture()) return false; // недавно скрывали
    return true;
  }, []);

  useEffect(() => {
    // Показать слегка отложенно после первого взаимодействия
    const onFirstInteraction = () => setVisible(true);
    if (canShow) {
      // если пользователь уже взаимодействовал — покажем через таймер
      const t = setTimeout(() => setVisible(true), 1200);
      // а также на первое взаимодействие
      window.addEventListener('scroll', onFirstInteraction, { once: true, passive: true });
      window.addEventListener('click', onFirstInteraction, { once: true });
      return () => {
        clearTimeout(t);
      };
    }
  }, [canShow]);

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-0 right-0 z-50 px-4">
      <div
        className="card p-4 shadow-sm bg-white border border-gray-200 rounded-2xl
                   flex items-start gap-3 p-safe"
        role="dialog"
        aria-live="polite"
      >
        <div className="text-2xl leading-none" aria-hidden>
          ⬆️
        </div>
        <div className="text-sm leading-5">
          <div className="font-medium mb-1">Добавьте АрендаСити на экран Домой</div>
          <div className="text-gray-600">
            В Safari нажмите <span className="whitespace-nowrap">«Поделиться» ⎋</span> внизу, затем
            выберите <span className="whitespace-nowrap">«На экран Домой»</span>.
          </div>
        </div>

        <div className="ml-auto flex gap-2">
          <button
            className="btn bg-gray-100 text-gray-800 hover:bg-gray-200 touch-target"
            onClick={() => {
              // скрыть на 14 дней
              try {
                const fourteenDays = 14 * 24 * 60 * 60 * 1000;
                localStorage.setItem(STORAGE_KEY, String(Date.now() + fourteenDays));
              } catch {}
              setVisible(false);
            }}
          >
            Позже
          </button>
          <button className="btn touch-target" onClick={() => setVisible(false)}>
            Понятно
          </button>
        </div>
      </div>
    </div>
  );
}
