import type { AdvancedLine } from '../domain/advancedStats';
import { attackKill, countAttacks } from '../domain/statFormulas';
import type { Rotation } from '../types';
import { chosenAttacks, zoneAmount, zoneMetrics } from '../utils/attackZones';
import type { Id } from '../utils/ids';
import { showAttackEfficiency, showNumber, showRatio } from '../utils/statSections';
import type { StatViewState } from '../utils/statView';
import { zoneNames } from '../utils/zoneNames';

interface ZoneComparisonProps {
  zone: Rotation;
  people: { id: Id; title: string; line: AdvancedLine }[];
  team: AdvancedLine;
  playerId: Id | null; // wyróżniony wiersz
  state: Pick<StatViewState, 'mode' | 'attackPhase' | 'attackRotation' | 'zoneMetric'>;
  onClose: () => void;
}

// Wszyscy, którzy atakowali z klikniętej strefy.
function ZoneComparison({ zone, people, team, playerId, state, onClose }: ZoneComparisonProps) {
  const { mode, zoneMetric } = state;
  const countIn = (line: AdvancedLine) =>
    countAttacks(chosenAttacks(line, state).filter((attack) => attack.zone === zone));
  const rows = people
    .map((person) => ({ ...person, count: countIn(person.line) }))
    .filter(({ count }) => count.attempts > 0)
    .toSorted(
      (a, b) =>
        zoneAmount(b.count, zoneMetric) - zoneAmount(a.count, zoneMetric) ||
        b.count.attempts - a.count.attempts
    );
  const total = { id: null, title: 'Cała drużyna', line: team, count: countIn(team) };

  const row = ({ id, title, line, count }: (typeof rows)[number] | typeof total) => {
    const kill = showRatio(attackKill(count));
    const efficiency = showAttackEfficiency(count);
    return (
      <tr key={id} className={id !== null && id === playerId ? 'selected' : ''}>
        <th scope="row">{title}</th>
        <td>{showNumber(count.attempts, mode, line)}</td>
        <td className={count.points > 0 ? 'won' : undefined}>
          {showNumber(count.points, mode, line)}
        </td>
        <td className={count.lost > 0 ? 'lost' : undefined}>{showNumber(count.lost, mode, line)}</td>
        <td>{kill.text}</td>
        <td>{efficiency.text}</td>
      </tr>
    );
  };

  return (
    <section className="team-panel adv-zone" aria-label="Porównanie w strefie">
      <div className="adv-heading">
        <h2>Strefa {zoneNames[zone]}</h2>
        <button className="secondary-button" onClick={onClose}>
          Zamknij
        </button>
      </div>
      <p className="team-hint" role="status">
        {rows.length === 0
          ? 'Przy tym wyborze nikt stąd nie atakował.'
          : `Wszyscy, którzy stąd atakowali. Kolejność: ${zoneMetrics.find(({ id }) => id === zoneMetric)!.label.toLowerCase()}.`}
      </p>
      {rows.length > 0 && (
        <div className="stats-scroll">
          <table className="stats-table">
            <thead>
              <tr>
                <th scope="col">Zawodnik</th>
                <th scope="col">Próby</th>
                <th scope="col">Punkty</th>
                <th scope="col">Str.</th>
                <th scope="col">Skut.</th>
                <th scope="col">Efekt.</th>
              </tr>
            </thead>
            <tbody>{rows.map(row)}</tbody>
            <tfoot>{row(total)}</tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

export default ZoneComparison;
