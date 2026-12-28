import { useContext, useState } from 'react';
import { gameSystems } from '../data/gameSystems';
import type { GameSystem } from '../data/gameSystems';
import {
  COURT_ORDER,
  findConfigProblem,
  liberoZones,
  oppositeZone,
  OPPOSITE_ZONES,
} from '../domain/lineup';
import { ROTATIONS } from '../domain/rotation';
import type { Lineup, MatchPlayer, Rotation, SetConfig, TeamSide } from '../types';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';
import GameSystemPicker from './GameSystemPicker';
import OppositeSidePicker from './OppositeSidePicker';

interface SetSetupProps {
  config: SetConfig | null;
  matchSystem: GameSystem; // z danych meczu, dopóki w secie nie wybrano innego
  matchRunsRight: boolean; // tak samo
  earlierSets: { number: number; config: SetConfig }[]; // do przepisania
  players: MatchPlayer[]; // skład meczowy
  onSave: (config: SetConfig) => void;
  onCancel: (() => void) | null; // null: konfiguracja jest obowiązkowa
}

const ZONE_NAMES: Record<Rotation, string> = {
  1: 'prawa tylna',
  2: 'prawa przednia',
  3: 'środkowa przednia',
  4: 'lewa przednia',
  5: 'lewa tylna',
  6: 'środkowa tylna',
};

type DraftLineup = Partial<Record<Rotation, Id>>;

// Indeks pary stref, którą zmienia libero w zapisanej konfiguracji.
function findPair(config: SetConfig | null): number | null {
  const { lineup, libero } = config ?? {};
  if (!lineup || !libero || config?.gameSystem !== 'full_5_1') {
    return null;
  }
  return OPPOSITE_ZONES.findIndex(([zone]) => libero.replaces.includes(lineup[zone]));
}

// Konfiguracja początkowa seta: system gry, rotacja, kto zagrywa, szóstka i libero.
function SetSetup({
  config,
  matchSystem,
  matchRunsRight,
  earlierSets,
  players,
  onSave,
  onCancel,
}: SetSetupProps) {
  const playerName = useContext(PlayerNamesContext);
  const [chosenSystem, setChosenSystem] = useState(config?.gameSystem ?? null);
  const [chosenRunsRight, setChosenRunsRight] = useState(
    config ? (config.oppositeRunsRight ?? false) : null
  );
  const [startRotation, setStartRotation] = useState(config?.startRotation ?? null);
  const [firstServe, setFirstServe] = useState<TeamSide | null>(config?.firstServe ?? null);
  const [lineup, setLineup] = useState<DraftLineup>(config?.lineup ?? {});
  const [liberoId, setLiberoId] = useState(config?.libero?.playerId ?? null);
  const [liberoPair, setLiberoPair] = useState(() => findPair(config));

  const gameSystem = chosenSystem ?? matchSystem;
  const runsRight = chosenRunsRight ?? matchRunsRight;
  const isSimplified = gameSystem === 'simplified_5_1';
  const filledZones = ROTATIONS.filter((zone) => lineup[zone] !== undefined);
  const isLineupComplete = filledZones.length === 6;
  const usedPlayers = Object.values(lineup);

  // Numer rotacji to strefa rozgrywającego, więc wiadomo, kto powinien nim być.
  const setterId =
    isLineupComplete && startRotation !== null ? lineup[startRotation] : undefined;

  // System uproszczony: libero wskazujemy w szóstce, a środkowy stoi naprzeciwko.
  const possibleLiberoZones =
    isSimplified && isLineupComplete && startRotation !== null
      ? liberoZones(startRotation)
      : [];
  const liberoZone = possibleLiberoZones.find((zone) => lineup[zone] === liberoId);

  // W każdym systemie libero znaczy co innego, więc trzeba wskazać go od nowa.
  function chooseSystem(next: GameSystem) {
    setChosenSystem(next);
    if (next !== gameSystem) {
      setLiberoId(null);
      setLiberoPair(null);
    }
  }

  function chooseZone(zone: Rotation, value: string) {
    setLineup((current) => {
      const next = { ...current };
      if (value === '') {
        delete next[zone];
      } else {
        next[zone] = value as Id;
      }
      return next;
    });
  }

  function copyConfig(source: SetConfig) {
    setChosenSystem(source.gameSystem);
    setChosenRunsRight(source.oppositeRunsRight ?? false);
    setStartRotation(source.startRotation);
    setLineup(source.lineup ?? {});
    setLiberoId(source.libero?.playerId ?? null);
    setLiberoPair(findPair(source));
  }

  // Sprawdza formularz. Zwraca gotową konfigurację albo opis, czego brakuje.
  function buildConfig(): SetConfig | string {
    if (startRotation === null) {
      return 'Wybierz rotację początkową.';
    }
    if (firstServe === null) {
      return 'Wybierz, czy zaczynamy zagrywką, czy przyjęciem.';
    }
    if (filledZones.length > 0 && !isLineupComplete) {
      return `Uzupełnij wszystkie strefy (${filledZones.length} z 6) albo wyczyść ustawienie.`;
    }

    const fullLineup = isLineupComplete ? (lineup as Lineup) : null;
    if (isSimplified) {
      const simplified: SetConfig = {
        gameSystem,
        startRotation,
        firstServe,
        lineup: fullLineup,
        libero:
          fullLineup && liberoZone !== undefined
            ? {
                playerId: fullLineup[liberoZone],
                replaces: [fullLineup[oppositeZone(liberoZone)]],
              }
            : null,
        ...(runsRight && { oppositeRunsRight: true }),
      };
      return findConfigProblem(simplified) ?? simplified;
    }
    if (liberoId !== null && fullLineup && liberoPair === null) {
      return 'Wskaż dwóch zawodników, których zmienia libero.';
    }

    const pair = liberoPair === null ? null : OPPOSITE_ZONES[liberoPair];
    const result: SetConfig = {
      gameSystem,
      startRotation,
      firstServe,
      lineup: fullLineup,
      libero:
        liberoId !== null && fullLineup && pair
          ? { playerId: liberoId, replaces: [fullLineup[pair[0]], fullLineup[pair[1]]] }
          : null,
      ...(runsRight && { oppositeRunsRight: true }),
    };
    return findConfigProblem(result) ?? result;
  }

  const result = buildConfig();
  const problem = typeof result === 'string' ? result : null;

  return (
    <div className="set-form">
      {earlierSets.length > 0 && (
        <div className="copy-config" role="group" aria-labelledby="copy-config-label">
          <span id="copy-config-label">Przepisz system, rotację i ustawienie z:</span>
          {earlierSets.map((set) => (
            <button
              key={set.number}
              className="secondary-button"
              onClick={() => copyConfig(set.config)}
            >
              Set {set.number} · P{set.config.startRotation}
            </button>
          ))}
        </div>
      )}

      <div className="set-form-columns">
        <div>
          <h3>System gry</h3>
          <GameSystemPicker value={gameSystem} onChange={chooseSystem} />
          {gameSystem !== matchSystem && (
            <p className="system-hint">
              Inny niż w danych meczu ({gameSystems.find(({ id }) => id === matchSystem)?.label}).
            </p>
          )}

          <h3>Atakujący przy przyjęciu w P1</h3>
          <OppositeSidePicker value={runsRight} onChange={setChosenRunsRight} />

          <h3>Rotacja początkowa</h3>
          <div className="choice-grid rotation-choices">
            {ROTATIONS.map((rotation) => (
              <button
                key={rotation}
                className={`choice-button ${startRotation === rotation ? 'selected' : ''}`}
                aria-pressed={startRotation === rotation}
                onClick={() => setStartRotation(rotation)}
              >
                P{rotation}
              </button>
            ))}
          </div>

          <h3>Pierwsza akcja</h3>
          <div className="choice-grid">
            <button
              className={`choice-button ${firstServe === 'us' ? 'selected' : ''}`}
              aria-pressed={firstServe === 'us'}
              onClick={() => setFirstServe('us')}
            >
              Nasza zagrywka
            </button>
            <button
              className={`choice-button ${firstServe === 'opponent' ? 'selected' : ''}`}
              aria-pressed={firstServe === 'opponent'}
              onClick={() => setFirstServe('opponent')}
            >
              Przyjęcie
            </button>
          </div>
        </div>

        <div>
          <h3>Ustawienie na początku seta (opcjonalne)</h3>
          <p className="net-label">siatka</p>
          <div className="zone-grid">
            {COURT_ORDER.map((zone) => (
              <label key={zone} className="zone-field">
                <span>
                  <strong>P{zone}</strong> {ZONE_NAMES[zone]}
                </span>
                <select
                  aria-label={`Zawodnik w strefie P${zone}`}
                  value={lineup[zone] ?? ''}
                  onChange={(e) => chooseZone(zone, e.target.value)}
                >
                  <option value="">wybierz</option>
                  {players.map((player) => (
                    <option
                      key={player.id}
                      value={player.id}
                      disabled={
                        lineup[zone] !== player.id &&
                        (usedPlayers.includes(player.id) || (!isSimplified && liberoId === player.id))
                      }
                    >
                      {player.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          {setterId !== undefined && (
            <p className="setter-hint">
              Rozgrywający: <strong>{playerName(setterId)}</strong> (P{startRotation}). Jeśli
              to nie on rozgrywa, popraw rotację albo ustawienie.
            </p>
          )}

          {isSimplified ? (
            isLineupComplete && (
              <>
                <h3>Kto jest libero?</h3>
                {startRotation === null ? (
                  <p className="system-hint">Najpierw wybierz rotację początkową.</p>
                ) : (
                  <div className="choice-grid" role="group" aria-label="Kto jest libero?">
                    {possibleLiberoZones.map((zone) => (
                      <button
                        key={zone}
                        className={`choice-button ${zone === liberoZone ? 'selected' : ''}`}
                        aria-pressed={zone === liberoZone}
                        onClick={() => setLiberoId(lineup[zone]!)}
                      >
                        P{zone} {playerName(lineup[zone]!)}
                      </button>
                    ))}
                  </div>
                )}
                {liberoZone !== undefined && (
                  <p className="setter-hint">
                    Środkowy: <strong>{playerName(lineup[oppositeZone(liberoZone)]!)}</strong> (P
                    {oppositeZone(liberoZone)}), bo stoi naprzeciwko libero.
                  </p>
                )}
              </>
            )
          ) : (
            <div className="zone-grid libero-fields">
              <label className="zone-field">
                <span>
                  <strong>Libero</strong>
                </span>
                <select
                  aria-label="Libero"
                  value={liberoId ?? ''}
                  disabled={!isLineupComplete}
                  onChange={(e) =>
                    setLiberoId(e.target.value === '' ? null : (e.target.value as Id))
                  }
                >
                  <option value="">bez libero</option>
                  {players
                    .filter((player) => !usedPlayers.includes(player.id))
                    .map((player) => (
                      <option key={player.id} value={player.id}>
                        {player.name}
                      </option>
                    ))}
                </select>
              </label>

              {isLineupComplete && liberoId !== null && (
                <label className="zone-field libero-pair">
                  <span>
                    <strong>Zmienia środkowych</strong>
                  </span>
                  <select
                    aria-label="Zawodnicy zmieniani przez libero"
                    value={liberoPair ?? ''}
                    onChange={(e) =>
                      setLiberoPair(e.target.value === '' ? null : Number(e.target.value))
                    }
                  >
                    <option value="">wybierz parę</option>
                    {OPPOSITE_ZONES.map(([a, b], index) => (
                      <option key={a} value={index}>
                        P{a} i P{b}: {playerName(lineup[a]!)}, {playerName(lineup[b]!)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {filledZones.length > 0 && (
            <button
              className="link-button"
              onClick={() => {
                setLineup({});
                setLiberoId(null);
                setLiberoPair(null);
              }}
            >
              Wyczyść ustawienie
            </button>
          )}
        </div>
      </div>

      <div className="set-form-footer">
        <button
          className="register-button"
          disabled={problem !== null}
          onClick={() => typeof result !== 'string' && onSave(result)}
        >
          Zapisz konfigurację
        </button>
        {onCancel && (
          <button className="cancel-button" onClick={onCancel}>
            Anuluj
          </button>
        )}
        {problem && <p className="section-description">{problem}</p>}
      </div>
    </div>
  );
}

export default SetSetup;
