import { useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { SharingControls } from '../app/useSharing';
import {
  addTeam,
  changePlayer,
  changeTeam,
  removeTeam,
  sharedNumbers,
  teamMembers,
} from '../domain/teamEdits';
import type { MemberGroup } from '../domain/teamEdits';
import type { Match, Player, TeamData } from '../types';
import { currentDay } from '../utils/dates';
import { newId } from '../utils/ids';
import type { Id } from '../utils/ids';
import { countPlayers, formatPeriod } from '../utils/teamText';
import AddPlayers from './AddPlayers';
import PlayerForm from './PlayerForm';
import RemovalBox from './RemovalBox';
import TeamLinkPanel from './TeamLinkPanel';

const GROUPS: { id: MemberGroup; label: string; empty: string }[] = [
  { id: 'current', label: 'Obecni', empty: 'Nikogo nie ma teraz w tej drużynie.' },
  { id: 'former', label: 'Byli', empty: 'Nikt nie odszedł z tej drużyny.' },
  { id: 'archived', label: 'Zarchiwizowani', empty: 'Archiwum jest puste.' },
];

interface TeamsScreenProps {
  data: TeamData;
  canEdit: boolean;
  notice: string | null;
  match: Match;
  loadPreviousMatch: () => Match | null;
  // Dane z bazy, a nie z tej przeglądarki. Bieżący mecz jest wtedy osobno.
  isShared?: boolean;
  canManage?: boolean; // tworzenie i usuwanie, tylko dla admina
  isReadOnly?: boolean; // np. bez internetu: widać, ale nie da się zmienić
  sharing?: SharingControls | null; // link i ukrywanie zawodników; null: dane tej przeglądarki
  // Zapis w bazie trwa, a wynik false zostawia otwarty formularz.
  onChange: (data: TeamData) => void | Promise<boolean>;
  onMenu: () => void;
}

// Telefon: otwarty formularz zastępuje listy (teams.css, ta sama szerokość).
const PHONE = '(max-width: 700px)';

type View = { kind: 'list' } | { kind: 'add' } | { kind: 'player'; playerId: Id };

// Ekran drużyn i zawodników. Zmienia tylko listę drużyn, nigdy bieżący mecz.
function TeamsScreen({
  data,
  canEdit,
  notice,
  match,
  loadPreviousMatch,
  isShared = false,
  canManage = true,
  isReadOnly = false,
  sharing = null,
  onChange,
  onMenu,
}: TeamsScreenProps) {
  const [teamId, setTeamId] = useState<Id | null>(null); // null: pierwsza z listy
  const [group, setGroup] = useState<MemberGroup>('current');
  const [view, setView] = useState<View>({ kind: 'list' });
  const [showArchived, setShowArchived] = useState(false);
  // Pole nazwy: nowej drużyny albo zmienianej.
  const [naming, setNaming] = useState<'new' | 'rename' | null>(null);
  const [teamName, setTeamName] = useState('');
  const [isRemovingTeam, setIsRemovingTeam] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Zawodnik zarchiwizowany przed chwilą, do przycisku "Cofnij" w komunikacie.
  const [justArchivedId, setJustArchivedId] = useState<Id | null>(null);
  const hasChanges = useRef(false); // niezapisane zmiany w otwartym formularzu
  const listScroll = useRef(0); // przewinięcie strony przed otwarciem formularza

  const today = currentDay();
  const team =
    data.teams.find(({ id }) => id === teamId) ??
    data.teams.find(({ isArchived }) => !isArchived) ??
    data.teams[0];
  const members = teamMembers(data, team.id, today);
  const shownMembers = members.filter((member) => member.group === group);
  const edited =
    view.kind === 'player'
      ? members.find(({ player }) => player.id === view.playerId)
      : undefined;
  const archivedCount = data.teams.filter(({ isArchived }) => isArchived).length;
  const listedTeams = data.teams.filter(
    ({ id, isArchived }) => !isArchived || showArchived || id === team.id
  );

  const hasLink = (id: Id) =>
    sharing?.sharing?.links.some(({ teamId, isActive }) => teamId === id && isActive) === true;
  const isHidden = (id: Id) => sharing?.sharing?.hiddenPlayers.includes(id) === true;
  // Przy otwartym formularzu zawodnika link tylko by przeszkadzał.
  const isLinkVisible = sharing !== null && canManage && view.kind === 'list';

  // Numery, które w tej chwili lub później ma więcej niż jedna osoba.
  const repeated = new Map<number, Set<string>>();
  for (const { player } of members.filter((member) => member.group !== 'archived')) {
    for (const { number } of sharedNumbers(data, team.id, player.id, today)) {
      repeated.set(number, (repeated.get(number) ?? new Set()).add(player.name));
    }
  }

  const removalProblem =
    match.team.id === team.id
      ? 'Nie można usunąć: to drużyna z bieżącego meczu.'
      : data.teams.length === 1 && !isShared
        ? 'Nie można usunąć jedynej drużyny.'
        : null;

  // Zamyka formularze. Przy niezapisanych zmianach najpierw pyta o zgodę.
  function leaveForm(): boolean {
    if (hasChanges.current && !window.confirm('Porzucić niezapisane zmiany?')) {
      return false;
    }
    closeForms();
    return true;
  }

  function closeForms() {
    hasChanges.current = false;
    setView({ kind: 'list' });
    setNaming(null);
    setIsRemovingTeam(false);
    setMessage(null);
    setJustArchivedId(null);
  }

  function change(next: TeamData, onSaved: () => void) {
    const result = onChange(next);
    if (result instanceof Promise) {
      void result.then((isSaved) => isSaved && onSaved());
    } else {
      onSaved();
    }
  }

  function saveAndClose(next: TeamData, text: string, onSaved?: () => void) {
    change(next, () => {
      closeForms();
      setMessage(text);
      onSaved?.();
    });
  }

  function openView(next: View) {
    if (leaveForm()) {
      showForm(next);
    }
  }

  function showForm(next: View) {
    listScroll.current = document.documentElement.scrollTop;
    setView(next);
  }

  // Na telefonie formularz zaczyna się od góry, a po zamknięciu wraca się do
  // tego samego miejsca listy.
  const isFormOpen = view.kind !== 'list';
  useLayoutEffect(() => {
    if (!isFormOpen || !window.matchMedia?.(PHONE).matches) {
      return;
    }
    document.documentElement.scrollTop = 0;
    return () => {
      document.documentElement.scrollTop = listScroll.current;
    };
  }, [isFormOpen]);

  function selectTeam(id: Id) {
    if (leaveForm()) {
      setTeamId(id);
      setGroup('current');
    }
  }

  function startNaming(kind: 'new' | 'rename') {
    if (leaveForm()) {
      setTeamName(kind === 'new' ? '' : team.name);
      setNaming(kind);
    }
  }

  function saveName(e: FormEvent) {
    e.preventDefault();
    const name = teamName.trim();
    const renamedId = naming === 'rename' ? team.id : null;
    if (
      !name ||
      (data.teams.some((item) => item.name === name && item.id !== renamedId) &&
        !window.confirm(`Drużyna „${name}” już istnieje. Zapisać drugą o tej samej nazwie?`))
    ) {
      return;
    }
    if (renamedId) {
      saveAndClose(changeTeam(data, renamedId, { name }), 'Zmieniono nazwę drużyny.');
      return;
    }
    const id = newId();
    saveAndClose(
      addTeam(data, id, name),
      `Utworzono drużynę „${name}”. Teraz dodaj zawodników.`,
      () => {
        setTeamId(id);
        setGroup('current');
        showForm({ kind: 'add' });
      }
    );
  }

  function setTeamArchived(isArchived: boolean) {
    if (leaveForm()) {
      change(changeTeam(data, team.id, { isArchived }), () => {
        setTeamId(team.id);
        setMessage(isArchived ? 'Drużyna jest w archiwum.' : 'Przywrócono drużynę.');
      });
    }
  }

  // Po zapisie mówi, gdzie szukać zawodnika, jeśli zniknął z otwartej listy.
  function savePlayer(next: TeamData, playerId: Id) {
    const saved = teamMembers(next, team.id, today).find(({ player }) => player.id === playerId);
    const name = saved?.player.name;
    const nextGroup = saved?.group;
    const label = GROUPS.find(({ id }) => id === nextGroup)?.label;
    saveAndClose(
      next,
      nextGroup === group ? `Zapisano „${name}”.` : `Zapisano „${name}”. Jest teraz na liście „${label}”.`
    );
  }

  // Archiwum obejmuje wszystkie drużyny, więc przy kilku najpierw to wyjaśnia.
  function archivePlayer({ id, name }: Player) {
    const teamNames = data.teams
      .filter((item) => data.memberships.some((m) => m.teamId === item.id && m.playerId === id))
      .map((item) => `„${item.name}”`);
    const question = [
      `Zarchiwizować zawodnika „${name}” we wszystkich drużynach?`,
      `Zniknie z list wyboru w drużynach: ${teamNames.join(', ')}. Zapisane mecze się nie zmienią.`,
      'Jeśli odszedł tylko z jednej z nich, anuluj i wpisz tam datę w polu „Do”.',
    ].join('\n\n');
    if ((teamNames.length > 1 && !window.confirm(question)) || !leaveForm()) {
      return;
    }
    change(changePlayer(data, id, { isArchived: true }), () => {
      setMessage(
        `Zawodnik „${name}” jest w archiwum. Znajdziesz go na liście „Zarchiwizowani” ${
          teamNames.length > 1 ? 'w każdej z jego drużyn' : 'w tej drużynie'
        }.`
      );
      setJustArchivedId(id);
    });
  }

  function restorePlayer(playerId: Id) {
    if (leaveForm()) {
      const name = data.players.find(({ id }) => id === playerId)?.name;
      change(changePlayer(data, playerId, { isArchived: false }), () =>
        setMessage(`Przywrócono z archiwum: „${name}”.`)
      );
    }
  }

  function nameForm(label: string, button: string) {
    return (
      <form className="team-name-form" onSubmit={saveName}>
        <input
          autoFocus
          aria-label={label}
          placeholder={label}
          maxLength={60}
          value={teamName}
          onChange={(e) => {
            setTeamName(e.target.value);
            hasChanges.current = true;
          }}
        />
        <button type="submit" className="primary-button" disabled={!teamName.trim() || isReadOnly}>
          {button}
        </button>
        <button type="button" className="secondary-button" onClick={closeForms}>
          Anuluj
        </button>
      </form>
    );
  }

  return (
    <div className="app teams-screen">
      <header className="topbar">
        <button className="secondary-button" onClick={onMenu}>
          Menu
        </button>
        <strong className="app-name">VBStat</strong>
        <h1>Drużyny i zawodnicy</h1>
        {!isShared && <p className="match-info">Bieżący mecz: {match.team.name}</p>}
      </header>

      {notice && (
        <p className="storage-notice" role="alert">
          {notice}
        </p>
      )}

      {canEdit && (
        <main
          className={`teams-layout ${edited || view.kind === 'add' ? 'with-form' : ''} ${
            isLinkVisible ? 'with-link' : ''
          }`}
        >
          <section className="team-panel team-list" aria-label="Lista drużyn">
            <h2>Drużyny</h2>
            {listedTeams.map((item) => (
              <button
                key={item.id}
                className={`team-button ${item.id === team.id ? 'selected' : ''}`}
                aria-pressed={item.id === team.id}
                onClick={() => selectTeam(item.id)}
              >
                <strong>{item.name}</strong>
                <span>
                  {countPlayers(
                    teamMembers(data, item.id, today).filter((member) => member.group === 'current')
                      .length
                  )}
                  {item.isArchived && ' · archiwum'}
                  {hasLink(item.id) && ' · link aktywny'}
                </span>
              </button>
            ))}
            {naming === 'new' ? (
              nameForm('Nazwa nowej drużyny', 'Utwórz')
            ) : (
              canManage && (
                <button
                  className="secondary-button"
                  disabled={isReadOnly}
                  onClick={() => startNaming('new')}
                >
                  ＋ Nowa drużyna
                </button>
              )
            )}
            {archivedCount > 0 && (
              <button className="link-button" onClick={() => setShowArchived(!showArchived)}>
                {showArchived ? 'Ukryj zarchiwizowane' : `Pokaż zarchiwizowane (${archivedCount})`}
              </button>
            )}
          </section>

          {isLinkVisible && <TeamLinkPanel key={team.id} team={team} controls={sharing} />}

          {view.kind === 'add' ? (
            <AddPlayers
              key={team.id}
              data={data}
              team={team}
              isReadOnly={isReadOnly}
              onEdit={() => {
                hasChanges.current = true;
              }}
              onSave={(next, count) =>
                saveAndClose(next, `Dodano: ${countPlayers(count)}.`, () => setGroup('current'))
              }
              onCancel={leaveForm}
            />
          ) : (
            <section className="team-panel" aria-label={`Drużyna: ${team.name}`}>
              <div className="team-heading">
                {naming === 'rename' ? (
                  nameForm('Nazwa drużyny', 'Zapisz')
                ) : (
                  <>
                    <h2>{team.name}</h2>
                    {canManage && (
                      <>
                        <button
                          className="small-button"
                          disabled={isReadOnly}
                          onClick={() => startNaming('rename')}
                        >
                          Zmień nazwę
                        </button>
                        <button
                          className="small-button"
                          disabled={isReadOnly}
                          onClick={() => setTeamArchived(!team.isArchived)}
                        >
                          {team.isArchived ? 'Przywróć z archiwum' : 'Archiwizuj'}
                        </button>
                        <button
                          className="small-button"
                          disabled={removalProblem !== null || isReadOnly}
                          title={removalProblem ?? undefined}
                          onClick={() => {
                            if (leaveForm()) {
                              setIsRemovingTeam(true);
                            }
                          }}
                        >
                          Usuń
                        </button>
                      </>
                    )}
                  </>
                )}
                <button
                  className="primary-button"
                  disabled={isReadOnly}
                  onClick={() => openView({ kind: 'add' })}
                >
                  ＋ Dodaj zawodników
                </button>
              </div>

              {message && (
                <p className="team-note" role="status">
                  {message}{' '}
                  {justArchivedId && (
                    <button
                      className="link-button"
                      disabled={isReadOnly}
                      onClick={() => restorePlayer(justArchivedId)}
                    >
                      Cofnij
                    </button>
                  )}
                </p>
              )}
              {isRemovingTeam && removalProblem === null && !isReadOnly && (
                <RemovalBox
                  question={`Usunąć drużynę „${team.name}” na stałe?`}
                  warnings={[
                    ...(loadPreviousMatch()?.team.id === team.id
                      ? ['Uwaga: do tej drużyny należy kopia poprzedniego meczu w tej przeglądarce.']
                      : []),
                    'Aplikacja nie widzi meczów zapisanych w plikach. Jeśli drużyna mogła w którymś grać, wybierz archiwizację.',
                    'Znikną numery i okresy w tej drużynie. Zawodnicy zostaną i będzie można dodać ich do innej. Usunięcia nie da się cofnąć.',
                  ]}
                  confirmLabel="Tak, usuń na stałe"
                  isArchived={team.isArchived}
                  onArchive={() => setTeamArchived(true)}
                  onConfirm={() => {
                    saveAndClose(
                      removeTeam(data, team.id),
                      `Usunięto drużynę „${team.name}”.`,
                      () => setTeamId(null)
                    );
                  }}
                  onCancel={() => setIsRemovingTeam(false)}
                />
              )}

              <div className="team-groups">
                {GROUPS.map(({ id, label }) => (
                  <button
                    key={id}
                    className={`choice-button ${group === id ? 'selected' : ''}`}
                    aria-pressed={group === id}
                    onClick={() => {
                      if (leaveForm()) {
                        setGroup(id);
                      }
                    }}
                  >
                    {label} ({members.filter((member) => member.group === id).length})
                  </button>
                ))}
              </div>

              {group === 'current' && repeated.size > 0 && (
                <div className="team-warning" role="status">
                  <strong>Ten sam numer w tym samym czasie</strong>
                  {[...repeated].map(([number, names]) => (
                    <p key={number}>
                      Numer {number}: {[...names].join(', ')}
                    </p>
                  ))}
                </div>
              )}

              {shownMembers.length === 0 ? (
                <p className="team-hint">{GROUPS.find(({ id }) => id === group)!.empty}</p>
              ) : (
                <table className="team-table">
                  <thead>
                    <tr>
                      <th scope="col">Nr</th>
                      <th scope="col">Zawodnik</th>
                      <th scope="col">W drużynie</th>
                      {!edited && (
                        <th scope="col" className="other-teams">
                          Inne drużyny
                        </th>
                      )}
                      <th scope="col" aria-label="Działania" />
                    </tr>
                  </thead>
                  <tbody>
                    {shownMembers.map(({ player, shown }) => (
                      <tr key={player.id} className={player.id === edited?.player.id ? 'selected' : ''}>
                        <td>{shown.number}</td>
                        <th scope="row">
                          {player.name}
                          {isHidden(player.id) && (
                            <small className="player-hidden">ukryty przed oglądającymi</small>
                          )}
                        </th>
                        <td>{formatPeriod(shown)}</td>
                        {!edited && (
                          <td className="other-teams">
                            {data.teams
                              .filter(({ id }) => id !== team.id)
                              .flatMap((other) => {
                                const member = teamMembers(data, other.id, today).find(
                                  (item) => item.player.id === player.id
                                );
                                return member ? [`${other.name} (nr ${member.shown.number})`] : [];
                              })
                              .join(', ')}
                          </td>
                        )}
                        <td>
                          <button
                            className="small-button"
                            disabled={isReadOnly}
                            aria-label={`Edytuj: ${player.name}`}
                            onClick={() => openView({ kind: 'player', playerId: player.id })}
                          >
                            Edytuj
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {group === 'former' && (
                <p className="team-hint">
                  Byli zawodnicy zostają w meczach, w których grali. Nie można ich wybrać do
                  meczu po dacie odejścia.
                </p>
              )}
            </section>
          )}

          {edited && (
            <PlayerForm
              key={`${team.id}:${edited.player.id}`}
              data={data}
              team={team}
              member={edited}
              match={match}
              previousMatch={loadPreviousMatch()}
              canRemove={canManage}
              isHidden={sharing?.sharing ? isHidden(edited.player.id) : null}
              onSetHidden={
                sharing && canManage && !sharing.isBusy
                  ? (next) => sharing.setHidden(edited.player.id, next)
                  : null
              }
              isReadOnly={isReadOnly}
              onEdit={() => {
                hasChanges.current = true;
              }}
              onSave={(next) => savePlayer(next, edited.player.id)}
              onSetArchived={(isArchived) =>
                isArchived ? archivePlayer(edited.player) : restorePlayer(edited.player.id)
              }
              onRemove={(next) => saveAndClose(next, `Usunięto „${edited.player.name}”.`)}
              onCancel={leaveForm}
            />
          )}
        </main>
      )}
    </div>
  );
}

export default TeamsScreen;
