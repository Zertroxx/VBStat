// Strona dla oglądających, pod adresem /ogladaj#kod. Osobna od aplikacji: nie ma
// w niej logowania ani rejestrowania i nie rusza meczów zapisanych w przeglądarce.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/index.css';
import ErrorBoundary from '../components/ErrorBoundary';
import './viewer.css';
import Viewer from './Viewer';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary isViewer>
      <Viewer />
    </ErrorBoundary>
  </StrictMode>
);
