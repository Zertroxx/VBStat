import { useState } from 'react';
import type { MatchEntry } from '../database/matchSync';
import { formatDate } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { describeListedSets } from '../utils/matchListText';
import { countPart } from '../utils/backupText';

export type StatEntry = Pick<MatchEntry, 'id' | 'date' | 'opponent' | 'sets'>;

interface StatMatchPickerProps {
  entries: StatEntry[]; // mecze jednej drużyny, od najnowszych
  chosen: Id[];
  onApply: (ids: Id[]) => void;
  onCancel: () => void;
}

const LAST = 5;

// Wybór meczów do statystyk: wszystkie, ostatnie, zakres dat albo pojedyncze.
function StatMatchPicker({ entries, chosen, onApply, onCancel }: StatMatchPickerProps) {
  const [ids, setIds] = useState<Id[]>(chosen);
  const [range, setRange] = useState({ from: '', to: '' });
  const dated = entries.filter(({ date }) => date !== null);

  function chooseRange(next: typeof range) {
    setRange(next);
    if (next.from || next.to) {
      setIds(
        dated
          .filter(({ date }) => (!next.from || date! >= next.from) && (!next.to || date! <= next.to))
          .map(({ id }) => id)
      );
    }
  }

  function choose(next: Id[]) {
    setRange({ from: '', to: '' });
    setIds(next);
  }

  return (
    <section className="team-panel stat-picker" aria-label="Wybór meczów">
      <div className="stat-picker-quick">
        <button className="choice-button" onClick={() => choose(entries.map(({ id }) => id))}>
          Wszystkie
        </button>
        {dated.length > LAST && (
          <button
            className="choice-button"
            onClick={() => choose(dated.slice(0, LAST).map(({ id }) => id))}
          >
            Ostatnie {LAST}
          </button>
        )}
        <label>
          Od
          <input
            type="date"
            value={range.from}
            onChange={(e) => chooseRange({ ...range, from: e.target.value })}
          />
        </label>
        <label>
          Do
          <input
            type="date"
            value={range.to}
            onChange={(e) => chooseRange({ ...range, to: e.target.value })}
          />
        </label>
      </div>
      <div className="stat-picker-list">
        {entries.map(({ id, date, opponent, sets }) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={ids.includes(id)}
              onChange={(e) =>
                choose(e.target.checked ? [...ids, id] : ids.filter((item) => item !== id))
              }
            />
            <span>
              {opponent ?? 'Bez przeciwnika'}
              <small>{date ? formatDate(date) : 'bez daty'}</small>
            </span>
            <span className="stat-picker-result">{describeListedSets(sets).result ?? 'w toku'}</span>
          </label>
        ))}
      </div>
      <div className="stat-picker-end">
        <button className="primary-button" disabled={ids.length === 0} onClick={() => onApply(ids)}>
          Pokaż {countPart(ids.length, 'matches')}
        </button>
        <button className="secondary-button" onClick={onCancel}>
          Anuluj
        </button>
      </div>
    </section>
  );
}

export default StatMatchPicker;
