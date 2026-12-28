// Kopia zapasowa całej bazy w pliku. Zawiera nazwy zawodników, więc nie wolno
// wysyłać jej do repozytorium.
import { BACKUP_VERSION } from '../database/remoteBackup';
import type { Backup } from '../database/remoteBackup';
import { downloadFile, fileName } from './matchFile';
import { readMatch } from './matchFormat';

export const LAST_BACKUP_KEY = 'vbstat:last-backup';

// Kopia 100 meczów ma ok. 17 MB. Większy plik to pomyłka, np. film.
const MAX_FILE_SIZE = 200 * 1024 * 1024;

export function downloadBackup(backup: Backup) {
  const now = new Date();
  downloadFile(fileName(now, 'kopia'), JSON.stringify(backup));
  try {
    localStorage.setItem(LAST_BACKUP_KEY, now.toISOString());
  } catch {
    // Zabraknie tylko daty ostatniej kopii.
  }
}

// Kiedy ostatnio pobrano kopię w tej przeglądarce.
export function readLastBackup(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

export type BackupProblem = 'unreadable' | 'singleMatch' | 'newer';

const PARTS = ['teams', 'players', 'memberships', 'matches', 'statisticians'] as const;

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Sprawdza plik, ale niczego jeszcze nie wysyła do bazy.
export async function readBackupFile(file: File): Promise<Backup | BackupProblem> {
  if (file.size > MAX_FILE_SIZE) {
    return 'unreadable';
  }
  const data = parse(await file.text().catch(() => '')) as (Partial<Backup> & { match?: unknown }) | null;
  if (data === null || typeof data !== 'object') {
    return 'unreadable';
  }
  if (data.kind !== 'vbstat-backup') {
    return data.match && 'formatVersion' in data ? 'singleMatch' : 'unreadable';
  }
  if (typeof data.backupVersion === 'number' && data.backupVersion > BACKUP_VERSION) {
    return 'newer';
  }
  const isComplete =
    data.backupVersion === BACKUP_VERSION &&
    typeof data.exportedAt === 'string' &&
    [...PARTS.map((part) => data[part]), data.competitions ?? []].every((value) => {
      const items: unknown = value;
      return Array.isArray(items) && items.every((item) => typeof item === 'object' && item !== null);
    });
  if (!isComplete) {
    return 'unreadable';
  }
  const backup = data as Backup;
  const results = backup.matches.map(({ document }) => readMatch(JSON.stringify(document) ?? ''));
  if (results.some(({ kind }) => kind === 'newer')) {
    return 'newer';
  }
  return results.every((result) => result.kind === 'match' && result.skipped === 0)
    ? backup
    : 'unreadable';
}
