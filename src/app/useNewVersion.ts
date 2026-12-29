// Czy opublikowano nowszą wersję. Sprawdza po powrocie do karty, najwyżej raz na
// 15 minut, i sam niczego nie odświeża. Brak internetu i dziwne odpowiedzi
// pomija po cichu.
import { useEffect, useState } from 'react';
import { APP_VERSION } from '../utils/version';

const INTERVAL = 15 * 60 * 1000;

export function useNewVersion(current = APP_VERSION): boolean {
  const [isNew, setIsNew] = useState(false);

  useEffect(() => {
    if (current === 'dev' || isNew) {
      return;
    }
    let lastCheck: number | null = null;
    async function check() {
      try {
        const response = await fetch('/version.json', { cache: 'no-store' });
        const data = (response.ok ? await response.json() : null) as { version?: unknown } | null;
        if (typeof data?.version === 'string' && data.version !== current) {
          setIsNew(true);
        }
      } catch {
        // Sprawdzi przy następnym powrocie do karty.
      }
    }
    function handleReturn() {
      if (document.hidden || (lastCheck !== null && Date.now() - lastCheck < INTERVAL)) {
        return;
      }
      lastCheck = Date.now();
      void check();
    }
    document.addEventListener('visibilitychange', handleReturn);
    return () => document.removeEventListener('visibilitychange', handleReturn);
  }, [current, isNew]);

  return isNew;
}
