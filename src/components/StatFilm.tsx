import type { ComponentProps } from 'react';
import FilmView from './FilmView';

// Film otwarty z liczby w statystykach, z powrotem do nich.
function StatFilm({ onClose, ...film }: ComponentProps<typeof FilmView> & { onClose: () => void }) {
  return (
    <div className="stat-film">
      <header>
        <button className="secondary-button" onClick={onClose}>
          ‹ Wróć do statystyk
        </button>
        <h2>Film i akcje</h2>
      </header>
      <FilmView {...film} />
    </div>
  );
}

export default StatFilm;
