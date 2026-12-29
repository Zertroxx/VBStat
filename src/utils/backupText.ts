// Opis kopii zapasowej: co zostanie dodane i czym różni się od bazy.
import type { Backup, BackupMatch, BackupPeriod, BackupPlayer, BackupTeam, RestorePlan } from '../database/remoteBackup';
import { describeMatch, matchTitle } from '../storage/matchFile';
import { readMatch } from '../storage/matchFormat';
import { describeMoment } from './matchText';
import { formatPeriod } from './teamText';

type PartName = keyof RestorePlan;

export const PART_NAMES: Record<PartName, string> = {
  teams: 'Drużyny',
  competitions: 'Rozgrywki',
  players: 'Zawodnicy',
  memberships: 'Okresy gry w drużynach',
  matches: 'Mecze',
  statisticians: 'Statystycy przypisani do drużyn',
};
export const PARTS = Object.keys(PART_NAMES) as PartName[];

export function describeLastBackup(moment: string | null): string {
  return moment
    ? `Ostatnia kopia z tej przeglądarki: ${describeMoment(moment)}`
    : 'W tej przeglądarce nie pobrano jeszcze kopii.';
}

const DAY = 24 * 60 * 60 * 1000;
const REMINDER_DAYS = 7;

// Czy ostatnia kopia jest na tyle stara, że trzeba sprawdzić, co się od niej zmieniło.
export function isBackupDue(lastBackup: string | null, now: Date): boolean {
  const last = Date.parse(lastBackup ?? '');
  return Number.isNaN(last) || now.getTime() - last > REMINDER_DAYS * DAY;
}

// Przypomnienie w menu. null: nie ma o czym przypominać. changes: daty zmian
// meczów w bazie.
export function backupReminder(lastBackup: string | null, changes: string[], now: Date): string | null {
  if (!isBackupDue(lastBackup, now)) {
    return null;
  }
  const last = Date.parse(lastBackup ?? '');
  const hasBackup = !Number.isNaN(last);
  const count = hasBackup ? changes.filter((moment) => Date.parse(moment) > last).length : changes.length;
  if (count === 0) {
    return null;
  }
  const matches = countPart(count, 'matches');
  if (!hasBackup) {
    const verb = matches.endsWith('mecze') ? 'są' : 'jest';
    return `W tej przeglądarce nie pobrano jeszcze kopii zapasowej, a w bazie ${verb} ${matches}.`;
  }
  const days = Math.floor((now.getTime() - last) / DAY);
  return `Od ${days} dni nie było kopii zapasowej z tej przeglądarki, a od tego czasu zmieniono ${matches}.`;
}

export interface BackupLine {
  key: string;
  title: string;
  details: string[];
}

// Odmiana po liczbie: 1, 2–4, 5 i więcej.
const ACCUSATIVE: Record<PartName, [string, string, string]> = {
  teams: ['drużynę', 'drużyny', 'drużyn'],
  competitions: ['rozgrywki', 'rozgrywki', 'rozgrywek'],
  players: ['zawodnika', 'zawodników', 'zawodników'],
  memberships: ['okres gry', 'okresy gry', 'okresów gry'],
  matches: ['mecz', 'mecze', 'meczów'],
  statisticians: ['przypisanie statystyka', 'przypisania statystyków', 'przypisań statystyków'],
};

export function countPart(count: number, part: PartName): string {
  const isFew = count % 10 >= 2 && count % 10 <= 4 && !(count % 100 >= 12 && count % 100 <= 14);
  return `${count} ${ACCUSATIVE[part][count === 1 ? 0 : isFew ? 1 : 2]}`;
}

export const countAdded = (plan: RestorePlan) =>
  PARTS.reduce((sum, part) => sum + plan[part].added.length, 0);

// Np. "1 zawodnika, 1 okres gry i 1 mecz".
export function describeAdded(plan: RestorePlan): string {
  const texts = PARTS.filter((part) => plan[part].added.length > 0).map((part) =>
    countPart(plan[part].added.length, part)
  );
  return texts.length > 1 ? `${texts.slice(0, -1).join(', ')} i ${texts.at(-1)}` : (texts[0] ?? '');
}

const find = <T extends { id: string }>(items: T[], id: string) => items.find((item) => item.id === id);

function describeNamed(item: BackupTeam | BackupPlayer): string {
  const states = [
    item.is_archived && 'w archiwum',
    'is_hidden' in item && item.is_hidden && 'ukryty przed oglądającymi',
  ].filter(Boolean);
  return [item.name, ...states].join(', ');
}

function matchTexts({ document, updated_at, is_shared }: BackupMatch) {
  const result = readMatch(JSON.stringify(document));
  return result.kind === 'match'
    ? {
        title: matchTitle(result.match),
        size: describeMatch(result.match),
        version: `zmiana ${describeMoment(updated_at)}, ${describeMatch(result.match)}${is_shared ? ', udostępniony' : ''}`,
      }
    : { title: 'nie da się odczytać', size: '', version: 'nie da się odczytać' };
}

// Nazwy bierze z pliku, a gdy ich tam nie ma, z bazy.
function describer(backup: Backup, current: Backup | null) {
  const nameOf = (part: 'teams' | 'players', id: string) =>
    (find<BackupTeam>(backup[part], id) ?? find<BackupTeam>(current?.[part] ?? [], id))?.name ??
    'nieznana nazwa';
  const period = ({ team_id, number, starts_on, ends_on }: BackupPeriod) =>
    `${nameOf('teams', team_id)}, nr ${number}, ${formatPeriod({ from: starts_on, to: ends_on })}`;
  return { nameOf, period };
}

export function addedLines(backup: Backup, plan: RestorePlan): BackupLine[] {
  const { nameOf, period } = describer(backup, null);
  const periods = backup.memberships.filter(({ id }) => plan.memberships.added.includes(id));
  const newPlayers = plan.players.added;
  return [
    ...plan.teams.added.map((id) => ({
      key: id, title: `Drużyna: ${nameOf('teams', id)}`, details: [],
    })),
    ...(backup.competitions ?? [])
      .filter(({ id }) => plan.competitions.added.includes(id))
      .map(({ id, name, team_id }) => ({
        key: id, title: `Rozgrywki: ${name}`, details: [nameOf('teams', team_id)],
      })),
    ...newPlayers.map((id) => ({
      key: id,
      title: `Zawodnik: ${nameOf('players', id)}`,
      details: periods.filter(({ player_id }) => player_id === id).map(period),
    })),
    ...periods
      .filter(({ player_id }) => !newPlayers.includes(player_id))
      .map((item) => ({
        key: item.id, title: `Okres gry: ${nameOf('players', item.player_id)}`, details: [period(item)],
      })),
    ...backup.matches
      .filter(({ id }) => plan.matches.added.includes(id))
      .map((match) => {
        const { title, size } = matchTexts(match);
        return { key: match.id, title: `Mecz: ${title}`, details: [size] };
      }),
    ...plan.statisticians.added.map(({ user_id, team_id }) => ({
      key: `${user_id}:${team_id}`, title: `Statystyk drużyny ${nameOf('teams', team_id)}`, details: [],
    })),
  ];
}

// current: obecna zawartość bazy, do porównania. source: skąd są nowe dane.
export function differentLines(
  backup: Backup,
  plan: RestorePlan,
  current: Backup,
  source = 'w pliku'
): BackupLine[] {
  const { nameOf, period } = describer(backup, current);
  const compare = (key: string, title: string, inFile: string, inDatabase: string) => ({
    key, title, details: [`${source}: ${inFile}`, `w bazie: ${inDatabase}`],
  });
  const named = (part: 'teams' | 'players', label: string) =>
    plan[part].different.map((id) =>
      compare(
        id,
        `${label}: ${nameOf(part, id)}`,
        describeNamed(find<BackupTeam>(backup[part], id)!),
        describeNamed(find<BackupTeam>(current[part], id)!)
      )
    );
  return [
    ...named('teams', 'Drużyna'),
    ...(backup.competitions ?? [])
      .filter(({ id }) => plan.competitions.different.includes(id))
      .map((item) => {
        const state = ({ name, is_finished }: { name: string; is_finished: boolean }) =>
          is_finished ? `${name}, zakończone` : name;
        const saved = find(current.competitions ?? [], item.id);
        return compare(item.id, `Rozgrywki: ${item.name}`, state(item), saved ? state(saved) : 'brak');
      }),
    ...named('players', 'Zawodnik'),
    ...backup.memberships
      .filter(({ id }) => plan.memberships.different.includes(id))
      .map((item) => {
        // Ten sam okres po zmianie, a gdy go usunięto, okresy tej osoby w drużynie.
        const same = find(current.memberships, item.id);
        const saved = same
          ? [same]
          : current.memberships.filter(
              ({ player_id, team_id }) => player_id === item.player_id && team_id === item.team_id
            );
        return compare(
          item.id, `Okres gry: ${nameOf('players', item.player_id)}`, period(item), saved.map(period).join('; ')
        );
      }),
    ...backup.matches
      .filter(({ id }) => plan.matches.different.includes(id))
      .map((match) => {
        const inFile = matchTexts(match);
        const inDatabase = matchTexts(find(current.matches, match.id)!);
        return compare(match.id, `Mecz: ${inFile.title}`, inFile.version, inDatabase.version);
      }),
  ];
}
