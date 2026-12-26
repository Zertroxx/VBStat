import type { AdvancedLine } from '../domain/advancedStats';
import { COURT_ORDER } from '../domain/lineup';
import { countReceptions } from '../domain/receptions';
import { ROTATIONS } from '../domain/rotation';
import { allReceptions } from '../domain/statFormulas';
import type { Rotation } from '../types';
import {
  receptionAmount,
  receptionFilter,
  receptionMetrics,
  receptionRatio,
  receptionResults,
} from '../utils/receptionZones';
import { showNumber, showRatio } from '../utils/statSections';
import type { ReceptionMetric } from '../utils/statSections';
import type { StatViewState } from '../utils/statView';
import { receptionZoneNames } from '../utils/zoneNames';

interface ReceptionMapProps {
  line: AdvancedLine; // zawodnik albo cała drużyna
  team: AdvancedLine;
  state: Pick<StatViewState, 'mode' | 'receptionMetric' | 'receptionRotation' | 'receptionZone'>;
  onChange: (changes: Partial<StatViewState>) => void;
}

// Boisko ze strefami przyjęcia. Pasek w strefie pokazuje podział na wyniki.
function ReceptionMap({ line, team, state, onChange }: ReceptionMapProps) {
  const { mode, receptionMetric: metric, receptionRotation, receptionZone } = state;
  const zones = COURT_ORDER.map((zone) => ({
    zone,
    count: countReceptions(line, receptionFilter(state, zone)),
    // Strefy, w której nikt nie przyjmował, nie ma po co otwierać.
    isUsed: allReceptions(countReceptions(team, receptionFilter(state, zone))) > 0,
  }));
  const unknown = allReceptions(countReceptions(line, receptionFilter(state, null)));
  const isRatio = metric === 'positive' || metric === 'perfect';
  const highest = isRatio
    ? 1
    : Math.max(1, ...zones.map(({ count }) => receptionAmount(count, metric)));

  return (
    <section className="team-panel" aria-label="Strefy przyjęcia">
      <h2>Strefy przyjęcia</h2>
      <p className="team-hint">
        Gdzie zawodnik przyjmował, a nie gdzie stał w ustawieniu. Kliknij strefę, żeby zobaczyć,
        kto w niej przyjmował.
      </p>
      <div className="adv-map-filters">
        <select
          aria-label="Co pokazują kolory"
          value={metric}
          onChange={(e) => onChange({ receptionMetric: e.target.value as ReceptionMetric })}
        >
          {receptionMetrics.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Rotacja"
          value={receptionRotation ?? ''}
          onChange={(e) =>
            onChange({
              receptionRotation: e.target.value ? (Number(e.target.value) as Rotation) : null,
              chosen: null,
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
      <ul className="adv-map reception-map">
        {zones.map(({ zone, count, isUsed }) => {
          const attempts = allReceptions(count);
          const amount = receptionAmount(count, metric);
          const isChosen = zone === receptionZone;
          return (
            <li
              key={zone}
              className={metric === 'errors' ? 'bad' : ''}
              style={{ '--strength': amount / highest } as React.CSSProperties}
            >
              <button
                aria-pressed={isChosen}
                disabled={!isUsed && !isChosen}
                onClick={() => onChange({ receptionZone: isChosen ? null : zone, chosen: null })}
              >
                <span>{receptionZoneNames[zone]}</span>
                <strong>
                  {attempts === 0
                    ? '–'
                    : isRatio
                      ? showRatio(receptionRatio(count, metric)).text
                      : showNumber(amount, mode, line)}
                </strong>
                {attempts > 0 && (
                  <span className="reception-bar" aria-hidden="true">
                    {receptionResults.map(({ id }) =>
                      count[id] > 0 ? (
                        <span key={id} className={id} style={{ flexGrow: count[id] }} />
                      ) : null
                    )}
                  </span>
                )}
                <small>
                  {attempts === 0 ? 'brak przyjęć' : `przyjęcia: ${showNumber(attempts, mode, line)}`}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="reception-key" aria-hidden="true">
        {receptionResults.map(({ id, label }) => (
          <span key={id}>
            <span className={id} />
            {label}
          </span>
        ))}
      </p>
      {unknown > 0 && (
        <p className="team-hint">
          Przyjęcia w nieznanej strefie: {unknown}. Przyjął ktoś spoza trójki przyjmujących albo
          brakuje ustawienia lub ról w secie.
        </p>
      )}
    </section>
  );
}

export default ReceptionMap;
