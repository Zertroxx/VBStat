import type { ReactNode } from 'react';
import type { AdvancedLine, AdvancedStats, AttackPhase } from '../domain/advancedStats';
import { allAttacks, attackKill } from '../domain/statFormulas';
import type { StatMode } from '../domain/statFormulas';
import { rotationTitle } from '../utils/eventDisplay';
import { attackPhases, showAttackEfficiency, showNumber, showRatio } from '../utils/statSections';
import type { Metric, Section, Shown } from '../utils/statSections';
import type { StatView } from '../utils/statView';

// Mniejsze elementy statystyk zaawansowanych: przyciski wyboru, kafelki, komórki i tabele.

export function Choices<T extends string>({
  label,
  options,
  value,
  onChoose,
}: {
  label: string;
  options: { id: T; label: string; detail?: string }[];
  value: T;
  onChoose: (id: T) => void;
}) {
  return (
    <div className="adv-choices" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          className={`choice-button ${option.id === value ? 'selected' : ''}`}
          aria-pressed={option.id === value}
          onClick={() => onChoose(option.id)}
        >
          {option.label}
          {option.detail && <small>{option.detail}</small>}
        </button>
      ))}
    </div>
  );
}

// Zaznaczanie liczby do obejrzenia na filmie. null: tej liczby nie da się wybrać.
export interface Pick {
  name: string;
  isChosen: boolean;
  onPick: () => void;
}

// Samo zaznaczenie niczego nie otwiera, więc przypadkowe kliknięcie nic nie psuje.
export function PickButton({ pick, children }: { pick: Pick; children: ReactNode }) {
  return (
    <button
      className={`stat-pick ${pick.isChosen ? 'chosen' : ''}`}
      aria-pressed={pick.isChosen}
      aria-label={pick.name}
      onClick={pick.onPick}
    >
      {children}
    </button>
  );
}

export function ValueCell({
  text,
  detail,
  tone,
  pick = null,
  isBest = false,
}: Shown & { pick?: Pick | null; isBest?: boolean }) {
  const content = (
    <>
      {text}
      {detail && <small>{detail}</small>}
    </>
  );
  return <td className={isBest ? 'best' : tone}>{pick ? <PickButton pick={pick}>{content}</PickButton> : content}</td>;
}

export function Tiles({ items }: { items: (Shown & { label: string; pick?: Pick | null })[] }) {
  return (
    <dl className="adv-tiles">
      {items.map(({ label, text, detail, tone, pick }) => {
        const content = (
          <>
            <strong className={tone}>{text}</strong>
            <small>{detail}</small>
          </>
        );
        return (
          <div key={label} className={pick ? (pick.isChosen ? 'pickable chosen' : 'pickable') : ''}>
            <dt>{label}</dt>
            <dd>{pick ? <PickButton pick={pick}>{content}</PickButton> : content}</dd>
          </div>
        );
      })}
    </dl>
  );
}

// „Jak to liczymy”: wzory pokazywanej sekcji.
export function Legend({
  section,
  view,
  scope,
  isOpen,
  onToggle,
}: {
  section: Section;
  view: StatView;
  scope: string; // czego dotyczą liczby
  isOpen: boolean;
  onToggle: () => void;
}) {
  const rules = [...(view === 'team' ? (section.teamRules ?? []) : []), ...section.rules];
  return (
    <aside className="team-panel adv-legend" aria-label="Jak to liczymy">
      <div>
        <h2>Jak to liczymy: {section.label}</h2>
        <button className="link-button" aria-expanded={isOpen} onClick={onToggle}>
          {isOpen ? 'Ukryj' : 'Pokaż'}
        </button>
      </div>
      {isOpen && (
        <>
          <dl>
            {rules.map(({ name, text }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <p>
            Procenty liczymy zawsze ze wszystkich prób. {scope}
          </p>
        </>
      )}
    </aside>
  );
}

export function AttackPhases({
  line,
  mode,
  chosen,
  onChoose,
}: {
  line: AdvancedLine;
  mode: StatMode;
  chosen: AttackPhase | null;
  onChoose: (phase: AttackPhase | null) => void;
}) {
  const rows = [
    { id: null, label: 'Wszystkie ataki', count: allAttacks(line) },
    ...attackPhases
      .map(({ id, label }) => ({ id, label, count: line.attacks[id] }))
      .filter(({ id, count }) => id !== 'unknown' || count.attempts > 0),
  ];
  return (
    <section className="team-panel" aria-label="Atak po przyjęciu">
      <h2>Atak po przyjęciu</h2>
      <p className="team-hint">Kliknij wiersz, żeby zobaczyć te ataki na boisku.</p>
      <div className="stats-scroll">
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">Kiedy</th>
              <th scope="col">Próby</th>
              <th scope="col">Punkty</th>
              <th scope="col">Skut.</th>
              <th scope="col">Efekt.</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, label, count }) => (
              <tr key={id} className={id === chosen ? 'selected' : ''}>
                <th scope="row">
                  <button aria-pressed={id === chosen} onClick={() => onChoose(id)}>
                    {label}
                  </button>
                </th>
                <td>{showNumber(count.attempts, mode, line)}</td>
                <td className={count.points > 0 ? 'won' : undefined}>
                  {showNumber(count.points, mode, line)}
                </td>
                <ValueCell {...showRatio(attackKill(count))} />
                <ValueCell {...showAttackEfficiency(count)} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function RotationRatios({ stats }: { stats: AdvancedStats }) {
  const { us, opponent } = stats.corrections;
  const omitted = [
    ['akcje bez punktu', stats.ralliesWithoutPoint],
    ['akcje bez znanej zagrywki', stats.ralliesWithoutServer],
    ['kolejne punkty w tej samej akcji', stats.extraPoints],
    ['ręczne korekty wyniku', Math.abs(us) + Math.abs(opponent)],
  ].filter(([, count]) => count !== 0);
  return (
    <section className="team-panel" aria-label="Rotacje">
      <h2>Side-out i własna zagrywka w rotacjach</h2>
      <p className="team-hint">
        P1 oznacza rozgrywającego w strefie 1.
        {omitted.length > 0 &&
          ` Poza tymi procentami: ${omitted.map(([label, count]) => `${label}: ${count}`).join(', ')}.`}
      </p>
      <div className="stats-scroll">
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">Rotacja</th>
              <th scope="col">Side-out</th>
              <th scope="col">Własna zagrywka</th>
            </tr>
          </thead>
          <tbody>
            {stats.rotations.map(({ rotation, sideOut, ownServe }) => (
              <tr key={rotation}>
                <th scope="row">{rotationTitle(rotation)}</th>
                <ValueCell {...showRatio(sideOut)} />
                <ValueCell {...showRatio(ownServe)} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function MetricHeads({ metrics }: { metrics: Metric[] }) {
  return metrics.map(({ id, label }) => (
    <th scope="col" key={id}>
      {label}
    </th>
  ));
}
