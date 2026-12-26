import { useState } from 'react';
import type { ReactNode } from 'react';
import type { StatMatches } from '../app/useStatMatches';
import { useStatFilm } from '../app/useStatFilm';
import { formatDate } from '../utils/eventDisplay';
import { hasFilm } from '../utils/film';
import type { Id } from '../utils/ids';
import { choiceFilter } from '../utils/statView';
import type { StatViewState } from '../utils/statView';
import AdvancedStatsView from './AdvancedStatsView';
import FilmView from './FilmView';
import StatMatchPicker from './StatMatchPicker';
import type { StatEntry } from './StatMatchPicker';

const entryTitle = ({ opponent, date }: StatEntry) =>
  `${opponent ?? 'Bez przeciwnika'}, ${date ? formatDate(date) : 'bez daty'}`;

interface ChosenStatsProps<Entry extends StatEntry> {
  source?: ReactNode; // przed wyborem meczów, np. drużyna
  entries: Entry[]; // mecze jednej drużyny, od najnowszych
  shown: Entry[]; // wybrane z nich
  canPick: boolean;
  loaded: StatMatches<Entry>;
  state: StatViewState;
  hiddenPlayers?: Id[]; // strona z linku: bez numerów
  canWatch?: boolean; // strona z linku: czy drużyna udostępnia nagrania
  onPick: (ids: Id[] | null) => void; // null: wszystkie
  onRetry: () => void;
  onChange: (state: StatViewState) => void;
}

// Wybór meczów i statystyki zaawansowane z nich. To samo w aplikacji i na stronie
// dla oglądających; różni się tylko to, skąd są mecze.
function ChosenStats<Entry extends StatEntry>({
  source,
  entries,
  shown,
  canPick,
  loaded: { matches, problems, waiting },
  state,
  hiddenPlayers = [],
  canWatch = true,
  onPick,
  onRetry,
  onChange,
}: ChosenStatsProps<Entry>) {
  const [isPicking, setIsPicking] = useState(false);
  // Ta sama tablica, dopóki nie zmieni się któryś z meczów: od niej zależy liczenie.
  const [ready, setReady] = useState(matches);
  if (ready.length !== matches.length || ready.some((item, i) => item !== matches[i])) {
    setReady(matches);
  }

  // Zaznaczona liczba mogła dotyczyć meczu lub seta, którego nie ma już w wyborze.
  const { chosen } = state;
  const isChosenHere =
    chosen !== null &&
    (chosen.scopeId === null ||
      ready.some(
        ({ id, sets }) => id === chosen.scopeId || sets.some((set) => set.id === chosen.scopeId)
      ));
  const filter = isChosenHere ? choiceFilter(chosen, state.sectionId) : null;
  const canOpen = canWatch && ready.some(hasFilm);
  const film = useStatFilm(canOpen && filter !== null);

  if (film.isOpen && filter && waiting === 0) {
    return (
      <div className="stat-film">
        <header>
          <button className="secondary-button" onClick={film.close}>
            ‹ Wróć do statystyk
          </button>
          <h2>Film i akcje</h2>
        </header>
        <FilmView matches={ready} hiddenPlayers={hiddenPlayers} start={filter} />
      </div>
    );
  }

  const pickLabel =
    shown.length === 1 && entries.length > 1
      ? entryTitle(shown[0])
      : shown.length === entries.length
        ? `wszystkie (${shown.length})`
        : `${shown.length} z ${entries.length}`;

  return (
    <>
      <div className="adv-source">
        {source}
        {canPick && (
          <button
            className="secondary-button"
            aria-expanded={isPicking}
            onClick={() => setIsPicking(!isPicking)}
          >
            Mecze: {pickLabel}
          </button>
        )}
      </div>
      {isPicking && (
        <StatMatchPicker
          entries={entries}
          chosen={shown.map(({ id }) => id)}
          onApply={(ids) => {
            onPick(ids.length === entries.length ? null : ids);
            onChange({ ...state, setId: null });
            setIsPicking(false);
          }}
          onCancel={() => setIsPicking(false)}
        />
      )}
      {problems.length > 0 && (
        <p className="team-warning match-list-note" role="alert">
          <span>
            Statystyki nie obejmują meczów, których nie udało się pobrać:{' '}
            {problems.map(({ entry }) => entryTitle(entry)).join('; ')}. {problems[0].text}
          </span>
          <button className="secondary-button" onClick={onRetry}>
            Spróbuj ponownie
          </button>
        </p>
      )}
      {waiting > 0 ? (
        <p className="team-hint" role="status">
          Pobieranie meczów: {shown.length - waiting} z {shown.length}…
        </p>
      ) : (
        ready.length > 0 && (
          <AdvancedStatsView
            matches={ready}
            state={state}
            hiddenPlayers={hiddenPlayers}
            onFilm={canOpen ? film.open : null}
            onChange={onChange}
          />
        )
      )}
    </>
  );
}

export default ChosenStats;
