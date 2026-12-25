import { useEffect, useState } from 'react';
import MatchStatsView from '../components/MatchStatsView';
import type { Id } from '../utils/ids';
import { formatDate } from '../utils/eventDisplay';
import { describeListedSets } from '../utils/matchListText';
import { sharedReader } from './sharedReader';
import type { Answer, ReadProblem, SharedListItem, SharedMatch, SharedReader, SharedTeam } from './sharedReader';
import { useIsWide, useViewerPage } from './useViewerPage';

const PROBLEMS: Record<ReadProblem, { title: string; text: string; button: string | null }> = {
  invalid: {
    title: 'Link jest nieaktualny',
    text: 'Poproś o nowy osobę, która prowadzi statystyki drużyny.',
    button: null,
  },
  offline: {
    title: 'Brak internetu',
    text: 'Sprawdź połączenie i spróbuj ponownie.',
    button: 'Spróbuj ponownie',
  },
  unavailable: {
    title: 'Chwilowo niedostępne',
    text: 'Nie udało się pobrać danych. Spróbuj ponownie za jakiś czas.',
    button: 'Spróbuj ponownie',
  },
  outdated: {
    title: 'Jest nowsza wersja strony',
    text: 'Odśwież stronę, żeby zobaczyć ten mecz.',
    button: null,
  },
};

const FAILED = { kind: 'unavailable' } as const;
const dateText = (date: string | null) => (date ? formatDate(date) : 'bez daty');
const isInProgress = ({ sets }: SharedListItem) => sets.some(({ status }) => status !== 'finished');

function Notice({ title, text, button, onRetry }: (typeof PROBLEMS)[ReadProblem] & { onRetry?: () => void }) {
  return (
    <section className="team-panel viewer-notice" role="status">
      <h2>{title}</h2>
      <p>{text}</p>
      {button && (
        <button className="secondary-button" onClick={onRetry}>
          {button}
        </button>
      )}
    </section>
  );
}

// Strona z linku: mecze drużyny i ich statystyki, bez logowania.
function Viewer({ reader = sharedReader }: { reader?: SharedReader }) {
  const { code, matchId, show } = useViewerPage();
  const isWide = useIsWide();
  const [round, setRound] = useState(0);
  const [team, setTeam] = useState<{ key: string; answer: Answer<SharedTeam> } | null>(null);
  const key = `${code}:${round}`;
  const answer = team?.key === key ? team.answer : null; // null: jeszcze się pobiera

  useEffect(() => {
    let isLatest = true;
    const request: Promise<Answer<SharedTeam>> =
      code === '' ? Promise.resolve({ kind: 'invalid' }) : reader.readTeam(code).catch(() => FAILED);
    void request.then((next) => {
      if (isLatest) {
        setTeam({ key, answer: next });
      }
    });
    return () => {
      isLatest = false;
    };
  }, [reader, code, key]);

  const name = answer?.kind === 'ok' ? answer.value.name : null;
  useEffect(() => {
    document.title = name ? `${name} – VBStat` : 'VBStat';
  }, [name]);

  const reload = () => setRound(round + 1);

  if (answer?.kind !== 'ok') {
    return (
      <div className="viewer">
        <h1 className="viewer-app">VBStat</h1>
        {answer ? (
          <Notice {...PROBLEMS[answer.kind]} onRetry={reload} />
        ) : (
          <p role="status">Pobieranie meczów…</p>
        )}
      </div>
    );
  }

  const { matches } = answer.value;
  const chosen = matches.find(({ id }) => id === matchId);
  // Na szerokim ekranie od razu widać najnowszy mecz.
  const shown = chosen ?? (isWide ? (matches.find(({ date }) => date) ?? matches[0]) : undefined);

  const list = (
    <nav className="viewer-list" aria-label="Mecze">
      {matches.map((item) => (
        <MatchCard
          key={item.id}
          item={item}
          isSelected={isWide && item === shown}
          onOpen={() => show(item.id, isWide)}
        />
      ))}
    </nav>
  );

  return (
    <div className={`viewer ${isWide ? 'wide' : ''}`}>
      {(isWide || !shown) && (
        <header>
          <span className="viewer-app">VBStat</span>
          <h1>{name}</h1>
          <p>Udostępnione mecze: {matches.length}</p>
        </header>
      )}
      {matches.length === 0 && (
        <Notice
          title="Nie ma jeszcze meczów"
          text="Pojawią się tutaj, gdy drużyna udostępni pierwszy z nich."
          button={null}
        />
      )}
      {(isWide || !shown) && matches.length > 0 && list}
      {shown && (
        <MatchPage
          key={`${shown.id}:${shown.version}`}
          reader={reader}
          code={code}
          item={shown}
          teamName={answer.value.name}
          onBack={isWide ? null : () => show(null, false)}
          onReload={reload}
        />
      )}
    </div>
  );
}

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
        <strong>{item.opponent ?? 'Bez przeciwnika'}</strong>
        {result && <span className="viewer-scores">{scores}</span>}
      </span>
      {result && <b>{result}</b>}
    </button>
  );
}

function MatchPage({
  reader,
  code,
  item,
  teamName,
  onBack,
  onReload,
}: {
  reader: SharedReader;
  code: string;
  item: SharedListItem;
  teamName: string;
  onBack: (() => void) | null;
  onReload: () => void;
}) {
  const [answer, setAnswer] = useState<Answer<SharedMatch> | null>(null);
  const [round, setRound] = useState(0);
  const { id, version }: { id: Id; version: string } = item;

  useEffect(() => {
    let isLatest = true;
    void reader
      .readMatch(code, { id, version })
      .catch(() => FAILED)
      .then((next) => {
        if (isLatest) {
          setAnswer(next);
        }
      });
    return () => {
      isLatest = false;
    };
  }, [reader, code, id, version, round]);

  const { result } = describeListedSets(item.sets);
  return (
    <article className="viewer-match stats-screen">
      <header>
        {onBack && (
          <button className="viewer-back" onClick={onBack}>
            ‹ Mecze
          </button>
        )}
        <div className="viewer-title">
          <h2>{item.opponent ? `${teamName} – ${item.opponent}` : teamName}</h2>
          {result && <b>{result}</b>}
        </div>
        <p className="viewer-date">
          {dateText(item.date)}
          {isInProgress(item) && <em> · w toku</em>}
        </p>
      </header>
      {answer === null ? (
        <p role="status">Pobieranie statystyk…</p>
      ) : answer.kind === 'ok' ? (
        <MatchStatsView
          match={answer.value.match}
          viewer={{ hiddenPlayers: answer.value.hiddenPlayers }}
        />
      ) : answer.kind === 'invalid' ? (
        // Link działał przed chwilą, więc zniknął albo on, albo sam mecz.
        <Notice
          title="Tego meczu już tu nie ma"
          text="Drużyna mogła cofnąć jego udostępnienie."
          button="Pokaż aktualną listę"
          onRetry={onReload}
        />
      ) : (
        <Notice
          {...PROBLEMS[answer.kind]}
          onRetry={() => {
            setAnswer(null);
            setRound(round + 1);
          }}
        />
      )}
    </article>
  );
}

export default Viewer;
