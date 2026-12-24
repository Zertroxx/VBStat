// Drużyny, przynależność zawodników i skład meczowy (KONCEPCJA, punkt 4.2).
import type { Match, MatchPlayer, TeamData } from '../types';
import type { Id } from '../utils/ids';

// Daty w zapisie "2026-12-24" można porównywać jak zwykły tekst.
function includesDay(from: string | null, to: string | null, day: string): boolean {
  return (from === null || from <= day) && (to === null || day <= to);
}

// Zawodnicy drużyny w dniu meczu, z numerami z tego dnia. Bez daty nie da się
// sprawdzić okresu, więc zwraca wszystkich z ich najnowszymi numerami.
export function teamPlayers(
  data: TeamData,
  teamId: Id,
  day: string | null,
  fromArchive = false // true: tylko zarchiwizowani zawodnicy
): Omit<MatchPlayer, 'isActive'>[] {
  return data.players.flatMap(({ id, name, isArchived }) => {
    const membership = data.memberships
      .filter(
        (item) =>
          item.teamId === teamId &&
          item.playerId === id &&
          (day === null || includesDay(item.from, item.to, day))
      )
      .toSorted((a, b) => (a.from ?? '').localeCompare(b.from ?? ''))
      .at(-1);
    return membership && isArchived === fromArchive ? [{ id, name, number: membership.number }] : [];
  });
}

// Lista do wyboru składu: zawodnicy drużyny i ci, którzy są już w meczu, np.
// wczytanym z pliku. Dla nich ważne są nazwa i numer zapisane w meczu.
export function rosterChoices(match: Match, data: TeamData): MatchPlayer[] {
  const available = teamPlayers(data, match.team.id, match.date);
  return [
    ...available.map(
      (player) =>
        match.players.find(({ id }) => id === player.id) ?? { ...player, isActive: false }
    ),
    ...match.players.filter(({ id }) => !available.some((player) => player.id === id)),
  ];
}

// Dodaje zawodnika do składu lub go z niego usuwa. Jeśli wskazują na niego
// zdarzenia, zostaje w meczu jako nieaktywny, żeby historia znała jego nazwisko.
export function togglePlayer(match: Match, player: MatchPlayer): Match {
  const current = match.players.find(({ id }) => id === player.id);
  if (!current) {
    return { ...match, players: [...match.players, { ...player, isActive: true }] };
  }
  const isRemoved = current.isActive && !isPlayerUsed(match.sets, player.id);
  return {
    ...match,
    players: isRemoved
      ? match.players.filter((item) => item !== current)
      : match.players.map((item) =>
          item === current ? { ...item, isActive: !item.isActive } : item
        ),
  };
}

// Czy ID występuje gdziekolwiek w setach, także w krokach cofania. Stałe ID
// jest unikalne, więc wystarczy poszukać go w tekście.
export function isPlayerUsed(sets: unknown, playerId: Id): boolean {
  return JSON.stringify(sets).includes(playerId);
}
