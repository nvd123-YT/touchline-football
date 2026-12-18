import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/instrument-sans';
import './styles.css';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FavoritesProvider } from './lib/favorites';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <FavoritesProvider>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </FavoritesProvider>
    </BrowserRouter>
  </StrictMode>,
);
