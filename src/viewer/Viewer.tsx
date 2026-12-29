import { useEffect, useState } from 'react';
import { useNewVersion } from '../app/useNewVersion';
import FilmView from '../components/FilmView';
import MatchProgress from '../components/MatchProgress';
import MatchStatsView from '../components/MatchStatsView';
import StatFilm from '../components/StatFilm';
import { useStatPick } from '../app/useStatPick';
import { hasFilm } from '../utils/film';
import { reloadPage } from '../utils/reloadPage';
import type { Id } from '../utils/ids';
import { dateText } from '../utils/eventDisplay';
import { describeListedSets } from '../utils/matchListText';
import { FIRST_VIEW } from '../utils/statView';
import { competitionMatches, isInProgress, latestCompetition, sharedCompetitions } from './competitions';
import MatchCard from './MatchCard';
import { PROBLEMS } from './problems';
import { sharedReader } from './sharedReader';
import type { Answer, ReadProblem, SharedListItem, SharedMatch, SharedReader, SharedTeam } from './sharedReader';
import TeamStats from './TeamStats';
import ViewerCompetitions from './ViewerCompetitions';
import { useIsWide, useViewerPage } from './useViewerPage';

const FAILED = { kind: 'unavailable' } as const;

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
  const { code, matchId, isFilm, isAdvanced, isCompetitions, competitionId, show } = useViewerPage();
  const isWide = useIsWide();
  const [round, setRound] = useState(0);
  const [team, setTeam] = useState<{ key: string; answer: Answer<SharedTeam> } | null>(null);
  // Tutaj, żeby przejście do meczów i z powrotem nic nie zmieniło.
  const [viewState, setViewState] = useState(FIRST_VIEW);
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

  // Poza układem strony, żeby go nie zmieniać.
  const updateBar = useNewVersion() && (
    <div className="viewer-update" role="status">
      Jest nowa wersja strony.
      <button className="secondary-button" onClick={reloadPage}>
        Odśwież
      </button>
    </div>
  );

  if (answer?.kind !== 'ok') {
    return (
      <>
        {updateBar}
        <div className="viewer">
          <h1 className="viewer-app">VBStat</h1>
          {answer ? (
            <Notice {...PROBLEMS[answer.kind]} onRetry={reload} />
          ) : (
            <p role="status">Pobieranie meczów…</p>
          )}
        </div>
      </>
    );
  }

  const { matches, showsRecordings } = answer.value;
  const chosen = matches.find(({ id }) => id === matchId);
  // Na szerokim ekranie od razu widać najnowszy mecz.
  const shown = chosen ?? (isWide ? (matches.find(({ date }) => date) ?? matches[0]) : undefined);
  const isAdvancedShown = isAdvanced && matches.length > 0;
  // Zakładka jest tylko wtedy, gdy któryś udostępniony mecz ma rozgrywki.
  const competitions = sharedCompetitions(matches);
  const competition =
    competitions.find(({ id }) => id === competitionId)?.id ?? latestCompetition(matches);
  const isCompetitionsShown = !isAdvancedShown && isCompetitions === true && competition !== null;
  const isTabShown = isAdvancedShown || isCompetitionsShown;
  const isFilmShown = !isTabShown && isFilm && showsRecordings && shown !== undefined;
  // Statystyki otwarte z rozgrywek obejmują tylko ich mecze.
  const statsIds = chosen
    ? [chosen.id]
    : competitions.some(({ id }) => id === competitionId)
      ? competitionMatches(matches, competitionId!).map(({ id }) => id)
      : null;
  const tabs = [
    { label: 'Mecze', isCurrent: !isTabShown, page: {} },
    ...(competition === null
      ? []
      : [{ label: 'Rozgrywki', isCurrent: isCompetitionsShown, page: { isCompetitions: true } }]),
    {
      // Na telefonie trzy zakładki mieszczą się tylko z krótszą nazwą.
      label: !isWide && competition !== null ? 'Zaawansowane' : 'Statystyki zaawansowane',
      isCurrent: isAdvancedShown,
      page: { isAdvanced: true },
    },
  ];
  // Film na laptopie potrzebuje całej szerokości, więc lista wtedy znika.
  const isListVisible =
    matches.length > 0 && !isTabShown && (isWide ? !isFilmShown : !shown);

  const list = (
    <nav className="viewer-list" aria-label="Mecze">
      {matches.map((item) => (
        <MatchCard
          key={item.id}
          item={item}
          isSelected={isWide && item === shown}
          onOpen={() => show({ matchId: item.id, isFilm: false, isAdvanced: false }, isWide)}
        />
      ))}
    </nav>
  );

  return (
    <>
      {updateBar}
      <div className={`viewer ${isWide ? 'wide' : 'narrow'} ${isFilmShown ? 'film' : ''} ${isTabShown ? 'advanced' : ''}`}>
        {(isListVisible || isTabShown || !shown) && (
          <header>
            <span className="viewer-app">VBStat</span>
            <h1>{name}</h1>
            <p>Udostępnione mecze: {matches.length}</p>
            {matches.length > 0 && (
              <nav className="viewer-tabs" aria-label="Drużyna">
                {tabs.map(({ label, isCurrent, page }) => (
                  <button
                    key={label}
                    className={`choice-button ${isCurrent ? 'selected' : ''}`}
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={() =>
                      !isCurrent &&
                      show({ matchId: null, isFilm: false, isAdvanced: false, ...page }, false)
                    }
                  >
                    {label}
                  </button>
                ))}
              </nav>
            )}
          </header>
        )}
        {matches.length === 0 && (
          <Notice
            title="Nie ma jeszcze meczów"
            text="Pojawią się tutaj, gdy drużyna udostępni pierwszy z nich."
            button={null}
          />
        )}
        {isListVisible && list}
        {isCompetitionsShown && (
          <main>
            <ViewerCompetitions
              key={competition}
              reader={reader}
              code={code}
              items={matches}
              competitionId={competition}
              isWide={isWide}
              onChoose={(id) =>
                show({ matchId: null, isFilm: false, isAdvanced: false, isCompetitions: true, competitionId: id }, true)
              }
              onOpen={(id) => {
                // „Wstecz” w przeglądarce wraca do tych rozgrywek.
                show({ matchId: null, isFilm: false, isAdvanced: false, isCompetitions: true, competitionId: competition }, true);
                show({ matchId: id, isFilm: false, isAdvanced: false }, false);
              }}
              onStats={() =>
                show({ matchId: null, isFilm: false, isAdvanced: true, competitionId: competition }, false)
              }
              onReload={reload}
            />
          </main>
        )}
        {isAdvancedShown && (
          <main className="stats-screen">
            <TeamStats
              key={statsIds?.join(' ') ?? 'all'}
              reader={reader}
              code={code}
              items={matches}
              startMatchIds={statsIds}
              state={viewState}
              onChange={setViewState}
              showsRecordings={showsRecordings}
              onReload={reload}
            />
          </main>
        )}
        {shown && !isTabShown && (
          <MatchPage
            key={`${shown.id}:${shown.version}`}
            reader={reader}
            code={code}
            item={shown}
            teamName={answer.value.name}
            showsRecordings={showsRecordings}
            isFilm={isFilmShown}
            onBack={
              !isWide
                ? () => show({ matchId: null, isFilm: false, isAdvanced: false }, false)
                : isFilmShown
                  ? () => show({ matchId: shown.id, isFilm: false, isAdvanced: false }, true)
                  : null
            }
            onView={(next) =>
              show({ matchId: shown.id, isFilm: next, isAdvanced: false }, !isWide || !next)
            }
            onAdvanced={() => {
              setViewState({ ...viewState, setId: null }); // cały mecz, a nie ostatnio oglądany set
              // Najpierw ten mecz, żeby „Wstecz” wróciło do niego, a nie do najnowszego.
              show({ matchId: shown.id, isFilm: false, isAdvanced: false }, true);
              show({ matchId: shown.id, isFilm: false, isAdvanced: true }, false);
            }}
            onReload={reload}
          />
        )}
      </div>
    </>
  );
}

function MatchPage({
  reader,
  code,
  item,
  teamName,
  showsRecordings,
  isFilm,
  onBack,
  onView,
  onAdvanced,
  onReload,
}: {
  reader: SharedReader;
  code: string;
  item: SharedListItem;
  teamName: string;
  showsRecordings: boolean;
  isFilm: boolean;
  onBack: (() => void) | null;
  onView: (isFilm: boolean) => void;
  onAdvanced: () => void;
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
  const canWatch = showsRecordings && answer?.kind === 'ok' && hasFilm(answer.value.match);
  const pick = useStatPick(canWatch);
  const isPickedFilm = pick.film.isOpen;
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
        {canWatch && !isPickedFilm && (
          <div className="viewer-views" role="group" aria-label="Widok">
            {[false, true].map((film) => (
              <button
                key={String(film)}
                className={`choice-button ${film === isFilm ? 'selected' : ''}`}
                aria-pressed={film === isFilm}
                onClick={() => {
                  if (film !== isFilm) {
                    pick.choose(null);
                    onView(film);
                  }
                }}
              >
                {film ? 'Film i akcje' : 'Statystyki podstawowe'}
              </button>
            ))}
          </div>
        )}
        {!isFilm && !isPickedFilm && (
          <button className="viewer-advanced" onClick={onAdvanced}>
            Statystyki zaawansowane tego meczu
            <span aria-hidden="true">›</span>
          </button>
        )}
      </header>
      {answer === null ? (
        <p role="status">Pobieranie statystyk…</p>
      ) : answer.kind === 'ok' && isFilm && canWatch ? (
        <FilmView matches={[answer.value.match]} hiddenPlayers={answer.value.hiddenPlayers} />
      ) : answer.kind === 'ok' ? (
        <>
          {/* Z filmem wykres jest na ekranie filmu. */}
          {!canWatch && <MatchProgress match={answer.value.match} />}
          {isPickedFilm && (
            <StatFilm
              matches={[answer.value.match]}
              hiddenPlayers={answer.value.hiddenPlayers}
              start={pick.chosen!.filter}
              onClose={pick.film.close}
            />
          )}
          {/* Schowane pamiętają set, zakładkę i sortowanie. */}
          <MatchStatsView
            match={answer.value.match}
            viewer={{ hiddenPlayers: answer.value.hiddenPlayers }}
            isVisible={!isPickedFilm}
            pick={pick}
          />
        </>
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
