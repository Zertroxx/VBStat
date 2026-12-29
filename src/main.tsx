import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
// Przed App, żeby style aplikacji były wczytane po stylach ekranu awaryjnego.
import ErrorBoundary from './components/ErrorBoundary';
import App from './app/App';
import { readRawMatch } from './storage/rawMatch';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary readMatch={readRawMatch}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
