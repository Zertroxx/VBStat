import { useCallback, useMemo, useState } from 'react';
import { useStatMatches } from '../app/useStatMatches';
import ChosenStats from '../components/ChosenStats';
import type { Id } from '../utils/ids';
import { chooseEntries, datedFirst } from '../utils/matchListText';
import type { StatViewState } from '../utils/statView';
import { PROBLEMS } from './problems';
import type { SharedListItem, SharedReader } from './sharedReader';

const versionOf = ({ version }: SharedListItem) => version;

interface TeamStatsProps {
  reader: SharedReader;
  code: string;
  items: SharedListItem[];
  startMatchId: Id | null; // otwarto przy tym meczu; null: wszystkie
  state: StatViewState;
  onChange: (state: StatViewState) => void;
  showsRecordings: boolean;
  onReload: () => void;
}

// Statystyki zaawansowane z udostępnionych meczów.
function TeamStats({ reader, code, items, startMatchId, state, onChange, showsRecordings, onReload }: TeamStatsProps) {
  const [chosenIds, setChosenIds] = useState<Id[] | null>(startMatchId ? [startMatchId] : null);
  const [hidden, setHidden] = useState<ReadonlyMap<Id, Id[]>>(new Map());

  const read = useCallback(
    async (id: Id) => {
      const answer = await reader.readMatch(code, items.find((item) => item.id === id)!);
      if (answer.kind === 'ok') {
        const { match, hiddenPlayers } = answer.value;
        setHidden((now) => new Map(now).set(id, hiddenPlayers));
        return { kind: 'ok' as const, match };
      }
      return {
        kind: 'problem' as const,
        text:
          answer.kind === 'invalid'
            ? 'Drużyna mogła cofnąć ich udostępnienie.'
            : PROBLEMS[answer.kind].text,
      };
    },
    [reader, code, items]
  );
  const hiddenPlayers = useMemo(() => [...hidden.values()].flat(), [hidden]);

  const entries = datedFirst(items);
  const shown = chooseEntries(entries, chosenIds);
  const loaded = useStatMatches(read, null, shown, versionOf);
  return (
    <ChosenStats
      entries={entries}
      shown={shown}
      canPick
      loaded={loaded}
      state={state}
      hiddenPlayers={hiddenPlayers}
      canWatch={showsRecordings}
      onPick={setChosenIds}
      onRetry={onReload}
      onChange={onChange}
    />
  );
}

export default TeamStats;
