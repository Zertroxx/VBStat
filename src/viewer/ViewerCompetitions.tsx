import { useState } from 'react';
import { useStatMatches } from '../app/useStatMatches';
import CompetitionMatches from '../components/CompetitionMatches';
import CompetitionOverview from '../components/CompetitionOverview';
import { summarizeCompetition } from '../domain/competitionSummary';
import type { Id } from '../utils/ids';
import { competitionMatches, sharedCompetitions } from './competitions';
import MatchCard from './MatchCard';
import type { SharedListItem, SharedReader } from './sharedReader';
import { useSharedRead, versionOf } from './useSharedRead';

interface ViewerCompetitionsProps {
  reader: SharedReader;
  code: string;
  items: SharedListItem[];
  competitionId: Id;
  isWide: boolean;
  onChoose: (competitionId: Id) => void;
  onOpen: (matchId: Id) => void;
  onStats: () => void; // statystyki zaawansowane z meczów tych rozgrywek
  onReload: () => void;
}

// Zakładka „Rozgrywki”: podsumowanie z udostępnionych meczów.
function ViewerCompetitions({
  reader,
  code,
  items,
  competitionId,
  isWide,
  onChoose,
  onOpen,
  onStats,
  onReload,
}: ViewerCompetitionsProps) {
  const { read, hiddenPlayers } = useSharedRead(reader, code, items);
  const shown = competitionMatches(items, competitionId);
  const loaded = useStatMatches(read, null, shown, versionOf);

  // Ta sama tablica, dopóki nie zmieni się któryś z meczów: od niej zależy liczenie.
  const [ready, setReady] = useState(loaded.matches);
  if (ready.length !== loaded.matches.length || ready.some((item, i) => item !== loaded.matches[i])) {
    setReady(loaded.matches);
  }

  const statsButton = (
    <button className="primary-button viewer-stats-button" onClick={onStats}>
      Statystyki zaawansowane z tych meczów
    </button>
  );

  return (
    <section className="competition" aria-label="Podsumowanie rozgrywek">
      <header>
        <div role="group" aria-label="Rozgrywki">
          {sharedCompetitions(items).map(({ id, name }) => (
            <button
              key={id}
              className={`choice-button ${id === competitionId ? 'selected' : ''}`}
              aria-pressed={id === competitionId}
              onClick={() => onChoose(id)}
            >
              {name}
            </button>
          ))}
        </div>
        {isWide && statsButton}
      </header>
      {loaded.problems.length > 0 && (
        <p className="team-warning" role="alert">
          Liczby nie obejmują meczów, których nie udało się pobrać: {loaded.problems.length}.{' '}
          {loaded.problems[0].text}{' '}
          <button className="secondary-button" onClick={onReload}>
            Pobierz listę od nowa
          </button>
        </p>
      )}
      {loaded.waiting > 0 && (
        <p className="team-hint" role="status">
          Pobieranie meczów: {shown.length - loaded.waiting} z {shown.length}…
        </p>
      )}
      <CompetitionOverview
        summary={summarizeCompetition(shown)}
        matches={ready}
        isLoading={loaded.waiting > 0}
        hiddenPlayers={hiddenPlayers}
      >
        {isWide ? (
          <CompetitionMatches
            matches={shown.map((item) => ({ ...item, played: item }))}
            openLabel="Otwórz mecz"
            onOpen={onOpen}
          />
        ) : (
          <div className="viewer-list">
            <h3>Mecze</h3>
            {shown.map((item) => (
              <MatchCard key={item.id} item={item} isSelected={false} onOpen={() => onOpen(item.id)} />
            ))}
          </div>
        )}
      </CompetitionOverview>
      {!isWide && statsButton}
      <p className="team-hint">
        Liczby tylko z udostępnionych meczów. Bilans, sety i małe punkty liczą tylko mecze
        zakończone.
      </p>
    </section>
  );
}

export default ViewerCompetitions;
