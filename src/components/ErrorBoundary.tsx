// Ekran awaryjny zamiast białej strony, gdy coś w aplikacji zgłosi błąd. Nie
// korzysta z danych meczu, a style wczytuje sam, więc działa na obu stronach.
import { Component, useState } from 'react';
import type { ReactNode } from 'react';
import { downloadFile, fileName } from '../storage/matchFile';
import { describeError } from '../utils/errorReport';
import '../styles/controls.css';
import '../styles/teams.css';
import '../styles/crash.css';

interface Props {
  children: ReactNode;
  isViewer?: boolean; // strona dla oglądających
  readMatch?: () => string | null; // surowy zapis bieżącego meczu (tylko aplikacja)
  reload?: () => void;
}

const reloadPage = () => window.location.reload();

class ErrorBoundary extends Component<Props, { report: string | null }> {
  state = { report: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { report: describeError(error) };
  }

  render() {
    const { report } = this.state;
    const { children, ...props } = this.props;
    return report === null ? children : <CrashScreen report={report} {...props} />;
  }
}

function CrashScreen({
  report,
  isViewer = false,
  readMatch,
  reload = reloadPage,
}: Omit<Props, 'children'> & { report: string }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const [match] = useState(() => readMatch?.() ?? null);

  // Czyści to, co prowadzi do ekranu z błędem, żeby nie wpaść w niego od razu.
  // Strona oglądających zostawia adres, bo jest w nim kod linku.
  function restart() {
    if (isViewer) {
      window.history.replaceState(null, '');
    } else {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    reload();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="crash-screen">
      <h1>Coś poszło nie tak</h1>
      <p>
        {isViewer
          ? 'Tej strony nie udało się pokazać.'
          : 'Akcje zapisane przed błędem są w tej przeglądarce. Ostatnie kliknięcie mogło się nie zapisać.'}
      </p>
      <div className="crash-buttons">
        <button className="primary-button" onClick={restart}>
          {isViewer ? 'Spróbuj ponownie' : 'Wróć do menu'}
        </button>
        {match !== null && (
          <button
            className="secondary-button"
            onClick={() => downloadFile(fileName(new Date()), match)}
          >
            Pobierz mecz do pliku
          </button>
        )}
        <button className="secondary-button" onClick={() => void copy()}>
          Kopiuj opis błędu
        </button>
      </div>
      {copied !== null && (
        <p role="status">
          {copied
            ? 'Skopiowano opis błędu.'
            : 'Nie udało się skopiować. Rozwiń opis błędu i skopiuj go ręcznie.'}
        </p>
      )}
      <details>
        <summary>Opis błędu</summary>
        <pre>{report}</pre>
      </details>
    </main>
  );
}

export default ErrorBoundary;
