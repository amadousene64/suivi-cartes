import '@fontsource-variable/inter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { Messages } from './composants/ui';
import { ErreurApi } from './lib/api';
import { FournisseurSession } from './lib/session';
import { demarrerTheme } from './lib/theme';
import './styles.css';

registerSW({ immediate: true });
demarrerTheme();

const cache = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // Une coupure se retente ; un refus du serveur, non.
      retry: (essais, e) => e instanceof ErreurApi && e.horsLigne && essais < 2,
    },
  },
});

createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <QueryClientProvider client={cache}>
      <BrowserRouter>
        <Messages>
          <FournisseurSession>
            <App />
          </FournisseurSession>
        </Messages>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
