import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import React from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ToastProvider } from '../components/Toast';
import '../i18n';
import { applyAppearance, currentAppearance } from '../platform/appearance';
import { applyTheme, watchSystemTheme } from '../platform/theme';
import { createTrpcClient, trpc } from '../platform/trpc';
import { emitUnauthorized, isUnauthorizedError } from '../platform/session';
import '../styles/globals.css';

// Before the first paint: the theme attribute decides every surface, and the
// reading-comfort attributes decide text size, width and density.
applyTheme();
applyAppearance(currentAppearance());
watchSystemTheme();

/** Session expiry anywhere in the app routes back to the login screen. */
function handleGlobalError(error: unknown): void {
  if (isUnauthorizedError(error)) emitUnauthorized();
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleGlobalError }),
  mutationCache: new MutationCache({ onError: handleGlobalError }),
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5_000,
    },
  },
});

const trpcClient = createTrpcClient();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <trpc.Provider client={trpcClient} queryClient={queryClient}>
          <ToastProvider>
            <App />
          </ToastProvider>
        </trpc.Provider>
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);

// PWA: cache the shell and cached speech for offline review. Registration is
// best-effort; the app works without a service worker.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
