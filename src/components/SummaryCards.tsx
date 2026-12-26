import type { ReactNode } from 'react';
import { actionPoints } from '../domain/statFormulas';
import type { StatMode } from '../domain/statFormulas';
import type { AdvancedLine } from '../domain/advancedStats';
import { countAction } from '../domain/matchStats';
import { metricOrder, showMetric, showNumber, summaryCards } from '../utils/statSections';
import type { Metric, Shown, SummaryCard } from '../utils/statSections';
import type { SectionId } from '../utils/statSections';

interface SummaryCardsProps {
  line: AdvancedLine;
  team: AdvancedLine;
  people: { title: string; line: AdvancedLine }[];
  isTeam: boolean;
  mode: StatMode;
  // Liczba albo liczba w przycisku, jeśli można ją zaznaczyć do filmu.
  renderValue: (metric: Metric, content: ReactNode) => ReactNode;
  onOpen: (sectionId: SectionId) => void;
}

// Osoby z największą liczbą, np. „#4 Bartek (3)”. null: nikt nie ma ani jednej.
function leaders(metric: Metric, people: SummaryCardsProps['people'], mode: StatMode): string | null {
  const ranked = people.map(({ title, line }) => ({
    title,
    line,
    value: metricOrder(metric, line, mode) ?? 0,
  }));
  const highest = Math.max(0, ...ranked.map(({ value }) => value));
  if (highest === 0) {
    return null;
  }
  const best = ranked.filter(({ value }) => value === highest);
  const { text } = showMetric(metric, best[0].line, mode);
  if (best.length > 3) {
    return `kilka osób (po ${text})`;
  }
  const names = best.map(({ title }) => title);
  return names.length === 1
    ? `${names[0]} (${text})`
    : `${names.slice(0, -1).join(', ')} i ${names.at(-1)} (po ${text})`;
}

// Najważniejsze liczby z każdego elementu, z przejściem do pełnej zakładki.
function SummaryCards({ line, team, people, isTeam, mode, renderValue, onOpen }: SummaryCardsProps) {
  function card({ id, label, none, main, note, rest, leader }: SummaryCard) {
    const isEmpty = countAction(line, id) === 0;
    const { us, opponent } = actionPoints(line, id);
    const shown = (metric: Metric): Shown =>
      isEmpty ? { text: '–', detail: '' } : showMetric(metric, line, mode);
    const value = shown(main);
    const best = isTeam ? leaders(leader.metric, people, mode) : null;
    return (
      <section key={id} className="team-panel" aria-label={`Podsumowanie: ${label}`}>
        <header>
          <h3>
            <button aria-label={`Otwórz zakładkę ${label}`} onClick={() => onOpen(id)}>
              {label} ›
            </button>
          </h3>
          {us > 0 && (
            <strong className="won" title="Punkty zdobyte">
              +{showNumber(us, mode, line)}
            </strong>
          )}
          {opponent > 0 && (
            <strong className="lost" title="Punkty stracone">
              −{showNumber(opponent, mode, line)}
            </strong>
          )}
        </header>
        <div>
          <dl className="adv-card-main">
            <dt>{main.label}</dt>
            <dd>
              {renderValue(main, value.text)}
              <small>
                {isEmpty
                  ? none
                  : note
                    ? `${note.label.toLowerCase()}: ${shown(note).text}`
                    : value.detail}
              </small>
            </dd>
          </dl>
          <dl>
            {rest.map((metric) => (
              <div key={metric.id}>
                <dt>{metric.label}</dt>
                <dd>{renderValue(metric, shown(metric).text)}</dd>
              </div>
            ))}
          </dl>
        </div>
        {isTeam ? (
          best && (
            <p>
              <span>{leader.label}:</span> {best}
            </p>
          )
        ) : (
          <p>
            <span>Cała drużyna:</span> {showMetric(main, team, mode).text}
          </p>
        )}
      </section>
    );
  }
  return <div className="adv-cards">{summaryCards.map(card)}</div>;
}

export default SummaryCards;
