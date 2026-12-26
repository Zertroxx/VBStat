import { useState } from 'react';
import { setProgress } from '../domain/setProgress';
import type { MatchSet } from '../types';
import type { Id } from '../utils/ids';
import '../styles/setChart.css';

// Wybór „zwinięty” pamięta przeglądarka, osobno na każdym urządzeniu.
export const CHART_KEY = 'vbstat:set-chart';

function isStoredClosed(): boolean {
  try {
    return localStorage.getItem(CHART_KEY) === 'closed';
  } catch {
    return false;
  }
}

export interface ChartDot {
  rallyId: Id;
  isChosen: boolean;
}

interface SetChartProps {
  set: MatchSet;
  title: string;
  dots?: ChartDot[];
  onDot?: (rallyId: Id) => void;
}

// Wykres przewagi punktowej po każdej zmianie wyniku. Nad zerem prowadzimy.
function SetChart({ set, title, dots = [], onDot }: SetChartProps) {
  const [isOpen, setIsOpen] = useState(() => !isStoredClosed());
  const { steps, runs, stepOfRally } = setProgress(set);

  const scores = [{ us: 0, opponent: 0 }, ...steps.map(({ score }) => score)];
  const leads = scores.map(({ us, opponent }) => us - opponent);
  const last = scores.at(-1)!;
  const final = `${last.us}:${last.opponent}`;

  const top = Math.max(...leads, 1) + 2.4;
  const bottom = Math.min(...leads, -1) - 1;
  const x = (step: number) => (step / Math.max(steps.length, 1)) * 100;
  const y = (lead: number) => ((top - lead) / (top - bottom)) * 100;
  const line = (value: (lead: number) => number) =>
    leads.map((lead, step) => `${x(step).toFixed(2)},${y(value(lead)).toFixed(2)}`).join(' ');
  const area = (value: (lead: number) => number) => `0,${y(0)} ${line(value)} 100,${y(0)}`;

  // Podpisy osi: zero zawsze, skrajne tylko, gdy nie nachodzą na zero.
  const ticks = [...new Set([Math.max(...leads), 0, Math.min(...leads)])].filter(
    (value) => value === 0 || Math.abs(y(value) - y(0)) > 14
  );

  const marks = dots.flatMap((dot) => {
    const step = stepOfRally.get(dot.rallyId);
    return step === undefined ? [] : [{ ...dot, step }];
  });
  marks.sort((a, b) => a.step - b.step);

  function toggle() {
    try {
      localStorage.setItem(CHART_KEY, isOpen ? 'closed' : 'open');
    } catch {
      // Bez pamięci przeglądarki wybór obowiązuje do odświeżenia.
    }
    setIsOpen(!isOpen);
  }

  return (
    <section className={`set-chart ${isOpen ? 'open' : ''}`} aria-label="Przebieg seta">
      <button className="set-chart-toggle" aria-expanded={isOpen} onClick={toggle}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M2 4.5 L7 9.5 L12 4.5" />
        </svg>
        <strong>{title}</strong>
        <b>{final}</b>
        <span>{isOpen ? 'Zwiń' : 'Przebieg seta'}</span>
      </button>
      {isOpen && steps.length === 0 && <p>W tym secie nie ma jeszcze punktów.</p>}
      {isOpen && steps.length > 0 && (
        <>
          <div className="set-chart-body">
            <div className="set-chart-axis" aria-hidden="true">
              {ticks.map((value) => (
                <span key={value} style={{ top: `${y(value)}%` }}>
                  {value > 0 ? `+${value}` : String(value).replace('-', '−')}
                </span>
              ))}
            </div>
            <div className="set-chart-plot">
              {runs.map(({ from, to, team }) => (
                <div
                  key={from}
                  className={`set-chart-run ${team}`}
                  style={{ left: `${x(from)}%`, width: `${x(to - from)}%` }}
                >
                  {team === 'us' ? `${to - from}:0` : `0:${to - from}`}
                </div>
              ))}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                role="img"
                aria-label={`Przewaga punktowa, wynik końcowy ${final}`}
              >
                <polygon className="set-chart-ahead" points={area((lead) => Math.max(lead, 0))} />
                <polygon className="set-chart-behind" points={area((lead) => Math.min(lead, 0))} />
                <line x1="0" x2="100" y1={y(0)} y2={y(0)} />
                <polyline points={line((lead) => lead)} />
              </svg>
              {steps.map((step, index) =>
                step.isCorrection ? (
                  <span
                    key={index}
                    className="set-chart-fix"
                    title="Ręczna korekta wyniku"
                    style={{ left: `${x(index + 1)}%`, top: `${y(leads[index + 1])}%` }}
                  />
                ) : null
              )}
              {/* Każda kropka ma pole do połowy drogi do sąsiedniej, więc łatwo w nią trafić. */}
              {marks.map((mark, index) => {
                const at = x(mark.step);
                const before = index > 0 ? (x(marks[index - 1].step) + at) / 2 : 0;
                const after = index < marks.length - 1 ? (x(marks[index + 1].step) + at) / 2 : 100;
                const left = Math.max(before, at - 7);
                const width = Math.max(Math.min(after, at + 7) - left, 0.5);
                const score = scores[mark.step];
                return (
                  <button
                    key={mark.rallyId}
                    className={`set-chart-dot ${mark.isChosen ? 'chosen' : ''}`}
                    aria-label={`Pokaż na liście akcję przy wyniku ${score.us}:${score.opponent}`}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    onClick={() => onDot?.(mark.rallyId)}
                  >
                    <span
                      style={{ left: `${((at - left) / width) * 100}%`, top: `${y(leads[mark.step])}%` }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
          <div className="set-chart-key">
            <span className="ahead">prowadzimy</span>
            <span className="behind">przegrywamy</span>
            {runs.length > 0 && <span>4:0, 0:5 – seria punktów</span>}
            {marks.length > 0 && <span className="chosen">wybrana akcja</span>}
            {steps.some((step) => step.isCorrection) && <span className="fix">korekta wyniku</span>}
          </div>
        </>
      )}
    </section>
  );
}

export default SetChart;
