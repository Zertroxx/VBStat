import { matchSets } from '../domain/competitionSummary';
import type { Played } from '../domain/competitionSummary';
import type { Score, SetStatus } from '../types';
import { dateText, opponentText } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { describeListedSets } from '../utils/matchListText';

export interface CompetitionMatch {
  id: Id;
  date: string | null;
  opponent: string | null;
  sets: { status: SetStatus; officialScore: Score | null }[];
  played: Played | null; // null: jeszcze nie wiadomo, czy zakończony
}

interface CompetitionMatchesProps {
  matches: CompetitionMatch[];
  openLabel: string; // co robi kliknięcie przeciwnika
  onOpen: (id: Id) => void;
}

// Tabela meczów rozgrywek.
function CompetitionMatches({ matches, openLabel, onOpen }: CompetitionMatchesProps) {
  return (
    <div className="team-panel">
      <h3>Mecze</h3>
      <table className="team-table">
        <thead>
          <tr>
            <th scope="col">Data</th>
            <th scope="col">Przeciwnik</th>
            <th scope="col">Wynik</th>
            <th scope="col">Sety</th>
          </tr>
        </thead>
        <tbody>
          {matches.map(({ id, date, opponent, sets, played }) => {
            const { won, lost } = played ? matchSets(played) : { won: 0, lost: 0 };
            const outcome = !played
              ? '…'
              : !played.isFinished
                ? 'w toku'
                : `${won}:${lost} ${won > lost ? 'wygrana' : won < lost ? 'porażka' : 'remis'}`;
            return (
              <tr key={id}>
                <td>{dateText(date)}</td>
                <th scope="row">
                  <button
                    className="link-button"
                    aria-label={`${openLabel}: ${opponentText(opponent)}, ${dateText(date)}`}
                    onClick={() => onOpen(id)}
                  >
                    {opponentText(opponent)}
                  </button>
                </th>
                <td className={played?.isFinished && won !== lost ? (won > lost ? 'won' : 'lost') : ''}>
                  {outcome}
                </td>
                <td>{describeListedSets(sets).scores}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default CompetitionMatches;
