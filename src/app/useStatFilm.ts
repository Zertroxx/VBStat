// Film otwarty z liczby w statystykach. Jest osobnym wpisem w historii
// przeglądarki, więc „Wstecz” wraca do statystyk, a nie do poprzedniego ekranu.
import { useEffect, useState } from 'react';

const isInHistory = () =>
  (window.history.state as { isStatFilm?: boolean } | null)?.isStatFilm === true;

export function useStatFilm(canShow: boolean) {
  // Po odświeżeniu strony wybór przepada, więc nie ma czego pokazać.
  const [isOpen, setIsOpen] = useState(() => canShow && isInHistory());

  useEffect(() => {
    const update = () => setIsOpen(isInHistory());
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);

  return {
    // Ukryty ekran mógł zostać otwarty, choć historia poszła już dalej.
    isOpen: isOpen && canShow && isInHistory(),
    open() {
      window.history.pushState({ ...window.history.state, isStatFilm: true }, '');
      setIsOpen(true);
      document.documentElement.scrollTop = 0;
    },
    close: () => window.history.back(),
  };
}
