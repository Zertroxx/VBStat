// Mecze zalogowanej osoby w tej przeglądarce: bieżący, poprzedni i te, które
// czekają na wysłanie. Osobno od meczu zapisanego bez logowania.
import { readMatch, serializeMatch } from '../storage/matchFormat';
import type { Match } from '../types';
import { newId } from '../utils/ids';
import type { Id } from '../utils/ids';

export interface CopyState {
  revision: number | null; // numer zmiany, na którym powstała kopia; null: nie ma jej w bazie
  isPending: boolean; // są zmiany, których baza nie potwierdziła
  changedAt: string; // ostatnia zmiana w tej przeglądarce
}

export interface MatchCopy extends CopyState {
  id: Id;
  text: string;
}

const EDITOR_KEY = 'vbstat:browser-id';

// Stałe oznaczenie tej przeglądarki: baza pamięta, która z nich edytuje mecz.
export function readEditorId(storage: Storage): string {
  try {
    const saved = storage.getItem(EDITOR_KEY);
    if (saved) {
      return saved;
    }
    const id = newId();
    storage.setItem(EDITOR_KEY, id);
    return id;
  } catch {
    return newId();
  }
}

// Sam zapisany tekst bieżącego meczu, bez odczytywania go. Dla ekranu awaryjnego,
// bo to ten zapis mógł spowodować błąd.
export function readRawCurrentMatch(storage: Storage, userId: string): string | null {
  const prefix = `vbstat:database:${userId}:`;
  const id = storage.getItem(`${prefix}current`);
  return id && storage.getItem(`${prefix}match:${id}`);
}

export class MatchCopies {
  private storage: Storage;
  private prefix: string;

  constructor(storage: Storage, userId: string) {
    this.storage = storage;
    this.prefix = `vbstat:database:${userId}:`;
  }

  private get(name: string): string | null {
    try {
      return this.storage.getItem(this.prefix + name);
    } catch {
      return null;
    }
  }

  get currentId(): Id | null {
    return this.get('current') as Id | null;
  }

  get previousId(): Id | null {
    return this.get('previous') as Id | null;
  }

  // Czy zmiana w innej karcie dotyczy tych danych.
  owns(key: string | null): boolean {
    return key?.startsWith(this.prefix) ?? false;
  }

  read(id: Id): MatchCopy | null {
    const text = this.get(`match:${id}`);
    if (text === null) {
      return null;
    }
    try {
      const state = JSON.parse(this.get(`state:${id}`) ?? '') as CopyState;
      return { ...state, id, text };
    } catch {
      // Bez stanu nie wiemy, czy baza zna ten mecz, więc niech sama to sprawdzi.
      return { id, text, revision: null, isPending: true, changedAt: new Date().toISOString() };
    }
  }

  // Zgłasza błąd, gdy zabraknie miejsca. Stan zapisuje przed meczem: po
  // przerwaniu w połowie mecz najwyżej wyśle się drugi raz.
  write(match: Match, state: CopyState): void {
    this.setState(match.id, state);
    this.storage.setItem(`${this.prefix}match:${match.id}`, serializeMatch(match));
  }

  setState(id: Id, { revision, isPending, changedAt }: CopyState): void {
    this.storage.setItem(
      `${this.prefix}state:${id}`,
      JSON.stringify({ revision, isPending, changedAt })
    );
  }

  setCurrent(id: Id, previousId: Id | null): void {
    if (previousId !== null) {
      this.storage.setItem(`${this.prefix}previous`, previousId);
    }
    this.storage.setItem(`${this.prefix}current`, id);
  }

  private ids(): Id[] {
    const start = `${this.prefix}match:`;
    try {
      return Array.from({ length: this.storage.length }, (_, index) => this.storage.key(index))
        .filter((key) => key?.startsWith(start))
        .map((key) => key!.slice(start.length) as Id);
    } catch {
      return [];
    }
  }

  all(): MatchCopy[] {
    return this.ids().flatMap((id) => this.read(id) ?? []);
  }

  // Bieżący pierwszy, bo na nim najbardziej zależy.
  pending(): MatchCopy[] {
    return this.all()
      .filter(({ isPending }) => isPending)
      .toSorted((a, b) => Number(b.id === this.currentId) - Number(a.id === this.currentId));
  }

  // Mecz usunięty z bazy na polecenie użytkownika, więc także z niewysłanymi zmianami.
  remove(id: Id): void {
    for (const name of ['current', 'previous'] as const) {
      if (this.get(name) === id) {
        this.storage.removeItem(this.prefix + name);
      }
    }
    this.storage.removeItem(`${this.prefix}match:${id}`);
    this.storage.removeItem(`${this.prefix}state:${id}`);
  }

  // Usuwa kopie, które są w bazie i nie są potrzebne.
  removeUnused(isSigningOut = false): void {
    const kept = isSigningOut ? [] : [this.currentId, this.previousId];
    for (const id of this.ids()) {
      if (!kept.includes(id) && !this.read(id)?.isPending) {
        this.storage.removeItem(`${this.prefix}match:${id}`);
        this.storage.removeItem(`${this.prefix}state:${id}`);
      }
    }
    // Po wylogowaniu nie wskazujemy na mecze, których już tu nie ma.
    if (isSigningOut) {
      for (const name of ['current', 'previous'] as const) {
        const id = this.get(name);
        if (id && this.get(`match:${id}`) === null) {
          this.storage.removeItem(this.prefix + name);
        }
      }
    }
  }

  readMatch(id: Id | null): Match | null {
    const text = id && this.get(`match:${id}`);
    const result = text ? readMatch(text) : null;
    return result?.kind === 'match' ? result.match : null;
  }
}
