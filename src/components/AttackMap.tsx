import type { AdvancedLine, AttackCount } from '../domain/advancedStats';
import { COURT_ORDER } from '../domain/lineup';
import { ROTATIONS } from '../domain/rotation';
import { attackEfficiency, attackKill, countAttacks } from '../domain/statFormulas';
import type { StatMode } from '../domain/statFormulas';
import type { Rotation } from '../types';
import { attackPhases, showNumber, showRatio } from '../utils/statSections';
import type { ZoneMetric } from '../utils/statSections';
import type { StatViewState } from '../utils/statView';
import { zoneNames } from '../utils/zoneNames';

const METRICS: { id: ZoneMetric; label: string }[] = [
  { id: 'points', label: 'Punkty' },
  { id: 'lost', label: 'Stracone' },
  { id: 'attempts', label: 'Próby' },
  { id: 'kill', label: 'Skuteczność' },
  { id: 'efficiency', label: 'Efektywność' },
];

// Wartość, od której zależy kolor. Procenty jako ułamek, efektywność może być ujemna.
function amount(count: AttackCount, metric: ZoneMetric): number {
  if (metric === 'kill' || metric === 'efficiency') {
    const ratio = metric === 'kill' ? attackKill(count) : attackEfficiency(count);
    return ratio.attempts === 0 ? 0 : ratio.count / ratio.attempts;
  }
  return count[metric];
}

function shownValue(count: AttackCount, metric: ZoneMetric, mode: StatMode, line: AdvancedLine) {
  if (count.attempts === 0) {
    return '–';
  }
  if (metric === 'kill' || metric === 'efficiency') {
    return showRatio(metric === 'kill' ? attackKill(count) : attackEfficiency(count)).text;
  }
  return showNumber(count[metric], mode, line);
}

interface AttackMapProps {
  line: AdvancedLine;
  state: Pick<StatViewState, 'mode' | 'attackPhase' | 'attackRotation' | 'zoneMetric'>;
  onChange: (changes: Partial<StatViewState>) => void;
}

// Boisko ze strefami ataku. Im mocniejszy kolor, tym większa wartość.
function AttackMap({ line, state, onChange }: AttackMapProps) {
  const { mode, attackPhase, attackRotation, zoneMetric } = state;
  const attacks = line.attackList.filter(
    ({ phase, rotation }) =>
      (attackPhase === null || phase === attackPhase) &&
      (attackRotation === null || rotation === attackRotation)
  );
  const zones = COURT_ORDER.map((zone) => ({
    zone,
    count: countAttacks(attacks.filter((attack) => attack.zone === zone)),
  }));
  const unknown = attacks.filter(({ zone }) => zone === null).length;
  const isRatio = zoneMetric === 'kill' || zoneMetric === 'efficiency';
  const highest = isRatio ? 1 : Math.max(1, ...zones.map(({ count }) => amount(count, zoneMetric)));
  const number = (value: number) => showNumber(value, mode, line);

  return (
    <section className="team-panel" aria-label="Strefy ataku">
      <h2>Strefy ataku</h2>
      <p className="team-hint">
        {attackPhases.find(({ id }) => id === attackPhase)?.label ?? 'Wszystkie ataki'}
      </p>
      <div className="adv-map-filters">
        <select
          aria-label="Co pokazują kolory"
          value={zoneMetric}
          onChange={(e) => onChange({ zoneMetric: e.target.value as ZoneMetric })}
        >
          {METRICS.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Rotacja"
          value={attackRotation ?? ''}
          onChange={(e) =>
            onChange({
              attackRotation: e.target.value ? (Number(e.target.value) as Rotation) : null,
            })
          }
        >
          <option value="">Każda rotacja</option>
          {ROTATIONS.map((rotation) => (
            <option key={rotation} value={rotation}>
              P{rotation}
            </option>
          ))}
        </select>
      </div>
      <p className="net-label">siatka</p>
      <ul className="adv-map">
        {zones.map(({ zone, count }) => {
          const value = amount(count, zoneMetric);
          const isBad = zoneMetric === 'lost' || value < 0;
          return (
            <li
              key={zone}
              className={isBad ? 'bad' : ''}
              style={{ '--strength': Math.abs(value) / highest } as React.CSSProperties}
            >
              <span>{zoneNames[zone]}</span>
              <strong>{shownValue(count, zoneMetric, mode, line)}</strong>
              <small>
                {count.attempts === 0
                  ? 'brak ataków'
                  : `pkt ${number(count.points)} · str. ${number(count.lost)} · próby ${number(count.attempts)}`}
              </small>
            </li>
          );
        })}
      </ul>
      {unknown > 0 && (
        <p className="team-hint">
          Ataki w nieznanej strefie: {unknown}. Brakuje ustawienia albo roli zawodnika w secie.
        </p>
      )}
    </section>
  );
}

export default AttackMap;
