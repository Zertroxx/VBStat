import type { ReactNode } from 'react';
import type { AdvancedLine } from '../domain/advancedStats';
import { countReceptions } from '../domain/receptions';
import { allReceptions, positiveShare } from '../domain/statFormulas';
import type { Id } from '../utils/ids';
import { receptionFilter, receptionResults } from '../utils/receptionZones';
import { showNumber, showRatio } from '../utils/statSections';
import type { StatViewState } from '../utils/statView';
import { receptionZoneNames } from '../utils/zoneNames';

interface ReceptionComparisonProps {
  people: { id: Id; title: string; line: AdvancedLine }[];
  team: AdvancedLine;
  playerId: Id | null; // wyróżniony wiersz
  state: Pick<StatViewState, 'mode' | 'receptionRotation' | 'receptionZone'>;
  // Liczba, którą można zaznaczyć do filmu. resultId null: każde przyjęcie.
  renderCount: (id: Id, resultId: string | null, name: string, content: string) => ReactNode;
  onClose: () => void;
}

// Kto i jak przyjmował: w klikniętej strefie albo na całym boisku.
function ReceptionComparison({
  people,
  team,
  playerId,
  state,
  renderCount,
  onClose,
}: ReceptionComparisonProps) {
  const { mode, receptionRotation, receptionZone } = state;
  const countIn = (line: AdvancedLine) =>
    countReceptions(line, receptionFilter(state, receptionZone ?? 'any'));
  const rows = people
    .map((person) => ({ ...person, count: countIn(person.line) }))
    .filter(({ count }) => allReceptions(count) > 0)
    .toSorted((a, b) => allReceptions(b.count) - allReceptions(a.count));

  const row = (
    title: string,
    line: AdvancedLine,
    count: ReturnType<typeof countIn>,
    id: Id | null // null: cała drużyna
  ) => {
    const cells = [
      { resultId: null, label: 'Przyjęcia', value: allReceptions(count) },
      ...receptionResults.map((item) => ({
        resultId: item.id,
        label: item.label,
        value: count[item.id],
      })),
    ];
    const positive = showRatio(positiveShare(count));
    return (
      <tr key={id} className={id !== null && id === playerId ? 'selected' : ''}>
        <th scope="row">{title}</th>
        {cells.map(({ resultId, label, value }) => {
          const text = showNumber(value, mode, line);
          return (
            <td key={label} className={resultId === 'error' && value > 0 ? 'lost' : undefined}>
              {id !== null && value > 0
                ? renderCount(id, resultId, `${label.toLowerCase()}, ${title}, ${text}`, text)
                : text}
            </td>
          );
        })}
        <td>
          {positive.text}
          <small>{positive.detail}</small>
        </td>
      </tr>
    );
  };

  return (
    <section
      className={`team-panel ${receptionZone === null ? '' : 'adv-zone'}`}
      aria-label="Kto przyjmował"
    >
      <div className="adv-heading">
        <h2>
          {receptionZone === null ? 'Całe boisko' : `Strefa ${receptionZoneNames[receptionZone]}`}
        </h2>
        {receptionZone !== null && (
          <button className="secondary-button" onClick={onClose}>
            Całe boisko
          </button>
        )}
      </div>
      <p className="team-hint" role="status">
        {receptionRotation === null ? 'Każda rotacja' : `Rotacja P${receptionRotation}`}.
        {rows.length === 0 && ' Przy tym wyborze nikt nie przyjmował.'}
      </p>
      {rows.length > 0 && (
        <div className="stats-scroll">
          <table className="stats-table" aria-label="Przyjęcia zawodników">
            <thead>
              <tr>
                <th scope="col">Zawodnik</th>
                <th scope="col">Przyj.</th>
                {receptionResults.map(({ id, label, short }) => (
                  <th scope="col" key={id} title={label}>
                    {short}
                  </th>
                ))}
                <th scope="col">Pozyt. %</th>
              </tr>
            </thead>
            <tbody>{rows.map(({ id, title, line, count }) => row(title, line, count, id))}</tbody>
            <tfoot>{row('Cała drużyna', team, countIn(team), null)}</tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

export default ReceptionComparison;
