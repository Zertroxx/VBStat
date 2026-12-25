import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  belongsElsewhere,
  changePlayer,
  isPlayerInMatch,
  removeMember,
  setPeriods,
  sharedNumbers,
} from '../domain/teamEdits';
import type { Member, Period } from '../domain/teamEdits';
import type { Match, Team, TeamData } from '../types';
import { nextDay } from '../utils/dates';
import { newId } from '../utils/ids';
import { DATE_LIMITS, findPeriodProblem, NUMBER_PROBLEM, parseNumber } from '../utils/teamText';
import RemovalBox from './RemovalBox';

interface PeriodRow {
  key: string;
  number: string;
  from: string; // puste: nieznany początek
  to: string; // puste: nadal w drużynie
}

interface PlayerFormProps {
  data: TeamData;
  team: Team;
  member: Member;
  match: Match;
  previousMatch: Match | null; // kopia poprzedniego meczu w przeglądarce
  canRemove: boolean;
  isHidden: boolean | null; // przed oglądającymi; null: nie dotyczy albo nie wiadomo
  onSetHidden: ((isHidden: boolean) => Promise<string | null>) | null; // null: nie wolno
  isReadOnly: boolean; // formularz zostaje otwarty, ale nie da się zapisać
  onEdit: () => void; // są niezapisane zmiany
  onSave: (data: TeamData) => void;
  onSetArchived: (isArchived: boolean) => void;
  onRemove: (data: TeamData) => void;
  onCancel: () => void;
}

// Edycja zawodnika: nazwa wspólna dla wszystkich drużyn oraz numery i okresy
// w wybranej drużynie.
function PlayerForm({
  data,
  team,
  member,
  match,
  previousMatch,
  canRemove,
  isHidden,
  onSetHidden,
  isReadOnly,
  onEdit,
  onSave,
  onSetArchived,
  onRemove,
  onCancel,
}: PlayerFormProps) {
  const { player } = member;
  const [name, setName] = useState(player.name);
  const [rows, setRows] = useState<PeriodRow[]>(() =>
    member.periods.map(({ number, from, to }) => ({
      key: newId(),
      number: String(number),
      from: from ?? '',
      to: to ?? '',
    }))
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [hidingProblem, setHidingProblem] = useState<string | null>(null);

  // null: któryś numer jest nieprawidłowy.
  const periods: Period[] | null = rows.every((row) => parseNumber(row.number) !== null)
    ? rows.map((row) => ({
        number: parseNumber(row.number)!,
        from: row.from || null,
        to: row.to || null,
      }))
    : null;
  const shared =
    periods && !player.isArchived
      ? sharedNumbers(setPeriods(data, team.id, player.id, periods), team.id, player.id)
      : [];

  const isElsewhere = belongsElsewhere(data, team.id, player.id);
  const isRemovalBlocked =
    isPlayerInMatch(match, player.id) && (!isElsewhere || match.team.id === team.id);

  function changeRows(next: PeriodRow[]) {
    setRows(next);
    setProblem(null);
    onEdit();
  }

  function changeRow(key: string, changes: Partial<PeriodRow>) {
    changeRows(rows.map((row) => (row.key === key ? { ...row, ...changes } : row)));
  }

  // Nowy okres zaczyna się domyślnie dzień po końcu ostatniego.
  function addPeriod() {
    const latest = rows.toSorted((a, b) => b.from.localeCompare(a.from))[0];
    changeRows([
      { key: newId(), number: latest.number, from: latest.to && nextDay(latest.to), to: '' },
      ...rows,
    ]);
  }

  function save(e: FormEvent) {
    e.preventDefault();
    const nextProblem = !name.trim()
      ? 'Podaj nazwę zawodnika.'
      : periods
        ? findPeriodProblem(periods)
        : NUMBER_PROBLEM;
    if (nextProblem || !periods) {
      setProblem(nextProblem);
      return;
    }
    onSave(
      setPeriods(changePlayer(data, player.id, { name: name.trim() }), team.id, player.id, periods)
    );
  }

  return (
    <section className="team-panel team-form" aria-label={`Edycja: ${player.name}`}>
      <h2>{player.name}</h2>

      <form onSubmit={save}>
        <label className="team-field">
          Nazwa, wspólna dla wszystkich jego drużyn
          <input
            value={name}
            maxLength={60}
            onChange={(e) => {
              setName(e.target.value);
              setProblem(null);
              onEdit();
            }}
          />
        </label>

        <h3>Okresy w drużynie „{team.name}”</h3>
        {rows.map((row) => (
          <div className="period-row" key={row.key}>
            <label className="team-field">
              Numer
              <input
                inputMode="numeric"
                maxLength={2}
                value={row.number}
                onChange={(e) => changeRow(row.key, { number: e.target.value })}
              />
            </label>
            <label className="team-field">
              Od
              <input
                type="date"
                {...DATE_LIMITS}
                value={row.from}
                onChange={(e) => changeRow(row.key, { from: e.target.value })}
              />
            </label>
            <label className="team-field">
              Do (włącznie)
              <input
                type="date"
                {...DATE_LIMITS}
                value={row.to}
                onChange={(e) => changeRow(row.key, { to: e.target.value })}
              />
            </label>
            <button
              type="button"
              className="secondary-button"
              aria-label="Usuń okres"
              title={rows.length === 1 ? 'Zawodnik musi mieć co najmniej jeden okres' : 'Usuń okres'}
              disabled={rows.length === 1}
              onClick={() => changeRows(rows.filter((item) => item !== row))}
            >
              ✕
            </button>
          </div>
        ))}
        <button type="button" className="secondary-button" onClick={addPeriod}>
          ＋ Dodaj okres
        </button>
        <p className="team-hint">
          Puste „Od” to nieznany początek, a puste „Do”: nadal w drużynie. Odejście to data
          w polu „Do”. Gdy zmienia się numer, zakończ okres i dodaj nowy.
        </p>

        {isPlayerInMatch(match, player.id) && (
          <p className="team-note">
            Bieżący mecz zachowa nazwę i numer zapisane w jego składzie.
          </p>
        )}
        {shared.length > 0 && (
          <div className="team-warning" role="status">
            <strong>Ten sam numer w tym samym czasie</strong>
            {shared.map(({ number, player: other }) => (
              <p key={other.id}>
                Numer {number} ma też {other.name}
              </p>
            ))}
            <p>Możesz zapisać mimo to.</p>
          </div>
        )}
        {problem && (
          <p className="team-problem" role="alert">
            {problem}
          </p>
        )}

        <div className="team-buttons">
          <button type="submit" className="primary-button" disabled={isReadOnly}>
            Zapisz zmiany
          </button>
          <button type="button" className="secondary-button" onClick={onCancel}>
            Anuluj
          </button>
        </div>
      </form>

      {isHidden !== null && (
        <div className="team-option">
          <div>
            <h3>{isHidden ? 'Ukryty przed oglądającymi' : 'Widoczny dla oglądających'}</h3>
            <p className="team-hint">
              {isHidden
                ? 'Oglądający widzą „Zawodnik ukryty” bez numeru, we wszystkich drużynach i meczach. Ty i statystycy nadal widzicie nazwę.'
                : 'Po ukryciu oglądający zobaczą „Zawodnik ukryty” bez numeru, we wszystkich drużynach i także w starych meczach. Liczby zostaną, więc koledzy mogą się domyślić, kto to.'}
              {!canRemove && ' Zmienia to admin.'}
            </p>
            {hidingProblem && (
              <p className="team-problem" role="alert">
                {hidingProblem}
              </p>
            )}
          </div>
          {canRemove && (
            <button
              type="button"
              className="secondary-button"
              disabled={isReadOnly || onSetHidden === null}
              onClick={() => {
                setHidingProblem(null);
                void onSetHidden?.(!isHidden).then(setHidingProblem);
              }}
            >
              {isHidden ? 'Pokaż' : 'Ukryj'}
            </button>
          )}
        </div>
      )}

      <div className="team-option">
        <p className="team-hint">
          {player.isArchived
            ? 'Zawodnik jest w archiwum, więc nie widać go na listach wyboru.'
            : 'Ukrywa zawodnika na listach wyboru. Można to cofnąć. Odejście z jednej drużyny to data w polu „Do”.'}
        </p>
        <button
          type="button"
          className="secondary-button"
          disabled={isReadOnly}
          onClick={() => onSetArchived(!player.isArchived)}
        >
          {player.isArchived ? 'Przywróć z archiwum' : 'Archiwizuj we wszystkich drużynach'}
        </button>
      </div>

      {canRemove && (
        <div className="team-option">
          <p className="team-hint">
            {isRemovalBlocked
              ? 'Nie można usunąć: zawodnik jest w bieżącym meczu.'
              : isElsewhere
                ? 'Tylko gdy dodano go tu przez pomyłkę. W innych drużynach zostanie.'
                : 'Trwałe usunięcie, tylko dla osoby dodanej przez pomyłkę.'}
          </p>
          <button
            type="button"
            className="danger-button"
            disabled={isRemovalBlocked || isReadOnly}
            onClick={() => setIsRemoving(true)}
          >
            {isElsewhere ? 'Usuń z tej drużyny' : 'Usuń na stałe'}
          </button>
        </div>
      )}

      {isRemoving && canRemove && !isRemovalBlocked && !isReadOnly && (
        <RemovalBox
          question={
            isElsewhere
              ? `Usunąć zawodnika „${player.name}” z drużyny „${team.name}”?`
              : `Usunąć zawodnika „${player.name}” na stałe?`
          }
          warnings={[
            ...(previousMatch && isPlayerInMatch(previousMatch, player.id)
              ? ['Uwaga: jest w kopii poprzedniego meczu w tej przeglądarce.']
              : []),
            'Nie ma go w bieżącym meczu, ale aplikacja nie widzi meczów zapisanych w plikach. Jeśli mógł w którymś grać, zakończ okres datą albo wybierz archiwizację. Usunięcia nie da się cofnąć.',
          ]}
          confirmLabel={isElsewhere ? 'Tak, usuń z drużyny' : 'Tak, usuń na stałe'}
          isArchived={player.isArchived}
          onArchive={() => onSetArchived(true)}
          onConfirm={() => onRemove(removeMember(data, team.id, player.id))}
          onCancel={() => setIsRemoving(false)}
        />
      )}
    </section>
  );
}

export default PlayerForm;
