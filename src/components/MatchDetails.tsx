import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Competitions } from '../app/useCompetitions';
import { isTeamKnown, rosterMismatches } from '../domain/matchRoster';
import { describeMatch, matchTitle } from '../storage/matchFile';
import type { Match, TeamData } from '../types';
import { DATE_LIMITS, formatPeriod } from '../utils/teamText';
import CompetitionPicker from './CompetitionPicker';
import GameSystemPicker from './GameSystemPicker';
import OppositeSidePicker from './OppositeSidePicker';

interface MatchDetailsProps {
  match: Match;
  data: TeamData;
  competitions: Competitions | null; // null: bez logowania nie ma rozgrywek
  previous: Match | null; // kopia poprzedniego meczu, tylko bez logowania
  isShared: boolean; // mecze są w bazie, a nie tylko w przeglądarce
  canReplace: boolean; // false: przeglądarka nie zapisuje zmian
  notice: ReactNode;
  question: ReactNode; // pytanie przed zastąpieniem meczu, zamiast formularzy
  onSave: (
    changes: Pick<Match, 'date' | 'opponent' | 'competition' | 'gameSystem' | 'oppositeRunsRight'>
  ) => void;
  onNewMatch: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onRestore: () => void;
  onBack: () => void;
  onMenu: () => void;
}

// Dane bieżącego meczu oraz nowy mecz, pliki i kopia poprzedniego.
function MatchDetails({
  match,
  data,
  competitions,
  previous,
  isShared,
  canReplace,
  notice,
  question,
  onSave,
  onNewMatch,
  onExport,
  onImport,
  onRestore,
  onBack,
  onMenu,
}: MatchDetailsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // Tylko to, co zmieniono w formularzu. Reszta pochodzi z meczu.
  const [changes, setChanges] = useState<{
    date?: string;
    opponent?: string;
    competition?: Match['competition'];
    gameSystem?: Match['gameSystem'];
    runsRight?: boolean;
  }>({});
  const [isSaved, setIsSaved] = useState(false);

  const date = changes.date ?? match.date ?? '';
  const opponent = changes.opponent ?? match.opponent ?? '';
  // null to świadomy wybór „Bez rozgrywek”, więc nie zastępuje go wartość z meczu.
  const competition = changes.competition !== undefined ? changes.competition : match.competition;
  const gameSystem = changes.gameSystem ?? match.gameSystem;
  const runsRight = changes.runsRight ?? match.oppositeRunsRight ?? false;
  const mismatches = date ? rosterMismatches(match, data, date) : [];
  const outside = mismatches.filter(({ numberThen }) => numberThen === null);
  const renumbered = mismatches.filter(({ numberThen }) => numberThen !== null);

  function change(next: typeof changes) {
    // Funkcja, bo nowe rozgrywki wracają z bazy po chwili.
    setChanges((current) => ({ ...current, ...next }));
    setIsSaved(false);
  }

  function save(e: FormEvent) {
    e.preventDefault();
    onSave({
      date: date || null,
      opponent: opponent.trim() || null,
      competition,
      gameSystem,
      oppositeRunsRight: runsRight || undefined,
    });
    setChanges({});
    setIsSaved(true);
  }

  return (
    <div className="app teams-screen">
      <header className="topbar">
        <button className="secondary-button" onClick={onMenu}>
          Menu
        </button>
        <strong className="app-name">VBStat</strong>
        <h1>Dane meczu</h1>
        <button className="primary-button topbar-end" onClick={onBack}>
          Wróć do rejestrowania
        </button>
      </header>

      {notice}
      {question}

      <main className="details-layout" hidden={Boolean(question)}>
        <section className="team-panel team-form" aria-label="Bieżący mecz">
          <h2>Bieżący mecz</h2>
          <form onSubmit={save}>
            <p className="team-field">
              Drużyna <strong className="fixed-value">{match.team.name}</strong>
            </p>
            {!isTeamKnown(match, data) && (
              <p className="team-note">
                Tej drużyny nie ma na liście drużyn. Mecz działa w całości, ale do
                składu nie można dodać nowych osób.
              </p>
            )}
            <label className="team-field">
              Data meczu
              <input
                type="date"
                {...DATE_LIMITS}
                value={date}
                onChange={(e) => change({ date: e.target.value })}
              />
            </label>
            {!date && (
              <div className="team-warning">
                <strong>Ten mecz nie ma daty</strong>
                <p>Uzupełnij ją, gdy będziesz ją znać. Rejestrować możesz dalej.</p>
              </div>
            )}
            <label className="team-field">
              Przeciwnik (opcjonalnie)
              <input
                value={opponent}
                maxLength={60}
                placeholder="np. AZS"
                onChange={(e) => change({ opponent: e.target.value })}
              />
            </label>
            {competitions && (
              <CompetitionPicker
                teamId={match.team.id}
                value={competition}
                competitions={competitions}
                canAddHere={isTeamKnown(match, data)}
                onChange={(value) => change({ competition: value })}
              />
            )}
            <div className="team-field">
              System gry
              <GameSystemPicker
                value={gameSystem}
                onChange={(value) => change({ gameSystem: value })}
              />
            </div>
            <div className="team-field">
              Atakujący przy przyjęciu w P1
              <OppositeSidePicker
                value={runsRight}
                onChange={(value) => change({ runsRight: value })}
              />
            </div>
            {match.sets.some(({ config }) => config) && (
              <p className="team-hint">
                Zmiana dotyczy setów, które dopiero skonfigurujesz. System i stronę
                atakującego w skonfigurowanym secie zmienisz w jego konfiguracji.
              </p>
            )}

            {mismatches.length > 0 && (
              <div className="team-warning" role="status">
                {outside.length > 0 && (
                  <>
                    <strong>W tym dniu poza drużyną: {outside.length}</strong>
                    <ul>
                      {outside.map(({ player, periods, eventCount }) => (
                        <li key={player.id}>
                          {player.name} (
                          {periods.map(formatPeriod).join(', ') || 'nie ma go na liście drużyny'}),
                          zdarzenia: {eventCount}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {renumbered.length > 0 && (
                  <>
                    <strong>Inny numer w tym dniu: {renumbered.length}</strong>
                    <ul>
                      {renumbered.map(({ player, numberThen }) => (
                        <li key={player.id}>
                          {player.name}: w drużynie {numberThen}, w meczu {player.number}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p>
                  Skład, numery i zdarzenia w meczu się nie zmienią. Sprawdź datę albo okresy na
                  ekranie drużyn.
                </p>
              </div>
            )}

            <div className="team-buttons">
              <button type="submit" className="primary-button">
                {mismatches.length > 0 && changes.date !== undefined
                  ? 'Zapisz mimo to'
                  : 'Zapisz dane'}
              </button>
              {Object.keys(changes).length > 0 && (
                <button type="button" className="secondary-button" onClick={() => setChanges({})}>
                  Anuluj
                </button>
              )}
            </div>
            {isSaved && (
              <p className="team-note" role="status">
                Zapisano dane meczu.
              </p>
            )}
            <p className="team-hint">
              Zapisane: {describeMatch(match)}. Skład zmienisz na ekranie rejestrowania.
            </p>
          </form>
        </section>

        <section className="team-panel team-form" aria-label="Inne mecze i pliki">
          <h2>Inne mecze i pliki</h2>
          {!canReplace && (
            <p className="team-warning">
              Przeglądarka nie zapisuje teraz zmian, więc nie można zastąpić meczu.
            </p>
          )}
          <div className="team-option">
            <div>
              <h3>Nowy mecz</h3>
              <p className="team-hint">Wybierz drużynę, datę i skład.</p>
            </div>
            <button className="primary-button" disabled={!canReplace} onClick={onNewMatch}>
              Nowy mecz
            </button>
          </div>
          <div className="team-option">
            <div>
              <h3>Zapisz do pliku</h3>
              <p className="team-hint">
                Kopia bieżącego meczu na dysku, także do przeniesienia na inny komputer.
              </p>
            </div>
            <button className="secondary-button" onClick={onExport}>
              Eksportuj mecz
            </button>
          </div>
          <div className="team-option">
            <div>
              <h3>Wczytaj z pliku</h3>
              <p className="team-hint">
                {isShared
                  ? 'Otworzy mecz z pliku i zapisze go w bazie. Aplikacja najpierw zapyta o zgodę.'
                  : 'Zastąpi bieżący mecz. Aplikacja najpierw zapyta o zgodę.'}
              </p>
            </div>
            <button
              className="secondary-button"
              disabled={!canReplace}
              onClick={() => inputRef.current?.click()}
            >
              Importuj mecz
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".json,application/json"
              aria-label="Plik z meczem"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = ''; // ten sam plik można wybrać jeszcze raz
                if (file) {
                  onImport(file);
                }
              }}
            />
          </div>
          {previous && (
            <div className="team-option">
              <div>
                <h3>Poprzedni mecz</h3>
                <p className="team-hint">
                  {matchTitle(previous)}, {describeMatch(previous)}. Jedyna kopia w tej
                  przeglądarce.
                </p>
              </div>
              <button className="secondary-button" disabled={!canReplace} onClick={onRestore}>
                Przywróć poprzedni mecz
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default MatchDetails;
