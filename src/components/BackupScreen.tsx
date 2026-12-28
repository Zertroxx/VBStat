import { useRef, useState } from 'react';
import type { Backup, BackupRefusal, RemoteBackup, RestorePlan } from '../database/remoteBackup';
import { downloadBackup, readBackupFile, readLastBackup } from '../storage/backupFile';
import type { BackupProblem } from '../storage/backupFile';
import { teamsToMove } from '../storage/browserTeams';
import { matchTitle } from '../storage/matchFile';
import type { Match, TeamData } from '../types';
import {
  addedLines,
  countAdded,
  countPart,
  describeAdded,
  describeLastBackup,
  differentLines,
  PART_NAMES,
  PARTS,
} from '../utils/backupText';
import type { BackupLine } from '../utils/backupText';
import { describeMoment } from '../utils/matchText';
import { countPlayers, countTeams } from '../utils/teamText';

interface BackupScreenProps {
  remote: RemoteBackup;
  teamData: TeamData | null; // z bazy; null: jeszcze nie wiadomo
  browserTeams: TeamData; // używane bez logowania
  matchCount: number | null;
  findUnsent: () => Match[];
  onSend: () => Promise<boolean>; // false: coś zostało niewysłane
  onRestored: () => void;
  onMatches: () => void;
  onTeams: () => void;
  onMenu: () => void;
}

interface Problem {
  title: string;
  text: string;
}

interface Preview {
  fileName: string | null; // null: drużyny z tej przeglądarki, a nie plik
  backup: Backup;
  plan: RestorePlan;
  different: BackupLine[];
}

type View =
  | { kind: 'start' }
  | { kind: 'unsent'; matches: Match[] }
  | { kind: 'preview'; preview: Preview }
  | { kind: 'done'; preview: Preview; plan: RestorePlan };

const FILE_PROBLEMS: Record<BackupProblem, (name: string) => Problem> = {
  unreadable: (name) => ({
    title: 'To nie jest plik kopii zapasowej',
    text: `Plik „${name}” ma inną zawartość albo jest uszkodzony. W bazie nic się nie zmieniło.`,
  }),
  singleMatch: () => ({
    title: 'To plik jednego meczu, a nie całej bazy',
    text: 'Wczytasz go na ekranie „Dane meczu”.',
  }),
  newer: () => ({
    title: 'Ta kopia pochodzi z nowszej wersji VBStat',
    text: 'Odśwież stronę, żeby zaktualizować aplikację, i wybierz plik jeszcze raz.',
  }),
};

const REFUSALS: Record<BackupRefusal['kind'], Problem> = {
  offline: {
    title: 'Nie ma połączenia z bazą',
    text: 'Kopia wymaga internetu. Rejestrowanie meczu działa dalej.',
  },
  uncertain: {
    title: 'Nie wiadomo, czy dane się zapisały',
    text: 'Powtórz to samo. Podgląd pokaże, czy czegoś brakuje, a nic się nie zdubluje.',
  },
  refused: {
    title: 'Baza odmówiła dostępu',
    text: 'Kopię pobiera i wczytuje tylko admin. Zaloguj się ponownie i spróbuj jeszcze raz.',
  },
  broken: {
    title: 'Dane są uszkodzone albo niepełne',
    text: 'Nie pasują do siebie, więc nie da się ich dodać. W bazie nic się nie zmieniło.',
  },
  failed: {
    title: 'Baza nie wykonała tej operacji',
    text: 'W bazie nic się nie zmieniło. Spróbuj ponownie.',
  },
};

function Lines({ lines, label }: { lines: BackupLine[]; label: string }) {
  return (
    // Listę dłuższą niż ramka da się też przewinąć z klawiatury.
    <ul tabIndex={0} aria-label={label}>
      {lines.map(({ key, title, details }) => (
        <li key={key}>
          {title}
          {details.map((detail) => (
            <small key={detail}>{detail}</small>
          ))}
        </li>
      ))}
    </ul>
  );
}

function SkippedNote({ plan }: { plan: RestorePlan }) {
  const count = plan.statisticians.skipped.length;
  return count > 0 ? (
    <p className="team-note">
      Pominięte: {countPart(count, 'statisticians')}. Tych kont nie ma w bazie. Załóż nowe i przypisz
      je do drużyny w panelu Supabase.
    </p>
  ) : null;
}

// Kopia zapasowa całej bazy, tylko dla admina: pobranie do pliku i dodanie
// z niego albo z drużyn w przeglądarce tego, czego w bazie brakuje.
function BackupScreen({
  remote,
  teamData,
  browserTeams,
  matchCount,
  findUnsent,
  onSend,
  onRestored,
  onMatches,
  onTeams,
  onMenu,
}: BackupScreenProps) {
  const [view, setView] = useState<View>({ kind: 'start' });
  const [busy, setBusy] = useState<string | null>(null); // co teraz trwa
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isDownloaded, setIsDownloaded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function run(label: string, work: () => Promise<Problem | null>) {
    setBusy(label);
    setProblem(null);
    setIsDownloaded(false);
    setProblem(await work().catch(() => REFUSALS.failed));
    setBusy(null);
  }

  const download = () =>
    run('Pobieranie kopii…', async () => {
      const answer = await remote.read();
      if (answer.kind !== 'ok') {
        return REFUSALS[answer.kind];
      }
      downloadBackup(answer.backup);
      setIsDownloaded(true);
      setView({ kind: 'start' });
      return null;
    });

  function start() {
    const matches = findUnsent();
    if (matches.length > 0) {
      setProblem(null);
      setIsDownloaded(false);
      setView({ kind: 'unsent', matches });
    } else {
      void download();
    }
  }

  async function sendAndDownload() {
    let isSent = false;
    await run('Wysyłanie zmian…', async () => {
      isSent = await onSend();
      return isSent
        ? null
        : {
            title: 'Nie udało się wysłać wszystkich zmian',
            text: 'Sprawdź internet albo otwórz ten mecz, bo może czekać na Twoją decyzję.',
          };
    });
    if (isSent) {
      await download();
    } else {
      const matches = findUnsent();
      setView(matches.length > 0 ? { kind: 'unsent', matches } : { kind: 'start' });
    }
  }

  // Pokazuje, co by się zmieniło. Niczego nie zapisuje.
  async function check(backup: Backup, fileName: string | null): Promise<Problem | null> {
    const answer = await remote.plan(backup);
    if (answer.kind !== 'ok') {
      return REFUSALS[answer.kind];
    }
    const { plan } = answer;
    let different: BackupLine[] = [];
    if (PARTS.some((part) => plan[part].different.length > 0)) {
      // Druga strona porównania: co jest teraz w bazie.
      const current = await remote.read();
      if (current.kind !== 'ok') {
        return REFUSALS[current.kind];
      }
      different = differentLines(
        backup, plan, current.backup, fileName === null ? 'w przeglądarce' : undefined
      );
    }
    setView({ kind: 'preview', preview: { fileName, backup, plan, different } });
    return null;
  }

  const open = (file: File) =>
    run('Sprawdzanie pliku…', async () => {
      const backup = await readBackupFile(file);
      return typeof backup === 'string'
        ? FILE_PROBLEMS[backup](file.name)
        : check(backup, file.name);
    });

  const restore = (preview: Preview) =>
    run('Dodawanie danych…', async () => {
      const answer = await remote.restore(preview.backup);
      // Po niepewnej odpowiedzi też mogło się coś zmienić.
      onRestored();
      if (answer.kind !== 'ok') {
        setView({ kind: 'start' });
        return REFUSALS[answer.kind];
      }
      setView({ kind: 'done', preview, plan: answer.plan });
      return null;
    });

  function returnToStart() {
    setProblem(null);
    setView({ kind: 'start' });
  }

  const isBusy = busy !== null;
  const toMove = teamData && teamsToMove(browserTeams, teamData);
  const differentNote = ({ different: lines, fileName }: Preview) =>
    lines.length > 0 && (
      <p>
        <strong>Różnią się od {fileName === null ? 'przeglądarki' : 'kopii'}:</strong>{' '}
        {lines.map(({ title }) => title).join('; ')}. W bazie zostają obecne wersje.
      </p>
    );

  const moveView = toMove && (
    <section className="team-panel backup-panel backup-result">
      <h2>Przenieś drużyny z tej przeglądarki</h2>
      <p>
        <strong>{toMove.teams.map(({ name }) => name).join(', ')}</strong> (
        {countPlayers(toMove.players.length)}). Są tylko w tej przeglądarce, w drużynach używanych bez
        logowania. Mecze nie są przenoszone.
      </p>
      <button
        className="primary-button"
        disabled={isBusy}
        onClick={() => void run('Sprawdzanie drużyn…', () => check(toMove, null))}
      >
        Przenieś drużyny
      </button>
      <p className="team-hint">Najpierw zobaczysz listę. Drużyny w przeglądarce zostaną bez zmian.</p>
    </section>
  );

  const startView = (
    <div className="details-layout backup-choices">
      <section className="team-panel backup-panel">
        <h2>Pobierz kopię</h2>
        <p>Wszystkie drużyny, zawodnicy i mecze z bazy w jednym pliku na tym komputerze.</p>
        {teamData && matchCount !== null && (
          <p>
            <strong>W bazie:</strong> {countTeams(teamData.teams.length)},{' '}
            {countPlayers(teamData.players.length)}, {countPart(matchCount, 'matches')}
          </p>
        )}
        <p>{describeLastBackup(readLastBackup())}</p>
        <button className="primary-button" disabled={isBusy} onClick={start}>
          Pobierz kopię
        </button>
        <p className="team-hint">
          Plik zawiera nazwy zawodników, więc trzymaj go w prywatnym miejscu, najlepiej także poza
          tym komputerem.
        </p>
      </section>
      <section className="team-panel backup-panel">
        <h2>Odtwórz z pliku</h2>
        <p>Dodaje do bazy to, czego w niej brakuje. Niczego nie usuwa ani nie zmienia.</p>
        <p>
          Najpierw zobaczysz, co jest w pliku. Zapis zacznie się dopiero po Twoim potwierdzeniu.
        </p>
        <button
          className="secondary-button"
          disabled={isBusy}
          onClick={() => inputRef.current?.click()}
        >
          Wybierz plik kopii
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          aria-label="Plik kopii zapasowej"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ''; // ten sam plik można wybrać jeszcze raz
            if (file) {
              void open(file);
            }
          }}
        />
        <p className="team-hint">Plik jednego meczu wczytasz na ekranie „Dane meczu”.</p>
      </section>
    </div>
  );

  const unsentView = (matches: Match[]) => (
    <section
      className="team-warning match-dialog"
      role="alertdialog"
      aria-label="Nie wszystko jest jeszcze w bazie"
    >
      <h2>Nie wszystko jest jeszcze w bazie</h2>
      <p>
        Na wysłanie czeka: <strong>{matches.map(matchTitle).join('; ')}</strong>. W kopii nie będzie
        ostatnich zmian.
      </p>
      <div className="team-buttons">
        <button className="primary-button" disabled={isBusy} onClick={() => void sendAndDownload()}>
          Wyślij i pobierz kopię
        </button>
        <button className="secondary-button" disabled={isBusy} onClick={() => void download()}>
          Pobierz bez tych zmian
        </button>
        <button className="secondary-button" disabled={isBusy} onClick={returnToStart}>
          Anuluj
        </button>
      </div>
    </section>
  );

  function previewView(preview: Preview) {
    const { fileName, backup, plan, different } = preview;
    const moment = describeMoment(backup.exportedAt);
    const isFile = fileName !== null;
    if (countAdded(plan) === 0) {
      return (
        <section className="team-panel backup-panel backup-result" role="status">
          <h2>Nie ma czego dodać</h2>
          <p>W bazie nie brakuje niczego z {isFile ? `kopii (${moment})` : 'tej przeglądarki'}.</p>
          {differentNote(preview)}
          <SkippedNote plan={plan} />
          <button className="secondary-button" onClick={returnToStart}>
            Zamknij
          </button>
        </section>
      );
    }
    return (
      <div className="backup-preview">
        <h2>{isFile ? 'Co jest w pliku' : 'Drużyny z tej przeglądarki'}</h2>
        <p>
          {isFile && `Kopia: ${moment} (${fileName}). `}W bazie nic się jeszcze nie zmieniło.
        </p>
        <div className="team-panel">
          <table className="team-table">
            <thead>
              <tr>
                <th scope="col">Dane</th>
                <th scope="col">{isFile ? 'W pliku' : 'W przeglądarce'}</th>
                <th scope="col">Do dodania</th>
                <th scope="col">Już są w bazie</th>
                <th scope="col">Różnią się</th>
              </tr>
            </thead>
            <tbody>
              {PARTS.map((part) => {
                const { added, same, different: changed } = plan[part];
                return (
                  <tr key={part}>
                    <th scope="row">{PART_NAMES[part]}</th>
                    <td>{(backup[part] ?? []).length}</td>
                    <td className={added.length > 0 ? 'added' : ''}>{added.length}</td>
                    <td>{same}</td>
                    <td className={changed.length > 0 ? 'different' : ''}>{changed.length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <SkippedNote plan={plan} />
        <div className="backup-lists">
          <section className="team-panel">
            <h2>Zostanie dodane</h2>
            <Lines lines={addedLines(backup, plan)} label="Zostanie dodane" />
            {isFile && (
              <p className="team-hint">Wróci też to, co po zrobieniu kopii usunięto celowo.</p>
            )}
          </section>
          {different.length > 0 && (
            <section className="team-warning">
              <h2>Różni się: zostanie wersja z bazy</h2>
              <Lines lines={different} label="Różni się" />
            </section>
          )}
        </div>
        <div className="team-buttons">
          <button className="primary-button" disabled={isBusy} onClick={() => void restore(preview)}>
            {isFile ? 'Dodaj brakujące dane' : 'Dodaj do bazy'}
          </button>
          <button className="secondary-button" disabled={isBusy} onClick={returnToStart}>
            Anuluj
          </button>
        </div>
        <p className="team-hint">Zapisze się wszystko albo nic.</p>
      </div>
    );
  }

  const doneView = (preview: Preview, plan: RestorePlan) => (
    <section className="team-panel backup-panel backup-result" role="status">
      <h2>{preview.fileName === null ? 'Drużyny są w bazie' : 'Dane z kopii są w bazie'}</h2>
      <p>
        <strong>Dodano:</strong> {describeAdded(plan) || 'nic, bo niczego już nie brakowało'}.
      </p>
      {differentNote(preview)}
      <SkippedNote plan={plan} />
      <div className="team-buttons">
        {preview.fileName === null ? (
          <button className="primary-button" onClick={onTeams}>
            Drużyny i zawodnicy
          </button>
        ) : (
          <button className="primary-button" onClick={onMatches}>
            Przegląd meczów
          </button>
        )}
        <button className="secondary-button" onClick={returnToStart}>
          Zamknij
        </button>
      </div>
    </section>
  );

  return (
    <div className="app teams-screen">
      <header className="topbar">
        <button className="secondary-button" disabled={isBusy} onClick={onMenu}>
          Menu
        </button>
        <strong className="app-name">VBStat</strong>
        <h1>Kopia zapasowa</h1>
      </header>
      {(busy || isDownloaded) && (
        <p className="file-notice" role="status">
          {busy ?? 'Pobrano kopię. Sprawdź, czy plik jest w pobranych.'}
        </p>
      )}
      <main>
        {problem && (
          <div className="team-warning backup-problem" role="alert">
            <strong>{problem.title}</strong>
            <p>{problem.text}</p>
          </div>
        )}
        {view.kind === 'start' && startView}
        {view.kind === 'start' && moveView}
        {view.kind === 'unsent' && unsentView(view.matches)}
        {view.kind === 'preview' && previewView(view.preview)}
        {view.kind === 'done' && doneView(view.preview, view.plan)}
      </main>
    </div>
  );
}

export default BackupScreen;
