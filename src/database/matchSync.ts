// Zapis meczów zalogowanej osoby: od razu w przeglądarce, a chwilę później
// w bazie (docs/BAZA.md, punkt 3). Rejestrowanie nigdy nie czeka na odpowiedź.
import { readMatch, serializeMatch } from '../storage/matchFormat';
import { parseMatch } from '../storage/matchStorage';
import type { LoadedMatch, MatchStore } from '../storage/stores';
import type { Match } from '../types';
import type { Id } from '../utils/ids';
import { MatchCopies, readEditorId } from './matchCopies';
import type { MatchCopy } from './matchCopies';
import type { RemoteMatch, RemoteMatches } from './remoteMatches';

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

export interface MatchSync {
  store: MatchStore;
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
  // Przed wylogowaniem. false: coś zostało niewysłane.
  finish(): Promise<boolean>;
  forgetSent(): void; // po wylogowaniu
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
          ? 'Mecz zapisano w bazie nowszą wersją aplikacji. Odśwież stronę.'
          : 'Nie udało się odczytać meczu z bazy.'
      );
      return;
    }
    const copy = copies.read(id);
    if (copy?.isPending) {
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

  // Zapisuje wersję z bazy i pokazuje ją na ekranie.
  function accept(match: Match, revision: number, changedAt: string) {
    copies.write(match, { revision, isPending: false, changedAt });
    questions.delete(match.id);
    if (match.id === copies.currentId) {
      matchListeners.forEach((onChange) => onChange({ match, canSave: true, notice: null }));
    }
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

  function saveCopy(match: Match): boolean {
    const known = copies.read(match.id);
    // Ten sam mecz zapisany ponownie, np. zaraz po odczycie albo w innej karcie.
    if (known?.text === serializeMatch(match)) {
      return true;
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
          if (change.newValue !== null && (change.key?.endsWith('current') || change.key?.endsWith(`match:${id}`))) {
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
