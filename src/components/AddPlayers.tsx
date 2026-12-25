import { useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { addMembers, playersNamed, sharedNumbers } from '../domain/teamEdits';
import type { NewMember } from '../domain/teamEdits';
import type { Player, Team, TeamData } from '../types';
import { newId } from '../utils/ids';
import type { Id } from '../utils/ids';
import { DATE_LIMITS, NUMBER_PROBLEM, parseNumber } from '../utils/teamText';

interface AddPlayersProps {
  data: TeamData;
  team: Team;
  isReadOnly: boolean; // formularz zostaje otwarty, ale nie da się zapisać
  onEdit: () => void; // są niezapisane zmiany
  onSave: (data: TeamData, count: number) => void;
  onCancel: () => void;
}

// Dodawanie do drużyny osób z innych drużyn i zupełnie nowych.
function AddPlayers({ data, team, isReadOnly, onEdit, onSave, onCancel }: AddPlayersProps) {
  // Zaznaczone osoby: ID zawodnika → wpisany numer.
  const [chosen, setChosen] = useState<Record<Id, string>>({});
  const [added, setAdded] = useState<NewMember[]>([]); // dopisane z pola nazwy
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [from, setFrom] = useState('');
  // Dopisywana osoba nazywa się tak samo jak ktoś, kogo już znamy.
  const [namesakes, setNamesakes] = useState<Player[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const isInTeam = (playerId: Id) =>
    data.memberships.some((item) => item.teamId === team.id && item.playerId === playerId);
  const choices = data.players
    .filter((player) => !player.isArchived && !isInTeam(player.id))
    .toSorted((a, b) => a.name.localeCompare(b.name, 'pl'));

  // Najnowsza przynależność w każdej drużynie, np. "Moja drużyna, nr 7".
  function describePlayer(playerId: Id): string {
    const parts = data.teams.flatMap(({ id, name: teamName }) => {
      const latest = latestIn(playerId, id);
      return latest ? [`${teamName}, nr ${latest.number}`] : [];
    });
    return parts.join('; ') || 'bez drużyny';
  }

  function latestIn(playerId: Id, teamId: Id | null) {
    return data.memberships
      .filter((item) => item.playerId === playerId && (teamId === null || item.teamId === teamId))
      .toSorted((a, b) => (a.from ?? '').localeCompare(b.from ?? ''))
      .at(-1);
  }

  function startEdit() {
    setProblem(null);
    onEdit();
  }

  function toggle(playerId: Id) {
    startEdit();
    setChosen(({ [playerId]: current, ...rest }) =>
      current === undefined
        ? { ...rest, [playerId]: String(latestIn(playerId, null)?.number ?? '') }
        : rest
    );
  }

  function addToList(playerId: Id) {
    startEdit();
    setAdded([...added, { playerId, name: name.trim(), number: parseNumber(number)! }]);
    setName('');
    setNumber('');
    setNamesakes(null);
  }

  // "Dopisz": przy znanej nazwie najpierw pyta, czy to ta sama osoba.
  function addNew() {
    if (!name.trim() || parseNumber(number) === null) {
      setProblem(name.trim() ? NUMBER_PROBLEM : 'Podaj nazwę zawodnika.');
      return;
    }
    const same = playersNamed(
      {
        ...data,
        players: [
          ...data.players,
          ...added
            .filter(({ playerId }) => !data.players.some(({ id }) => id === playerId))
            .map((item) => ({ id: item.playerId, name: item.name, isArchived: false })),
        ],
      },
      name
    );
    if (same.length > 0) {
      setProblem(null);
      setNamesakes(same);
    } else {
      addToList(newId());
    }
  }

  function handleEnter(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addNew();
    }
  }

  // To ta sama osoba: zaznacza ją zamiast tworzyć drugą.
  function chooseNamesake(player: Player) {
    if (choices.some(({ id }) => id === player.id)) {
      startEdit();
      setChosen({ ...chosen, [player.id]: number });
      setName('');
      setNumber('');
      setNamesakes(null);
    } else {
      addToList(player.id); // z archiwum, więc nie ma jej na liście obok
    }
  }

  const isListed = (playerId: Id) => added.some((item) => item.playerId === playerId);
  const chosenIds = Object.keys(chosen) as Id[];
  const hasBadNumber = chosenIds.some((id) => parseNumber(chosen[id]) === null);
  const members: NewMember[] = [
    ...chosenIds.map((playerId) => ({
      playerId,
      name: '',
      number: parseNumber(chosen[playerId]) ?? -1,
    })),
    ...added,
  ];
  const next = addMembers(data, team.id, members, from || null);
  const shared = hasBadNumber
    ? []
    : members.flatMap(({ playerId }) => {
        const player = next.players.find(({ id }) => id === playerId)!;
        return sharedNumbers(next, team.id, playerId).map((item) => ({
          key: [playerId, item.player.id].toSorted().join(),
          text: `Numer ${item.number}: ${[player.name, item.player.name].toSorted().join(' i ')}`,
        }));
      });
  const sharedTexts = [...new Map(shared.map(({ key, text }) => [key, text])).entries()];

  function save(e: FormEvent) {
    e.preventDefault();
    if (name.trim()) {
      setProblem(`Najpierw kliknij „Dopisz” przy „${name.trim()}” albo wyczyść to pole.`);
    } else if (hasBadNumber) {
      setProblem(NUMBER_PROBLEM);
    } else {
      onSave(next, members.length);
    }
  }

  return (
    <form className="add-players" onSubmit={save}>
      <section className="team-panel">
        <h2>Dodaj zawodników: {team.name}</h2>
        {choices.length === 0 ? (
          <p className="team-hint">Nie ma osób z innych drużyn. Dopisz nowe obok.</p>
        ) : (
          <>
            <p className="team-hint">
              Zaznacz osoby, które już znasz. Numer możesz zmienić, dotyczy tylko tej drużyny.
            </p>
            <table className="team-table">
              <thead>
                <tr>
                  <th scope="col">Zawodnik</th>
                  <th scope="col">Teraz</th>
                  <th scope="col">Numer tutaj</th>
                </tr>
              </thead>
              <tbody>
                {choices.map((player) => (
                  <tr key={player.id}>
                    <th scope="row">
                      <label className="player-choice">
                        <input
                          type="checkbox"
                          checked={chosen[player.id] !== undefined}
                          onChange={() => toggle(player.id)}
                        />
                        {player.name}
                      </label>
                    </th>
                    <td>{describePlayer(player.id)}</td>
                    <td>
                      {chosen[player.id] !== undefined && (
                        <input
                          className="number-input"
                          aria-label={`Numer: ${player.name}`}
                          inputMode="numeric"
                          maxLength={2}
                          value={chosen[player.id]}
                          onChange={(e) => {
                            startEdit();
                            setChosen({ ...chosen, [player.id]: e.target.value });
                          }}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <section className="team-panel team-form">
        <h2>Nowi zawodnicy</h2>
        <div className="new-player-row">
          <label className="team-field">
            Nazwa
            <input
              value={name}
              maxLength={60}
              placeholder="np. Jan W."
              onKeyDown={handleEnter}
              onChange={(e) => {
                setName(e.target.value);
                setNamesakes(null);
                startEdit();
              }}
            />
          </label>
          <label className="team-field">
            Numer
            <input
              inputMode="numeric"
              maxLength={2}
              value={number}
              onKeyDown={handleEnter}
              onChange={(e) => {
                setNumber(e.target.value);
                setNamesakes(null);
                startEdit();
              }}
            />
          </label>
          <button type="button" className="secondary-button" onClick={addNew}>
            Dopisz
          </button>
        </div>

        {namesakes && (
          <div className="team-warning" role="alertdialog" aria-label="Ta sama osoba?">
            <strong>„{name.trim()}” już jest na liście. Czy to ta sama osoba?</strong>
            {namesakes.map((player) =>
              isListed(player.id) || isInTeam(player.id) ? (
                <p key={player.id}>
                  {isInTeam(player.id)
                    ? 'Taka osoba już jest lub była w tej drużynie. Jeśli o nią chodzi, zmień jej okres w edycji zawodnika.'
                    : 'Taka osoba jest już dopisana poniżej.'}
                </p>
              ) : (
                <button
                  type="button"
                  className="secondary-button"
                  key={player.id}
                  onClick={() => chooseNamesake(player)}
                >
                  Tak: {describePlayer(player.id)}
                  {player.isArchived && ' (wróci z archiwum)'}
                </button>
              )
            )}
            <div className="team-buttons">
              <button type="button" className="secondary-button" onClick={() => addToList(newId())}>
                Nie, to ktoś inny
              </button>
              <button type="button" className="secondary-button" onClick={() => setNamesakes(null)}>
                Wróć
              </button>
            </div>
          </div>
        )}

        {added.length > 0 && (
          <ul className="new-players">
            {added.map((item) => (
              <li key={item.playerId}>
                <span>{item.number}</span>
                <strong>{item.name}</strong>
                <button
                  type="button"
                  className="secondary-button"
                  aria-label={`Usuń z listy: ${item.name}`}
                  onClick={() => setAdded(added.filter((other) => other !== item))}
                >
                  Usuń
                </button>
              </li>
            ))}
          </ul>
        )}

        <label className="team-field">
          W drużynie od (opcjonalnie)
          <input
            type="date"
            {...DATE_LIMITS}
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              startEdit();
            }}
          />
        </label>
        <p className="team-hint">
          Data dotyczy wszystkich dodawanych. Bez niej zawodnika da się wybrać także do
          wcześniejszych meczów.
        </p>

        {sharedTexts.length > 0 && (
          <div className="team-warning" role="status">
            <strong>Ten sam numer w tym samym czasie</strong>
            {sharedTexts.map(([key, text]) => (
              <p key={key}>{text}</p>
            ))}
            <p>Możesz to poprawić teraz albo później.</p>
          </div>
        )}
        {problem && (
          <p className="team-problem" role="alert">
            {problem}
          </p>
        )}

        <div className="team-buttons">
          <button
            type="submit"
            className="primary-button"
            disabled={members.length === 0 || isReadOnly}
          >
            Dodaj zawodników ({members.length})
          </button>
          <button type="button" className="secondary-button" onClick={onCancel}>
            Anuluj
          </button>
        </div>
      </section>
    </form>
  );
}

export default AddPlayers;
