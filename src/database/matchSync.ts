// Zapis meczów zalogowanej osoby: od razu w przeglądarce, a chwilę później
// w bazie (docs/BAZA.md, punkt 3). Rejestrowanie nigdy nie czeka na odpowiedź.
import { readMatch, serializeMatch } from '../storage/matchFormat';
import { parseMatch } from '../storage/matchStorage';
import type { LoadedMatch, MatchStore } from '../storage/stores';
import type { Match } from '../types';
import type { Id } from '../utils/ids';
import { MatchCopies, readEditorId } from './matchCopies';
import type { MatchCopy } from './matchCopies';
import type { ListedMatch, RemoteMatch, RemoteMatches } from './remoteMatches';

// Co trzeba rozstrzygnąć, zanim będzie można dalej rejestrować.
export type MatchQuestion =
  | { kind: 'locked'; isMine: boolean; updatedAt: string | null } // edytuje inna przeglądarka
  | { kind: 'missing' } // usunięto go z bazy
  | {
      kind: 'conflict'; // w bazie i tutaj są różne wersje
      remote: Match;
      revision: number;
      remoteChangedAt: string;
      localChangedAt: string;
    };

export type SyncStatus =
  | 'none' // nie ma jeszcze meczu
  | 'loading' // szuka meczu w bazie
  | 'saved'
  | 'saving'
  | 'offline'
  | 'failed'
  | 'signedOut'
  | MatchQuestion['kind'];

export interface SyncState {
  status: SyncStatus;
  problem: string | null; // powód stanu „failed”
  question: MatchQuestion | null; // dotyczy bieżącego meczu
  waiting: Match[]; // inne mecze, które czekają na wysłanie
}

// Wiersz listy meczów: z bazy, a przy niewysłanych zmianach z tej przeglądarki.
export interface MatchEntry
  extends Pick<ListedMatch, 'id' | 'team' | 'date' | 'opponent' | 'competitionId' | 'sets'> {
  changedAt: string;
  isCurrent: boolean;
  isPending: boolean; // są tu zmiany, których nie ma w bazie
  isElsewhere: boolean; // edytuje go inna przeglądarka
  question: MatchQuestion['kind'] | null; // czeka na decyzję po otwarciu
}

// problem: tekst dla użytkownika. Nic się wtedy nie zmieniło.
export type Outcome = { kind: 'ok' } | { kind: 'problem'; text: string };

export interface MatchSync {
  store: MatchStore;
  list: RemoteMatches['list'];
  // null: baza jest niedostępna, więc tylko mecze z tej przeglądarki.
  entries(listed: ListedMatch[] | null): MatchEntry[];
  // Ustawia mecz jako bieżący. isWanted: czy po pobraniu nadal ma to zrobić.
  choose(id: Id, isWanted: () => boolean): Promise<Outcome>;
  read(id: Id): Promise<{ kind: 'ok'; match: Match } | { kind: 'problem'; text: string }>;
  remove(id: Id): Promise<Outcome>;
  getState(): SyncState;
  subscribe(onChange: () => void): () => void;
  start(): () => void;
  open(): void; // otwarto ekran meczu
  close(): void;
  setSignedIn(isSignedIn: boolean): void;
  takeOver(): Promise<void>;
  // Odrzucona wersja trafia do onRejected, zanim zniknie.
  resolve(choice: 'remote' | 'local', onRejected: (match: Match) => void): Promise<void>;
  saveAgain(): Promise<void>; // mecz usunięty z bazy
  unsent(): Match[]; // mecze ze zmianami, których nie ma w bazie
  // Wysyła wszystko, np. przed wylogowaniem. false: coś zostało niewysłane.
  finish(): Promise<boolean>;
  forgetSent(): void; // po wylogowaniu
}

const OFFLINE = 'Brak internetu. Spróbuj ponownie po powrocie połączenia.';
const NEWER = 'Mecz zapisano w bazie nowszą wersją aplikacji. Odśwież stronę.';
const UNREADABLE = 'Nie udało się odczytać meczu z bazy.';

// Treść meczu do porównania kopii z bazą: bez historii cofania, której baza nie
// przechowuje, i z polami w stałej kolejności, bo baza ją zmienia.
function contentOf(match: Match): string {
  const sets = match.sets.map((set) => ({ ...set, undo: [] }));
  return JSON.stringify({ ...match, sets }, (_, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1)))
      : value
  );
}

interface Options {
  storage?: Storage;
  delay?: number; // od ostatniej zmiany do wysłania
  retryDelay?: number;
}

export function createMatchSync(
  remote: RemoteMatches,
  userId: string,
  { storage = localStorage, delay = 3000, retryDelay = 30_000 }: Options = {}
): MatchSync {
  const copies = new MatchCopies(storage, userId);
  const editor = readEditorId(storage);
  const listeners = new Set<() => void>();
  const matchListeners = new Set<(loaded: LoadedMatch) => void>();

  let isOpen = false;
  let isHeld = false; // baza potwierdziła, że edytujemy bieżący mecz
  let isSignedIn = true;
  let isLoading = false;
  let connection: 'ok' | 'offline' | 'failed' = 'ok';
  let problem: string | null = null;
  // Pytania do rozstrzygnięcia. Taki mecz nie wysyła się sam.
  const questions = new Map<Id, MatchQuestion>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null; // trwa wysyłanie
  let state: SyncState = describe();

  function describe(): SyncState {
    const id = copies.currentId;
    const current = id && copies.read(id);
    const question = (id && questions.get(id)) || null;
    const status: SyncStatus = !current
      ? isLoading
        ? 'loading'
        : 'none'
      : question
        ? question.kind
        : !current.isPending
          ? 'saved'
          : !isSignedIn
            ? 'signedOut'
            : connection === 'ok'
              ? 'saving'
              : connection;
    return {
      status,
      problem: status === 'failed' ? problem : null,
      question,
      waiting: copies
        .pending()
        .filter((copy) => copy.id !== id)
        .flatMap((copy) => copies.readMatch(copy.id) ?? []),
    };
  }

  function notify() {
    const next = describe();
    if (JSON.stringify(next) !== JSON.stringify(state)) {
      state = next;
      listeners.forEach((onChange) => onChange());
    }
  }

  // Rozmowy z bazą idą po kolei, także między kartami tej przeglądarki. Dwie
  // naraz mogłyby uznać własny zapis za cudzą, nowszą wersję.
  let queue: Promise<void> = Promise.resolve();
  function exclusively(work: () => Promise<void>): Promise<void> {
    const locks = globalThis.navigator?.locks;
    queue = queue
      .then(async () => {
        await (locks ? locks.request(`vbstat:send:${userId}`, work) : work());
      })
      .catch(() => setConnection('failed', 'Nie udało się połączyć z bazą.'));
    return queue;
  }

  function schedule(wait: number) {
    clearTimeout(timer);
    if (isSignedIn && copies.pending().some(({ id }) => !questions.has(id))) {
      timer = setTimeout(() => void flush(), wait);
    }
  }

  function setConnection(kind: typeof connection, text: string | null = null) {
    connection = kind;
    problem = text;
  }

  // --- Wysyłanie ---

  function flush(): Promise<void> {
    clearTimeout(timer);
    running ??= exclusively(sendAll).finally(() => {
      running = null;
      notify();
      schedule(connection === 'ok' ? delay : retryDelay);
    });
    return running;
  }

  async function sendAll() {
    let result: typeof connection = 'ok';
    let text: string | null = null;
    for (const { id } of copies.pending()) {
      if (!isSignedIn || questions.has(id)) {
        continue;
      }
      // Inna karta mogła go w międzyczasie wysłać.
      const copy = copies.read(id);
      if (!copy?.isPending) {
        continue;
      }
      const answer = await remote.save(copy.text, editor, copy.revision);
      if (answer.kind === 'offline') {
        setConnection('offline');
        return;
      }
      if (answer.kind === 'ok') {
        await confirm(copy, answer.revision);
      } else if (answer.kind === 'failed') {
        // Kłopot z jednym meczem nie wstrzymuje pozostałych.
        if (result === 'ok' || id === copies.currentId) {
          [result, text] = ['failed', answer.text];
        }
      } else {
        await ask(id, answer.kind);
      }
    }
    setConnection(result, text);
    copies.removeUnused();
  }

  // Zmiany zrobione w trakcie wysyłania czekają na następne.
  async function confirm(sent: MatchCopy, revision: number) {
    const now = copies.read(sent.id);
    if (now) {
      copies.setState(sent.id, { ...now, revision, isPending: now.text !== sent.text });
    }
    if (sent.id === copies.currentId) {
      isHeld = true;
      if (!isOpen && !copies.read(sent.id)?.isPending) {
        void release(sent.id);
      }
    } else if (!copies.read(sent.id)?.isPending) {
      // Zapis zajął mecz, z którego już wyszliśmy. Czekamy na zwolnienie, żeby
      // nie wyprzedziło go ponowne otwarcie tego meczu.
      await remote.release(sent.id, editor);
    }
  }

  // --- Sprawdzanie i pytania ---

  async function ask(id: Id, kind: 'conflict' | 'locked' | 'missing') {
    if (id === copies.currentId) {
      isHeld = false;
    }
    if (kind === 'missing') {
      questions.set(id, { kind });
      return;
    }
    if (kind === 'locked') {
      const answer = await remote.readHeader(id);
      questions.set(id, {
        kind,
        isMine: answer.kind === 'ok' && answer.header.isEditorMe,
        updatedAt: answer.kind === 'ok' ? answer.header.updatedAt : null,
      });
      return;
    }
    const answer = await remote.load(id);
    if (answer.kind === 'ok') {
      compare(id, answer.match);
    } else if (answer.kind === 'missing') {
      questions.set(id, { kind: 'missing' });
    } else {
      setConnection(answer.kind, answer.kind === 'failed' ? answer.text : null);
    }
  }

  // Bez zmian w przeglądarce bierze wersję z bazy, a ze zmianami pyta.
  function compare(id: Id, { text, revision, updatedAt }: RemoteMatch) {
    const result = readMatch(text);
    if (result.kind !== 'match' || result.skipped > 0) {
      setConnection(
        'failed',
        result.kind === 'newer'
          ? NEWER
          : UNREADABLE
      );
      return;
    }
    const copy = copies.read(id);
    const local = copy?.isPending ? copies.readMatch(id) : null;
    if (copy && local && contentOf(local) === contentOf(result.match)) {
      // Niewysłana tylko z nazwy, np. po dawnym błędzie ze zmianą formatu. Kopia
      // z historią cofania zostaje, więc nie ma o co pytać.
      copies.setState(id, { ...copy, revision, isPending: false });
      questions.delete(id);
    } else if (copy?.isPending) {
      questions.set(id, {
        kind: 'conflict',
        remote: result.match,
        revision,
        remoteChangedAt: updatedAt,
        localChangedAt: copy.changedAt,
      });
    } else {
      accept(result.match, revision, updatedAt);
    }
  }

  // Zapisuje wersję z bazy i pokazuje ją na ekranie. Historia cofania do niej nie
  // pasuje, więc znika, a ekran o tym informuje.
  function accept(match: Match, revision: number, changedAt: string) {
    const isUndoCleared =
      copies.readMatch(match.id)?.sets.some(({ undo }) => undo.length > 0) ?? false;
    copies.write(match, { revision, isPending: false, changedAt });
    questions.delete(match.id);
    if (match.id === copies.currentId) {
      matchListeners.forEach((onChange) =>
        onChange({ match, canSave: true, notice: null, isUndoCleared })
      );
    }
  }

  function showNoMatch() {
    matchListeners.forEach((onChange) =>
      onChange({ match: null, canSave: true, notice: null, isRemoved: true })
    );
  }

  // Zajmuje mecz do edycji i sprawdza, czy w bazie nie ma nowszej wersji.
  async function inspect(takeOver = false) {
    const id = copies.currentId;
    const known = id && copies.read(id);
    if (!known || known.revision === null || !isSignedIn) {
      return;
    }
    if (isOpen || takeOver) {
      const claimed = await remote.claim(id, editor, takeOver);
      if (claimed.kind === 'offline' || claimed.kind === 'failed') {
        setConnection(claimed.kind, claimed.kind === 'failed' ? claimed.text : null);
        return;
      }
      isHeld = claimed.kind === 'ok';
      if (isHeld && questions.get(id)?.kind === 'locked') {
        questions.delete(id);
      }
    }
    const answer = await remote.readHeader(id);
    if (answer.kind === 'offline' || answer.kind === 'failed') {
      setConnection(answer.kind, answer.kind === 'failed' ? answer.text : null);
      return;
    }
    if (answer.kind === 'missing') {
      questions.set(id, { kind: 'missing' });
      return;
    }
    if (connection === 'offline') {
      setConnection('ok');
    }
    const { revision, isEditorMe, updatedAt } = answer.header;
    if (copies.read(id)?.revision !== revision) {
      const latest = await remote.load(id);
      if (latest.kind === 'ok') {
        compare(id, latest.match);
      }
    }
    // Dopiero teraz, bo pytanie o dwie wersje jest ważniejsze.
    if (isOpen && !isHeld && questions.get(id)?.kind !== 'conflict') {
      questions.set(id, { kind: 'locked', isMine: isEditorMe, updatedAt });
    }
  }

  async function check(takeOver = false) {
    await exclusively(() => inspect(takeOver));
    notify();
    schedule(0);
  }

  async function release(id: Id) {
    if (isHeld) {
      isHeld = false;
      await remote.release(id, editor);
    }
  }

  function hasCurrent(): boolean {
    const id = copies.currentId;
    return id !== null && copies.read(id) !== null;
  }

  // Na nowym komputerze zaczyna od meczu, który ostatnio zmieniono.
  async function loadLatest() {
    isLoading = true;
    notify();
    const answer = await remote.findLatest();
    isLoading = false;
    // Ktoś mógł w tym czasie rozpocząć nowy mecz.
    if (answer.kind === 'ok' && !hasCurrent()) {
      const result = readMatch(answer.match.text);
      if (result.kind === 'match' && result.skipped === 0) {
        copies.setCurrent(result.match.id, null);
        accept(result.match, answer.match.revision, answer.match.updatedAt);
      }
    }
    notify();
  }

  // Cały mecz z bazy, bez zapisywania go w przeglądarce.
  async function download(id: Id) {
    const answer = await remote.load(id);
    if (answer.kind !== 'ok') {
      const text =
        answer.kind === 'offline'
          ? OFFLINE
          : answer.kind === 'missing'
            ? 'Tego meczu nie ma już w bazie.'
            : 'Nie udało się pobrać meczu z bazy. Spróbuj ponownie.';
      return { kind: 'problem' as const, text };
    }
    const result = readMatch(answer.match.text);
    return result.kind === 'match' && result.skipped === 0
      ? { kind: 'ok' as const, match: result.match, saved: answer.match }
      : { kind: 'problem' as const, text: result.kind === 'newer' ? NEWER : UNREADABLE };
  }

  function saveCopy(match: Match): boolean {
    const known = copies.read(match.id);
    // Ten sam mecz zapisany ponownie, np. zaraz po odczycie albo w innej karcie.
    if (known?.text === serializeMatch(match)) {
      return true;
    }
    // Wysłana kopia w starszym formacie ma inny tekst, choć mecz się nie zmienił.
    // Uznanie jej za zmianę dałoby na drugim komputerze fałszywy konflikt.
    if (known && !known.isPending) {
      const saved = copies.readMatch(match.id);
      if (saved && serializeMatch(saved) === serializeMatch(match)) {
        return true;
      }
    }
    try {
      copies.write(match, {
        revision: known?.revision ?? null,
        isPending: true,
        changedAt: new Date().toISOString(),
      });
      return true;
    } catch {
      if (known) {
        // Mecz się nie zmienił, więc nie zmieniamy też jego stanu.
        try {
          copies.setState(match.id, known);
        } catch {
          // Zostaje oznaczony do wysłania, co niczemu nie szkodzi.
        }
      }
      return false;
    }
  }

  const store: MatchStore = {
    load() {
      const id = copies.currentId;
      const copy = id && copies.read(id);
      return copy ? parseMatch(copy.text) : { match: null, canSave: true, notice: null };
    },

    // Zapisuje tylko rozpoczęty mecz. Dopóki go nie ma, ekrany mają pusty zastępczy.
    save(match) {
      if (match.id !== copies.currentId) {
        return true;
      }
      const isSaved = saveCopy(match);
      schedule(delay);
      notify();
      return isSaved;
    },

    replace(kept, next) {
      const before = copies.currentId;
      const known = copies.read(next.id);
      if (!saveCopy(next)) {
        return false;
      }
      try {
        // Wczytany plik może być starszy niż to, co jest w bazie. Bez numeru zmiany
        // baza go nie przyjmie, tylko aplikacja zapyta, która wersja ma zostać.
        const saved = copies.read(next.id);
        if (known && saved && saved.text !== known.text) {
          copies.setState(next.id, { ...saved, revision: null });
        }
        copies.setCurrent(next.id, kept && kept.id !== next.id ? kept.id : null);
      } catch {
        return false;
      }
      if (before && before !== next.id) {
        void release(before);
      }
      schedule(0);
      void check();
      notify();
      return true;
    },

    loadPrevious: () =>
      copies.previousId === copies.currentId ? null : copies.readMatch(copies.previousId),

    subscribe(onChange) {
      matchListeners.add(onChange);
      return () => matchListeners.delete(onChange);
    },
  };

  return {
    store,
    list: () => remote.list(),

    entries(listed) {
      const entries = new Map<Id, MatchEntry>();
      const add = (match: Omit<ListedMatch, 'updatedAt'>, changedAt: string, isPending: boolean) =>
        entries.set(match.id, {
          id: match.id,
          team: match.team,
          date: match.date,
          opponent: match.opponent,
          competitionId: match.competitionId,
          sets: match.sets.map(({ status, officialScore }) => ({ status, officialScore })),
          changedAt,
          isCurrent: match.id === copies.currentId,
          isPending,
          isElsewhere: match.editorId !== null && match.editorId !== editor,
          question: questions.get(match.id)?.kind ?? null,
        });
      listed?.forEach((match) => add(match, match.updatedAt, false));
      for (const copy of copies.all()) {
        const isListed = entries.has(copy.id);
        // Kopia bez zmian jest potrzebna tylko wtedy, gdy nie ma listy z bazy. Mecz
        // bieżący widać zawsze, także usunięty z bazy na innym komputerze.
        const isNeeded = copy.isPending || !listed || (!isListed && copy.id === copies.currentId);
        const match = isNeeded && copies.readMatch(copy.id);
        if (match) {
          const editorId = listed?.find(({ id }) => id === copy.id)?.editorId ?? null;
          const competitionId = match.competition?.id ?? null;
          add({ ...match, competitionId, editorId }, copy.changedAt, copy.isPending);
        }
      }
      return [...entries.values()];
    },

    async choose(id, isWanted) {
      if (id === copies.currentId && copies.read(id)) {
        return { kind: 'ok' };
      }
      // Kopię z przeglądarki otwiera od razu, z historią cofania. Czy w bazie jest
      // nowsza wersja, sprawdzi po otwarciu.
      let match = copies.readMatch(id);
      const isCopied = match !== null;
      try {
        if (!match) {
          const answer = await download(id);
          if (answer.kind === 'problem' || !isWanted()) {
            return answer.kind === 'problem' ? answer : { kind: 'ok' };
          }
          match = answer.match;
          const { revision, updatedAt } = answer.saved;
          copies.write(match, { revision, isPending: false, changedAt: updatedAt });
          questions.delete(id);
        }
        const before = copies.currentId;
        copies.setCurrent(id, before);
        if (before) {
          void release(before);
        }
      } catch {
        return { kind: 'problem', text: 'Zabrakło miejsca w przeglądarce, żeby otworzyć ten mecz.' };
      }
      const opened = match;
      matchListeners.forEach((onChange) => onChange({ match: opened, canSave: true, notice: null }));
      copies.removeUnused();
      if (isCopied) {
        void check();
      }
      notify();
      return { kind: 'ok' };
    },

    async read(id) {
      const local = copies.read(id)?.isPending ? copies.readMatch(id) : null;
      return local ? { kind: 'ok', match: local } : download(id);
    },

    async remove(id) {
      let outcome: Outcome = { kind: 'problem', text: 'Nie udało się połączyć z bazą.' };
      await exclusively(async () => {
        const answer = await remote.remove(id);
        if (answer.kind === 'offline' || answer.kind === 'failed') {
          outcome = { kind: 'problem', text: answer.kind === 'offline' ? OFFLINE : answer.text };
          return;
        }
        // Także wtedy, gdy ktoś usunął go wcześniej albo nie zdążył trafić do bazy.
        const isCurrent = id === copies.currentId;
        copies.remove(id);
        questions.delete(id);
        if (isCurrent) {
          isHeld = false;
          showNoMatch();
        }
        outcome = { kind: 'ok' };
      });
      notify();
      return outcome;
    },

    getState: () => state,
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },

    start() {
      const reconnect = () => {
        setConnection('ok');
        notify();
        void check();
      };
      const disconnect = () => {
        setConnection('offline');
        notify();
      };
      // Powrót do karty sprawdza, czy nikt nie zmienił meczu, a wyjście z niej
      // wysyła zmiany bez czekania.
      const changeVisibility = () => void (document.hidden ? flush() : check());
      const readOtherTab = (change: StorageEvent) => {
        if (copies.owns(change.key)) {
          const id = copies.currentId;
          if (change.newValue === null && change.key?.endsWith('current')) {
            showNoMatch(); // usunięto go w innej karcie
          } else if (change.newValue !== null && (change.key?.endsWith('current') || change.key?.endsWith(`match:${id}`))) {
            matchListeners.forEach((onChange) => onChange(store.load()));
          }
          notify();
        }
      };
      window.addEventListener('online', reconnect);
      window.addEventListener('offline', disconnect);
      window.addEventListener('storage', readOtherTab);
      document.addEventListener('visibilitychange', changeVisibility);
      void (hasCurrent() ? check() : loadLatest());
      return () => {
        clearTimeout(timer);
        window.removeEventListener('online', reconnect);
        window.removeEventListener('offline', disconnect);
        window.removeEventListener('storage', readOtherTab);
        document.removeEventListener('visibilitychange', changeVisibility);
      };
    },

    open() {
      isOpen = true;
      void check();
    },

    close() {
      isOpen = false;
      const id = copies.currentId;
      if (id && !copies.read(id)?.isPending) {
        void release(id);
      } else {
        void flush();
      }
    },

    setSignedIn(next) {
      if (next !== isSignedIn) {
        isSignedIn = next;
        if (next) {
          setConnection('ok');
          void check();
        }
        notify();
      }
    },

    takeOver: () => check(true),

    async resolve(choice, onRejected) {
      const id = copies.currentId;
      const question = id && questions.get(id);
      const local = copies.readMatch(id);
      const copy = id && copies.read(id);
      if (!id || !local || !copy || !question || question.kind !== 'conflict') {
        return;
      }
      if (choice === 'remote') {
        onRejected(local);
        accept(question.remote, question.revision, question.remoteChangedAt);
      } else {
        onRejected(question.remote);
        copies.setState(id, { ...copy, revision: question.revision, isPending: true });
        questions.delete(id);
      }
      notify();
      // Wybór wersji jest też zgodą na edycję w tej przeglądarce.
      await check(true);
    },

    async saveAgain() {
      const id = copies.currentId;
      const copy = id && copies.read(id);
      if (copy) {
        copies.setState(copy.id, { ...copy, revision: null, isPending: true });
        questions.delete(copy.id);
        notify();
        await flush();
      }
    },

    unsent: () => copies.pending().flatMap(({ id }) => copies.readMatch(id) ?? []),

    async finish() {
      await flush();
      // Zmiana zrobiona w trakcie poprzedniego wysyłania.
      if (connection === 'ok' && copies.pending().some(({ id }) => !questions.has(id))) {
        await flush();
      }
      // Póki jeszcze wolno: po wylogowaniu baza odmówi.
      if (copies.currentId) {
        await release(copies.currentId);
      }
      return copies.pending().length === 0;
    },

    forgetSent() {
      clearTimeout(timer);
      copies.removeUnused(true);
    },
  };
}
