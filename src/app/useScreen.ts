// Który ekran jest otwarty. Nazwa ekranu jest w adresie (np. "#mecz"), więc
// działa "Wstecz" w przeglądarce, a odświeżenie zostawia użytkownika na miejscu.
import { useEffect, useState } from 'react';

export type Screen = 'menu' | 'match' | 'matches' | 'competitions' | 'details' | 'newMatch' | 'teams' | 'stats' | 'advancedStats' | 'backup' | 'login';

const HASHES: Record<Screen, string> = {
  menu: '',
  match: '#mecz',
  matches: '#mecze',
  competitions: '#rozgrywki',
  details: '#dane-meczu',
  newMatch: '#nowy-mecz',
  teams: '#druzyny',
  stats: '#statystyki',
  advancedStats: '#statystyki-zaawansowane',
  backup: '#kopia',
  login: '#logowanie',
};

// Znacznik w pamięci karty przeglądarki: jest po odświeżeniu, a w nowo otwartej
// karcie go nie ma.
export const TAB_KEY = 'vbstat:open-tab';

function screenFromAddress(): Screen {
  const screens = Object.keys(HASHES) as Screen[];
  return screens.find((screen) => HASHES[screen] === window.location.hash) ?? 'menu';
}

function addressOf(screen: Screen): string {
  return `${window.location.pathname}${window.location.search}${HASHES[screen]}`;
}

// Nowe uruchomienie zawsze zaczyna się od menu, także z adresu zapisanego
// w zakładkach razem z nazwą ekranu.
function firstScreen(): Screen {
  try {
    if (sessionStorage.getItem(TAB_KEY) === null) {
      sessionStorage.setItem(TAB_KEY, '1');
      window.history.replaceState(null, '', addressOf('menu'));
    }
  } catch {
    // Bez pamięci karty decyduje sam adres.
  }
  return screenFromAddress();
}

export function useScreen() {
  const [screen, setScreen] = useState(firstScreen);
  // Raz otwarty ekran zostaje w tle, więc wyjście z niego niczego nie gubi.
  const [opened, setOpened] = useState<Screen[]>([screen]);

  function show(next: Screen) {
    setScreen(next);
    setOpened((current) => (current.includes(next) ? current : [...current, next]));
    document.documentElement.scrollTop = 0;
  }

  useEffect(() => {
    const handleBack = () => show(screenFromAddress());
    window.addEventListener('popstate', handleBack);
    return () => window.removeEventListener('popstate', handleBack);
  }, []);

  return {
    screen,
    wasOpened: (name: Screen) => opened.includes(name),
    open(next: Screen) {
      if (next !== screen) {
        window.history.pushState(null, '', addressOf(next));
        show(next);
      }
    },
  };
}
