import { useState } from 'react';
import type { Match } from '../types';
import { formatDate } from '../utils/eventDisplay';
import FilmView from './FilmView';
import MatchProgress from './MatchProgress';
import MatchStatsView from './MatchStatsView';
import { hasFilm } from '../utils/film';

interface StatsScreenProps {
  match: Match;
  isVisible: boolean;
  onMenu: () => void;
}

// Ekran statystyk bieżącego meczu. Ukryty pamięta wybór, ale niczego nie liczy.
function StatsScreen({ match, isVisible, onMenu }: StatsScreenProps) {
  const { team, opponent, date } = match;
  // Mecz, przy którym wybrano film. Inny mecz zaczyna od statystyk.
  const [filmId, setFilmId] = useState<Match['id'] | null>(null);
  const canWatch = hasFilm(match);
  const isFilm = canWatch && filmId === match.id;
  return (
    <div className={`app teams-screen stats-screen ${isFilm ? 'film-host' : ''}`} hidden={!isVisible}>
      {isVisible && (
        <header className="topbar">
          <button className="secondary-button" onClick={onMenu}>
            Menu
          </button>
          <strong className="app-name">VBStat</strong>
          <h1>Statystyki podstawowe</h1>
          <div className="match-info">
            <strong>{opponent ? `${team.name} – ${opponent}` : team.name}</strong>
            <span>{date ? formatDate(date) : 'Data nieuzupełniona'}</span>
          </div>
        </header>
      )}
      {isVisible && canWatch && (
        <div className="stats-views" role="group" aria-label="Widok">
          {[false, true].map((film) => (
            <button
              key={String(film)}
              className={`choice-button ${film === isFilm ? 'selected' : ''}`}
              aria-pressed={film === isFilm}
              onClick={() => setFilmId(film ? match.id : null)}
            >
              {film ? 'Film i akcje' : 'Statystyki podstawowe'}
            </button>
          ))}
        </div>
      )}
      {/* Ukryty ekran nie ma odtwarzacza, więc film nie gra w tle. */}
      {isVisible && isFilm && <FilmView key={match.id} matches={[match]} hiddenPlayers={[]} />}
      {isVisible && !canWatch && <MatchProgress key={match.id} match={match} />}
      <MatchStatsView match={match} isVisible={isVisible && !isFilm} />
    </div>
  );
}

export default StatsScreen;
