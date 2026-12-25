// Co jest otwarte na stronie dla oglądających: kod z adresu i wybrany mecz.
import { useEffect, useState } from 'react';
import type { Id } from '../utils/ids';

const codeFromAddress = () => window.location.hash.slice(1);

// Wybrany mecz jest w historii przeglądarki, a nie w adresie. Działa więc „Wstecz”
// i odświeżenie, a skopiowany adres to zawsze link do drużyny.
const matchFromHistory = () =>
  (window.history.state as { matchId?: Id } | null)?.matchId ?? null;

export function useViewerPage() {
  const [code, setCode] = useState(codeFromAddress);
  const [matchId, setMatchId] = useState(matchFromHistory);

  useEffect(() => {
    const update = () => {
      setCode(codeFromAddress());
      setMatchId(matchFromHistory());
    };
    window.addEventListener('popstate', update);
    window.addEventListener('hashchange', update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('hashchange', update);
    };
  }, []);

  function show(next: Id | null, replace: boolean) {
    window.history[replace ? 'replaceState' : 'pushState'](next && { matchId: next }, '');
    setMatchId(next);
    document.documentElement.scrollTop = 0;
  }

  return { code, matchId, show };
}

const WIDE = '(min-width: 900px)';

// Na szerokim ekranie lista meczów i statystyki są obok siebie.
export function useIsWide(): boolean {
  const [isWide, setIsWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const update = () => setIsWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return isWide;
}
