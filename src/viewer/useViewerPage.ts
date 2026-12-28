// Co jest otwarte na stronie dla oglądających: kod z adresu i wybrany mecz.
import { useEffect, useState } from 'react';
import type { Id } from '../utils/ids';

const codeFromAddress = () => window.location.hash.slice(1);

// Wybrany mecz jest w historii przeglądarki, a nie w adresie. Działa więc „Wstecz”
// i odświeżenie, a skopiowany adres to zawsze link do drużyny.
interface Page {
  matchId: Id | null; // null: lista
  isFilm: boolean; // film i akcje zamiast statystyk
  isAdvanced: boolean; // statystyki zaawansowane: wybranego meczu albo wszystkich
  isCompetitions?: boolean; // zakładka „Rozgrywki”
  // Wybrane rozgrywki. Przy statystykach zaawansowanych: tylko z ich meczów.
  competitionId?: Id | null;
}

function pageFromHistory(): Page {
  const state = window.history.state as Partial<Page> | null;
  return {
    matchId: state?.matchId ?? null,
    isFilm: state?.isFilm === true,
    isAdvanced: state?.isAdvanced === true,
    isCompetitions: state?.isCompetitions === true,
    competitionId: state?.competitionId ?? null,
  };
}

export function useViewerPage() {
  const [code, setCode] = useState(codeFromAddress);
  const [page, setPage] = useState(pageFromHistory);

  useEffect(() => {
    const update = () => {
      setCode(codeFromAddress());
      setPage(pageFromHistory());
    };
    window.addEventListener('popstate', update);
    window.addEventListener('hashchange', update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('hashchange', update);
    };
  }, []);

  // replace: bez nowego wpisu, więc „Wstecz” pominie obecny widok.
  function show(next: Page, replace: boolean) {
    window.history[replace ? 'replaceState' : 'pushState'](next, '');
    setPage(next);
    document.documentElement.scrollTop = 0;
  }

  return { code, ...page, show };
}

// Telefon trzymany poziomo bywa szeroki, ale jest niski, więc zostaje przy
// widoku telefonu.
const WIDE = '(min-width: 900px) and (min-height: 500px)';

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
