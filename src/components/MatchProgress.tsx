import { useState } from 'react';
import { setProgress } from '../domain/setProgress';
import type { Match, TeamSide } from '../types';
import { formatScore } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import SetChart from './SetChart';

// Przebieg seta przy meczu bez filmu: wykres i najdłuższa seria każdej drużyny.
function MatchProgress({ match }: { match: Match }) {
  const [setId, setSetId] = useState<Id | null>(null); // null: pierwszy set
  const set = match.sets.find(({ id }) => id === setId) ?? match.sets[0];
  const { steps, runs } = setProgress(set);

  function longest(side: TeamSide): string {
    const run = runs
      .filter(({ team }) => team === side)
      .toSorted((a, b) => b.to - b.from - (a.to - a.from))[0];
    if (!run) {
      return 'bez serii od 4 punktów';
    }
    const before = run.from > 0 ? steps[run.from - 1].score : { us: 0, opponent: 0 };
    return `${run.to - run.from} pkt, z ${formatScore(before)} na ${formatScore(steps[run.to - 1].score)}`;
  }

  return (
    <div className="match-progress">
      {match.sets.length > 1 && (
        <div role="group" aria-label="Przebieg którego seta">
          {match.sets.map((item) => (
            <button
              key={item.id}
              className={`choice-button ${item.id === set.id ? 'selected' : ''}`}
              aria-pressed={item.id === set.id}
              onClick={() => setSetId(item.id)}
            >
              Set {item.number}
            </button>
          ))}
        </div>
      )}
      <SetChart set={set} title={`Set ${set.number}`} />
      {runs.length > 0 && (
        <p>
          <strong>Najdłuższe serie.</strong> My: {longest('us')}. Przeciwnik: {longest('opponent')}.
        </p>
      )}
    </div>
  );
}

export default MatchProgress;
