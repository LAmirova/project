import { useEffect, useState } from 'react';

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<any>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onBip = (e: any) => {
      e.preventDefault();
      setDeferred(e);
      setVisible(true);
    };
    window.addEventListener('beforeinstallprompt', onBip);
    return () => window.removeEventListener('beforeinstallprompt', onBip);
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-0 right-0 px-4 z-50">
      <div className="card p-4 shadow-sm flex items-center gap-3 bg-white">
        <div className="text-sm">Установите АрендаСити как приложение</div>
        <div className="ml-auto flex gap-2">
          <button
            className="btn touch-target"
            onClick={async () => {
              await deferred.prompt();
              await deferred.userChoice;
              setVisible(false);
              setDeferred(null);
            }}
          >
            Установить
          </button>
          <button
            className="btn bg-gray-100 text-gray-800 hover:bg-gray-200 touch-target"
            onClick={() => setVisible(false)}
          >
            Позже
          </button>
        </div>
      </div>
    </div>
  );
}
