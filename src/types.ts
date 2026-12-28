// Wspólne typy używane w kilku plikach aplikacji.
// Zapisujemy tylko to, co wprowadził użytkownik. Rotacja, wynik i ustawienie na
// boisku są zawsze wyliczane z tych danych w domain/replay.ts.
import type { ActionId, AttackTypeId } from './data/mockData';
import type { GameSystem } from './data/gameSystems';
import type { PlayerRole } from './data/roles';
import type { Id } from './utils/ids';

// Numer rotacji, a zarazem numer strefy boiska (P1–P6).
export type Rotation = 1 | 2 | 3 | 4 | 5 | 6;

export type TeamSide = 'us' | 'opponent';

export interface Score {
  us: number;
  opponent: number;
}

// --- Konfiguracja początkowa seta ---

// Kto stoi w której strefie: numer strefy → ID zawodnika.
export type Lineup = Record<Rotation, Id>;

// System pełny: libero spoza szóstki i dwóch zawodników (zwykle środkowych), których
// zmienia w drugiej linii. Uproszczony: libero z szóstki i jeden środkowy, z którym
// się zamienia. W obu ci zawodnicy stoją naprzeciwko siebie.
export interface LiberoSetup {
  playerId: Id;
  replaces: Id[];
}

export interface SetConfig {
  gameSystem: GameSystem; // system tego seta, niezależny od późniejszych zmian w meczu
  startRotation: Rotation;
  firstServe: TeamSide; // 'us': zaczynamy zagrywką, 'opponent': przyjęciem
  lineup: Lineup | null; // null: ustawienia nie podano
  libero: LiberoSetup | null;
  oppositeRunsRight?: boolean; // jak w Match, ale dla tego seta
}

// --- Nagrania ---

// Skąd pochodzi nagranie. Dla pliku z dysku nie zapisujemy ścieżki ani samego
// pliku: użytkownik wskazuje go w aplikacji na komputerze, na którym pracuje.
export type RecordingSource = { kind: 'youtube'; videoId: string } | { kind: 'local' };

export interface Recording {
  id: string; // stałe, także po zmianie nazwy i przeniesieniu na inny komputer
  name: string;
  source: RecordingSource;
  isRemoved: boolean; // usunięte z listy, ale wskazują na nie wydarzenia
}

// Moment w nagraniu. Czas i nagranie są zawsze razem: sam czas nic nie znaczy.
export interface VideoMark {
  recordingId: string;
  seconds: number; // z dokładnością do 0,1 s
}

// --- Historia seta: wpisy od najstarszego do najnowszego ---

// Pojedyncze zdarzenie, np. przyjęcie lub atak konkretnego zawodnika.
// Przechowuje same ID; nazwy do wyświetlenia daje utils/eventDisplay.ts.
export interface VolleyballEvent {
  kind: 'event';
  id: Id;
  video: VideoMark | null; // null: zapisano bez nagrania
  playerId: Id | 'team';
  actionId: ActionId;
  resultId: string;
  // Rodzaj ataku wybrany ręcznie. null: rodzaj automatyczny, wyliczany
  // w domain/replay.ts, albo zdarzenie, które nie jest atakiem.
  attackTypeId: AttackTypeId | null;
  // Strefa ataku wybrana ręcznie. Bez niej: automatyczna (domain/attackZone.ts).
  attackZone?: Rotation;
  // To samo dla przyjęcia (domain/receptionZone.ts).
  receptionZone?: Rotation;
  isFavorite: boolean;
}

// Uproszczone zdarzenie: punkt lub błąd przeciwnika, bez zawodnika i szczegółów.
export type OpponentEventType = 'opponent_point' | 'opponent_error';

export interface OpponentEvent {
  kind: 'opponent';
  id: Id;
  video: VideoMark | null;
  type: OpponentEventType;
  isFavorite: boolean;
}

// Ręczna korekta rotacji, czyli punkt kontrolny (KONCEPCJA, punkt 9.5).
export interface RotationCorrection {
  kind: 'rotation';
  id: Id;
  rotation: Rotation; // rotacja ustawiona przez użytkownika
  eventId: Id | null; // zdarzenie, którego dotyczy; null: początek seta
  lastServerId: Id | null; // ostatni zagrywający znany w chwili korekty
}

// Ręczna korekta wyniku o jeden punkt.
export interface ScoreCorrection {
  kind: 'score';
  id: Id;
  team: TeamSide;
  delta: 1 | -1;
}

// Zmiana zawodnika. Działa od swojego miejsca w historii: wchodzący przejmuje
// miejsce schodzącego w ustawieniu i jego kolej zagrywki (KONCEPCJA, punkt 9.11).
export interface Substitution {
  kind: 'substitution';
  id: Id;
  outId: Id;
  inId: Id;
  role: PlayerRole | null; // rola wchodzącego; null: bez roli
}

export type GameEvent = VolleyballEvent | OpponentEvent;
export type TimelineEntry = GameEvent | RotationCorrection | ScoreCorrection | Substitution;

// --- Drużyny i zawodnicy (KONCEPCJA, punkt 4.2) ---

export interface Team {
  id: Id;
  name: string;
  isArchived: boolean;
}

export interface Player {
  id: Id;
  name: string;
  isArchived: boolean;
}

// Okres, w którym zawodnik należy do drużyny. Może mieć ich kilka.
export interface Membership {
  playerId: Id;
  teamId: Id;
  number: number; // na koszulce w tej drużynie
  from: string | null; // "2026-12-24"; null: początek nieznany
  to: string | null; // ostatni dzień; null: nadal w drużynie
}

export interface TeamData {
  teams: Team[];
  players: Player[];
  memberships: Membership[];
}

// Zawodnik w składzie meczowym. Nazwa i numer to kopia z chwili meczu, więc
// późniejsza zmiana danych zawodnika ich nie zmienia. Statystyki łączy ID.
export interface MatchPlayer {
  id: Id; // ID zawodnika
  name: string;
  number: number;
  isActive: boolean; // false: poza składem, ale wskazują na niego dane meczu
}

// --- Set i mecz ---

export type SetStatus = 'in_progress' | 'finished';

// Część seta, którą zmieniają operacje użytkownika i którą można cofnąć.
export interface SetState {
  config: SetConfig | null; // null: jeszcze nie podano
  status: SetStatus;
  officialScore: Score | null; // rzeczywisty wynik wpisany przez użytkownika
  timeline: TimelineEntry[];
}

// Jak wrócić do stanu sprzed operacji: poprzednie pola oraz fragment historii
// do przywrócenia (usuń `added` wpisów od pozycji `start`, wstaw `removed`).
export interface UndoStep {
  label: string;
  config: SetConfig | null;
  status: SetStatus;
  officialScore: Score | null;
  timeline: { start: number; added: number; removed: TimelineEntry[] };
}

// Nagrania i role są poza SetState, więc cofanie operacji ich nie zmienia.
export interface MatchSet extends SetState {
  id: Id;
  number: number;
  recordings: Recording[];
  // Role wybrane ręcznie, inne niż wyliczone w domain/roles.ts. null: bez roli.
  roles: Record<Id, PlayerRole | null>;
  undo: UndoStep[]; // ostatnia operacja na końcu
}

// Liga albo turniej. Nazwa z chwili wyboru, jak przy drużynie.
export interface MatchCompetition {
  id: Id;
  name: string;
}

export interface Competition extends MatchCompetition {
  teamId: Id;
  isFinished: boolean; // nie podpowiada się przy meczu
}

export interface Match {
  id: Id;
  rulesVersion: number; // wersja katalogu i punktacji (domain/scoring.ts)
  team: { id: Id; name: string }; // nasza drużyna; nazwa z chwili meczu
  date: string | null; // "2026-12-24"; null: nieuzupełniona
  opponent: string | null;
  competition: MatchCompetition | null; // null: bez rozgrywek
  gameSystem: GameSystem; // podpowiedź dla setów, które dopiero skonfigurujemy
  // Rozgrywający w strefie 1 i przyjmujemy: atakujący od razu przebiega na prawą.
  // Bez tego atakuje z lewej aż do przejścia. Też podpowiedź dla nowych setów.
  oppositeRunsRight?: boolean;
  players: MatchPlayer[];
  sets: MatchSet[];
  currentSetId: Id;
  // Zamknięty przyciskiem „Zakończ mecz”. Bez tego pola mecz jest w toku.
  isFinished?: boolean;
}

// Wybór w panelu: ID zawodnika, cała drużyna albo nic.
export type SelectedPlayer = Id | 'team' | null;
