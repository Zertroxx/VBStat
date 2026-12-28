import { useEffect, useRef, useState } from 'react';
import type { PendingMatch } from '../components/ReplaceMatch';
import { isTeamKnown } from '../domain/matchRoster';
import { finishMatch, isEmptyMatch, reopenMatch } from '../domain/setOperations';
import { exportMatch, matchTitle, readMatchFile } from '../storage/matchFile';
import type { MatchSync, Outcome } from '../database/matchSync';
import type { Match, TeamData } from '../types';
import { useScreen } from './useScreen';
import { useStoredMatch } from './useStoredMatch';
import type { Id } from '../utils/ids';
import type { Registration } from './useRegistration';

// Przejścia między meczami: nowy, z pliku, przywrócony i otwarty z listy, razem
// z pytaniami, które trzeba wtedy zadać.
export interface FileNotice {
  text: string;
  failed: boolean;
}

export function useMatchActions({
  sync,
  match,
  setMatch,
  storedMatch,
  hasMatch,
  teamData,
  screens,
  registration,
  setFileNotice,
  setMatchKey,
}: {
  sync: MatchSync | null;
  match: Match;
  setMatch: (change: Match | ((current: Match) => Match)) => void;
  storedMatch: ReturnType<typeof useStoredMatch>;
  hasMatch: boolean;
  teamData: TeamData;
  screens: ReturnType<typeof useScreen>;
  registration: Registration;
  setFileNotice: (notice: FileNotice | null) => void;
  setMatchKey: (change: (key: number) => number) => void;
}) {
  const { latestMatch } = storedMatch;
  const { video, resetForm, hasDraft, confirmLeavingDraft } = registration;

  // Mecz, który zastąpi bieżący, jeśli użytkownik się zgodzi.
  const [pending, setPending] = useState<PendingMatch | null>(null);
  // Przejście do innego meczu, które czeka na zgodę na porzucenie szkicu akcji.
  const [afterDraft, setAfterDraft] = useState<{ label: string; run: () => void } | null>(null);
  // Zakończony mecz z listy, który czeka na zgodę na edycję.
  const [reopening, setReopening] = useState<Match | null>(null);
  const [isReopening, setIsReopening] = useState(false);
  // Po pobraniu meczu z bazy użytkownik mógł już wyjść z listy.
  const latestScreen = useRef(screens.screen);
  useEffect(() => {
    latestScreen.current = screens.screen;
  }, [screens.screen]);

  // Zastępuje bieżący mecz innym, już po zgodzie użytkownika. Najpierw odkłada
  // jego kopię, a jeśli to się nie uda, niczego nie zmienia.
  function replaceMatch({ kind, match: next }: Pick<PendingMatch, 'kind' | 'match'>) {
    const current = latestMatch.current;
    // W bazie zostaje każdy rozpoczęty mecz, także bez zdarzeń.
    const isKept = sync ? hasMatch : !isEmptyMatch(current);
    const isSameMatch = sync !== null && next.id === current.id;
    if (isSameMatch) {
      exportMatch(current, 'zastapiony-mecz');
    }
    setPending(null);
    if (!storedMatch.replace(isKept ? current : null, next)) {
      setFileNotice({
        text: 'Zabrakło miejsca na zapis, więc nic nie zmieniono. Najpierw wyeksportuj bieżący mecz do pliku.',
        failed: true,
      });
      return;
    }

    video.reset(next.sets);
    resetForm();
    setMatchKey((key) => key + 1);
    const message = {
      new: 'Rozpoczęto nowy mecz.',
      import: 'Wczytano mecz z pliku.',
      restore: 'Przywrócono poprzedni mecz.',
    }[kind];
    const wayBack = sync
      ? 'Poprzedni jest na liście w „Przeglądzie meczów”.'
      : 'Do tego sprzed zmiany wrócisz na ekranie „Dane meczu”.';
    setFileNotice({
      text: [
        message,
        ...(next.isFinished ? ['Ten mecz jest zakończony.'] : []),
        ...(isKept && !isSameMatch ? [wayBack] : []),
      ].join(' '),
      failed: false,
    });
    screens.open(next.isFinished ? 'menu' : 'match');
  }

  // Szkic akcji nie jest zapisany, więc przed przejściem do innego meczu pyta.
  function leaveMatch(label: string, run: () => void) {
    if (hasDraft) {
      setAfterDraft({ label, run });
    } else {
      run();
    }
  }

  // Otwiera mecz z listy. Zwraca tekst problemu albo null.
  async function openListed(id: Id, screen: 'match' | 'stats'): Promise<string | null> {
    if (screen === 'match') {
      // Pyta, zanim zmieni bieżący mecz. Gdy nie da się go odczytać z bazy, może
      // być jeszcze w przeglądarce, więc o problemie powie dopiero otwarcie.
      const known = id === match.id ? match : await sync!.read(id);
      const listed = 'kind' in known ? (known.kind === 'ok' ? known.match : null) : known;
      if (listed?.isFinished) {
        setReopening(listed);
        return null;
      }
    }
    if (id !== match.id) {
      const outcome = await sync!.choose(id, () => latestScreen.current === 'matches');
      if (outcome.kind === 'problem') {
        return outcome.text;
      }
    }
    if (latestScreen.current === 'matches') {
      setFileNotice(null);
      screens.open(screen);
    }
    return null;
  }

  // Otwiera zakończony mecz do edycji, już po zgodzie.
  async function reopenListed(id: Id) {
    setIsReopening(true);
    const outcome: Outcome =
      id === match.id
        ? { kind: 'ok' }
        : await sync!.choose(id, () => latestScreen.current === 'matches');
    setIsReopening(false);
    setReopening(null);
    if (outcome.kind === 'problem') {
      setFileNotice({ text: outcome.text, failed: true });
    } else if (latestScreen.current === 'matches') {
      setMatch((current) => (current.id === id ? reopenMatch(current) : current));
      setFileNotice(null);
      screens.open('match');
    }
  }

  function closeMatch() {
    if (!confirmLeavingDraft()) {
      return;
    }
    setMatch(finishMatch);
    resetForm();
    setFileNotice({ text: `Zakończono mecz: ${matchTitle(match)}.`, failed: false });
    screens.open('menu');
  }

  async function openFromList(id: Id, screen: 'match' | 'stats', label: string) {
    if (id === match.id || !hasDraft) {
      return openListed(id, screen);
    }
    setAfterDraft({
      label,
      run: () =>
        void openListed(id, screen).then(
          (problem) => problem && setFileNotice({ text: problem, failed: true })
        ),
    });
    return null;
  }

  async function exportListed(id: Id): Promise<string | null> {
    const result = await sync!.read(id);
    if (result.kind === 'problem') {
      return result.text;
    }
    exportMatch(result.match);
    return null;
  }

  // Bez logowania pyta o zgodę, chyba że bieżący mecz jest całkiem pusty. W bazie
  // zostaje każdy mecz, więc tam wystarczy pytanie o szkic.
  function startMatch(next: Match) {
    if (sync) {
      leaveMatch('Porzuć szkic i rozpocznij mecz', () => replaceMatch({ kind: 'new', match: next }));
      return;
    }
    const { date, opponent } = latestMatch.current;
    if (isEmptyMatch(latestMatch.current) && date === null && opponent === null) {
      replaceMatch({ kind: 'new', match: next });
    } else {
      setPending({ kind: 'new', match: next, notes: [] });
    }
  }

  async function importMatch(file: File) {
    setFileNotice(null);
    const result = await readMatchFile(file);
    if ('problem' in result) {
      setFileNotice({ text: result.problem, failed: true });
      return;
    }
    setPending({
      kind: 'import',
      match: result.match,
      notes: [
        `Plik „${file.name}”${result.exportedAt ? `, zapisany: ${result.exportedAt}` : ''}.`,
        ...(result.skipped > 0
          ? [`Uwaga: część pliku jest uszkodzona. Pominięte elementy: ${result.skipped}.`]
          : []),
        ...(isTeamKnown(result.match, teamData)
          ? []
          : [
              `Drużyny „${result.match.team.name}” nie ma na liście drużyn. Wszystkie dane i zdarzenia z pliku będą dostępne, ale do składu nie będzie można dodać nowych osób.`,
            ]),
      ],
    });
  }

  function restorePrevious() {
    const previous = storedMatch.loadPrevious();
    if (previous) {
      setPending({ kind: 'restore', match: previous, notes: [] });
    } else {
      setFileNotice({ text: 'Nie udało się odczytać kopii poprzedniego meczu.', failed: true });
    }
  }

  return {
    pending, setPending, afterDraft, setAfterDraft, reopening, setReopening, isReopening,
    replaceMatch, reopenListed, closeMatch, openFromList, exportListed, startMatch, importMatch,
    restorePrevious,
  };
}
