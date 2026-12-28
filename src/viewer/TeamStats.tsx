import { useState } from 'react';
import { useStatMatches } from '../app/useStatMatches';
import ChosenStats from '../components/ChosenStats';
import type { Id } from '../utils/ids';
import { chooseEntries, datedFirst } from '../utils/matchListText';
import type { StatViewState } from '../utils/statView';
import type { SharedListItem, SharedReader } from './sharedReader';
import { useSharedRead, versionOf } from './useSharedRead';

interface TeamStatsProps {
  reader: SharedReader;
  code: string;
  items: SharedListItem[];
  startMatchIds: Id[] | null; // otwarto przy tych meczach; null: wszystkie
  state: StatViewState;
  onChange: (state: StatViewState) => void;
  showsRecordings: boolean;
  onReload: () => void;
}

// Statystyki zaawansowane z udostępnionych meczów.
function TeamStats({ reader, code, items, startMatchIds, state, onChange, showsRecordings, onReload }: TeamStatsProps) {
  const [chosenIds, setChosenIds] = useState<Id[] | null>(startMatchIds);
  const { read, hiddenPlayers } = useSharedRead(reader, code, items);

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
