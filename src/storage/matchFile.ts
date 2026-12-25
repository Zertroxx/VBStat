// Mecz w pliku: przenoszenie między komputerami i kopia zapasowa.
// Plik zawiera skład, sety, historię i linki do nagrań, ale nie filmy.
import type { Match } from '../types';
import { formatDate } from '../utils/eventDisplay';
import { readMatch, serializeMatch } from './matchFormat';

// Zapis meczu jest mały. Większy plik to pomyłka, np. film, a jego wczytanie
// mogłoby zawiesić stronę.
const MAX_FILE_SIZE = 20 * 1024 * 1024;

const twoDigits = (value: number) => String(value).padStart(2, '0');

// Np. "vbstat-mecz-2026-12-24-1805.json". Czas odróżnia kolejne kopie.
export function fileName(date: Date, name = 'mecz'): string {
  const day = [date.getFullYear(), twoDigits(date.getMonth() + 1), twoDigits(date.getDate())];
  return `vbstat-${name}-${day.join('-')}-${twoDigits(date.getHours())}${twoDigits(date.getMinutes())}.json`;
}

// Zapisuje mecz na dysku tak jak każdy pobrany plik.
export function exportMatch(match: Match, name?: string) {
  const now = new Date();
  downloadFile(fileName(now, name), serializeMatch(match, { exportedAt: now.toISOString() }));
}

export function downloadFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Przeglądarka musi zdążyć rozpocząć pobieranie.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export type MatchFileResult =
  | { match: Match; skipped: number; exportedAt: string | null }
  | { problem: string };

function readExportDate(text: string): string | null {
  const { exportedAt } = JSON.parse(text) as { exportedAt?: unknown };
  const date = typeof exportedAt === 'string' ? new Date(exportedAt) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })
    : null;
}

// Odczytuje plik, ale niczego jeszcze nie zmienia w aplikacji.
export async function readMatchFile(file: File): Promise<MatchFileResult> {
  const notMatch = `Plik „${file.name}” nie zawiera meczu z VBStat albo jest uszkodzony.`;
  if (file.size > MAX_FILE_SIZE) {
    return { problem: notMatch };
  }

  let text: string;
  try {
    text = await file.text();
  } catch {
    return { problem: `Nie udało się odczytać pliku „${file.name}”. Sprawdź, czy dysk jest podłączony.` };
  }

  const result = readMatch(text);
  switch (result.kind) {
    case 'unreadable':
      return { problem: notMatch };
    case 'newer':
      return {
        problem: `Plik „${file.name}” pochodzi z nowszej wersji aplikacji. Odśwież stronę i spróbuj ponownie.`,
      };
    case 'match':
      return {
        match: result.match,
        skipped: result.skipped,
        exportedAt: readExportDate(text),
      };
  }
}

// Np. "Moja drużyna – AZS, 24.12.2026".
export function matchTitle({ team, opponent, date }: Pick<Match, 'team' | 'opponent' | 'date'>): string {
  return `${opponent ? `${team.name} – ${opponent}` : team.name}, ${date ? formatDate(date) : 'bez daty'}`;
}

// Krótki opis do potwierdzenia, np. "sety: 3, zdarzenia: 214".
export function describeMatch(match: Match): string {
  const eventCount = match.sets
    .flatMap((set) => set.timeline)
    .filter((entry) => entry.kind === 'event' || entry.kind === 'opponent').length;
  return `sety: ${match.sets.length}, zdarzenia: ${eventCount}`;
}
