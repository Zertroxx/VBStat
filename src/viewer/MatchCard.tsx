import { dateText, opponentText } from '../utils/eventDisplay';
import { describeListedSets } from '../utils/matchListText';
import { isInProgress } from './competitions';
import type { SharedListItem } from './sharedReader';

// Mecz na liście: data, przeciwnik i wynik.
function MatchCard({
  item,
  isSelected,
  onOpen,
}: {
  item: SharedListItem;
  isSelected: boolean;
  onOpen: () => void;
}) {
  const { result, scores } = describeListedSets(item.sets);
  return (
    <button
      className={`viewer-card ${isSelected ? 'selected' : ''}`}
      aria-pressed={isSelected}
      onClick={onOpen}
    >
      <span>
        <span className="viewer-date">
          {dateText(item.date)}
          {isInProgress(item) && <em> · w toku</em>}
        </span>
        <strong>{opponentText(item.opponent)}</strong>
        {result && <span className="viewer-scores">{scores}</span>}
      </span>
      {result && <b>{result}</b>}
    </button>
  );
}

export default MatchCard;
