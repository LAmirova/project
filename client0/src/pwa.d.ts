// Minimal PWA typings used by the app.
// This keeps TypeScript happy even if vite-plugin-pwa types aren't available
// (e.g. in CI before deps are installed).

declare module 'virtual:pwa-register' {
  export interface RegisterSWOptions {
    immediate?: boolean;
    onNeedRefresh?: () => void;
    onOfflineReady?: () => void;
    onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
    onRegisterError?: (error: any) => void;
  }

  export function registerSW(options?: RegisterSWOptions): () => Promise<void>;
}

// If you use the full vite-plugin-pwa/client types later, you can remove this file.
