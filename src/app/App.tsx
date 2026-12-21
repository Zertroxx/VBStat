
import { useState } from 'react';
import { actionTypes, roster } from '../data/mockData';
import type { ActionType } from '../data/mockData';
import '../styles/App.css';

interface VolleyballEvent {
  id: number;
  time: string;
  player: string;
  action: string;
  result: string;
  detail: string | null;
  isFavorite: boolean;
}

interface ActionGroup {
  id: number;
  events: VolleyballEvent[];
}

function App() {
  const [activePlayers, setActivePlayers] = useState<number[]>(
    roster.slice(0, 8).map((player) => player.id)
  );
  const [selectedPlayer, setSelectedPlayer] = useState<number | 'team' | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [selectedAction, setSelectedAction] = useState<string | null>(null);
  const [selectedResult, setSelectedResult] = useState<string | null>(null);
  const [attackType, setAttackType] = useState('Atak po wystawie');
  const [events, setEvents] = useState<VolleyballEvent[]>([]);
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [collapsedActions, setCollapsedActions] = useState<Record<number, boolean>>({});

  function togglePlayer(playerId: number) {
    setActivePlayers((current) => {
      if (current.includes(playerId)) {
        return current.filter((id) => id !== playerId);
      }
      return [...current, playerId];
    });

    if (selectedPlayer === playerId) {
      setSelectedPlayer(null);
    }
  }

  const matchPlayers = roster.filter((player) =>
    activePlayers.includes(player.id)
  );

  const currentAction: ActionType | undefined = actionTypes.find(
    (action) => action.id === selectedAction
  );

  function chooseAction(actionId: string) {
    setSelectedAction(actionId);
    setSelectedResult(null);
  }

  function editEvent(event: VolleyballEvent) {
    const player = roster.find((item) => item.name === event.player);
    const action = actionTypes.find((item) => item.label === event.action);

    setEditingEventId(event.id);
    setSelectedPlayer(event.player === 'Drużyna' ? 'team' : player?.id ?? null);
    setSelectedAction(action?.id ?? null);
    setSelectedResult(event.result);
    setAttackType(event.detail ?? 'Atak po wystawie');
  }

  function toggleFavorite(eventId: number) {
    setEvents((current) =>
      current.map((event) =>
        event.id === eventId
          ? { ...event, isFavorite: !event.isFavorite }
          : event
      )
    );
  }

  function deleteEvent(eventId: number) {
    const confirmed = window.confirm(
      'Czy na pewno chcesz usunąć to zdarzenie?'
    );

    if (!confirmed) {
      return;
    }

    setEvents((current) =>
      current.filter((event) => event.id !== eventId)
    );

    if (editingEventId === eventId) {
      setEditingEventId(null);
      setSelectedPlayer(null);
      setSelectedAction(null);
      setSelectedResult(null);
    }
  }

  function registerEvent() {
    if (selectedPlayer === null || !currentAction || !selectedResult) {
      return;
    }

    const playerName =
      selectedPlayer === 'team'
        ? 'Drużyna'
        : roster.find((player) => player.id === selectedPlayer)?.name ?? 'Nieznany zawodnik';

    const eventData = {
      player: playerName,
      action: currentAction.label,
      result: selectedResult,
      detail: selectedAction === 'attack' ? attackType : null,
    };

    if (editingEventId !== null) {
      setEvents((current) =>
        current.map((event) =>
          event.id === editingEventId
            ? { ...event, ...eventData }
            : event
        )
      );
    } else {
      const newEvent: VolleyballEvent = {
        id: Date.now(),
        time: '00:00',
        ...eventData,
        isFavorite: false,
      };

      setEvents((current) => [newEvent, ...current]);
    }

    setEditingEventId(null);
    setSelectedPlayer(null);
    setSelectedAction(null);
    setSelectedResult(null);
    setAttackType('Atak po wystawie');
  }

  const groupedEvents = [...events]
    .reverse()
    .reduce<ActionGroup[]>((groups, event) => {
      const startsNewGroup =
        event.action === 'Zagrywka' ||
        event.action === 'Przyjęcie';

      if (groups.length === 0 || startsNewGroup) {
        groups.push({
          id: event.id,
          events: [event],
        });
      } else {
        groups[groups.length - 1].events.push(event);
      }

      return groups;
    }, []);

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>VBStat</h1>
          <p>Analiza meczu siatkarskiego</p>
        </div>

        <div className="match-info">
          <strong>Przykładowy mecz</strong>
          <span>05.12.2026 · Set 1</span>
        </div>
      </header>

      <main>
        <section className="setup-section">
          <div className="setup-heading">
            <div>
              <h2>Skład meczowy</h2>
              <p>
                Wybrani zawodnicy: {matchPlayers.length} z {roster.length}
              </p>
            </div>

            <button
              className="secondary-button"
              onClick={() => setShowSetup(!showSetup)}
            >
              {showSetup ? 'Zamknij konfigurację' : 'Konfiguruj Skład'}
            </button>
          </div>

          {showSetup && (
            <div className="roster-config">
              <p className="section-description">
                Zaznacz zawodników biorących udział w meczu, również rezerwowych.
              </p>

              <div className="checkbox-grid">
                {roster.map((player) => (
                  <label className="roster-checkbox" key={player.id}>
                    <input
                      type="checkbox"
                      checked={activePlayers.includes(player.id)}
                      onChange={() => togglePlayer(player.id)}
                    />
                    <span className="small-number">#{player.number}</span>
                    <span>{player.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </section>

        <div className="workspace">
          <section className="analysis-panel">
            <div className="video-placeholder">
              <div className="play-icon">▶</div>
              <h2>Odtwarzacz YouTube</h2>
              <p>W tym miejscu pojawi się nagranie meczu</p>
            </div>

            <div className="history">
              <h2>Historia akcji ({events.length})</h2>

              {events.length === 0 ? (
                <p>Nie zarejestrowano jeszcze żadnych akcji.</p>
              ) : (
                <div className="event-list">
                  <div className="event-header">
                    <span>Czas</span>
                    <span>Zawodnik</span>
                    <span>Akcja</span>
                    <span>Wynik / szczegół</span>
                    <span></span>
                  </div>
                  {groupedEvents.map((group, index) => (
                    <div className="action-group" key={group.id}>
                      <button
                        className="action-group-header"
                        onClick={() =>
                          setCollapsedActions((current) => ({
                            ...current,
                            [group.id]: !current[group.id],
                          }))
                        }
                      >
                        <strong>Akcja {index + 1}</strong>
                        <span>
                          Liczba zdarzeń: {group.events.length}
                          {collapsedActions[group.id] ? '  + ' : '  − '}
                        </span>
                      </button>

                      {!collapsedActions[group.id] && (
                        <div className="action-group-events">
                          {group.events.map((event) => (
                            <div
                              className={`event-row ${editingEventId === event.id ? 'editing' : ''}`}
                              key={event.id}

                            >
                              <span className="event-time">{event.time}</span>

                              <strong className="event-player">{event.player}</strong>

                              <span className="event-action">{event.action}</span>

                              <span className="event-result">
                                {event.action === 'Atak' && event.detail
                                  ? `${event.result} · ${event.detail}`
                                  : event.result}
                              </span>

                              <div className="event-actions">
                                <button
                                  className="event-edit-button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    editEvent(event);
                                  }}
                                  title="Edytuj zdarzenie"
                                  aria-label="Edytuj zdarzenie"
                                >
                                  ✎
                                </button>

                                <button
                                  className="event-delete-button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteEvent(event.id);
                                  }}
                                  title="Usuń zdarzenie"
                                  aria-label="Usuń zdarzenie"
                                >
                                  🗑
                                </button>

                                <button
                                  className={`event-favorite-button ${event.isFavorite ? 'active' : ''}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleFavorite(event.id);
                                  }}
                                  title={event.isFavorite ? 'Usuń wyróżnienie' : 'Wyróżnij zdarzenie'}
                                  aria-label={event.isFavorite ? 'Usuń wyróżnienie' : 'Wyróżnij zdarzenie'}
                                >
                                  {event.isFavorite ? '★' : '☆'}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="action-panel">
            <div className="panel-heading">
              <h2>{editingEventId !== null ? 'Edycja zdarzenia' : 'Rejestracja akcji'}</h2>
              <span>{matchPlayers.length} zawodników</span>
            </div>

            <p className="section-description">
              1. Wybierz zawodnika lub całą drużynę.
            </p>

            <div className="player-grid">
              {matchPlayers.map((player) => (
                <button
                  key={player.id}
                  className={`player-card ${selectedPlayer === player.id ? 'selected' : ''
                    }`}
                  onClick={() =>
                    setSelectedPlayer(
                      selectedPlayer === player.id ? null : player.id
                    )
                  }
                >
                  <svg
                    className="jersey-icon"
                    viewBox="0 0 64 58"
                    aria-hidden="true"
                  >
                    <path
                      d="M20 5 L8 11 L2 27 L14 32 L19 24 L19 54 L45 54 L45 24 L50 32 L62 27 L56 11 L44 5 C41 10 37 13 32 13 C27 13 23 10 20 5 Z"
                      fill="currentColor"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M24 7 C26 12 38 12 40 7"
                      fill="none"
                      stroke="#17202d"
                      strokeWidth="2"
                    />
                    <text
                      x="32"
                      y="37"
                      textAnchor="middle"
                      fontSize="19"
                      fontWeight="bold"
                      fill="#17202d"
                    >
                      {player.number}
                    </text>
                  </svg>
                  <span className="player-name">{player.name}</span>
                </button>
              ))}

              <button
                className={`team-card ${selectedPlayer === 'team' ? 'selected' : ''
                  }`}
                onClick={() =>
                  setSelectedPlayer(
                    selectedPlayer === 'team' ? null : 'team'
                  )
                }
              >
                <span className="team-icon">★</span>
                <span className="player-name">Drużyna</span>
              </button>
            </div>

            <div className="action-section">
              <p className="section-description">
                2. Wybierz rodzaj akcji.
              </p>

              <div className="choice-grid action-grid">
                {actionTypes.map((action) => (
                  <button
                    key={action.id}
                    className={`choice-button ${selectedAction === action.id ? 'selected' : ''
                      }`}
                    onClick={() => chooseAction(action.id)}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            </div>

            {currentAction && (
              <div className="result-section">
                <p className="section-description">
                  3. Wybierz rezultat: {currentAction.label.toLowerCase()}.
                </p>

                <div className="choice-grid result-grid">
                  {currentAction.results.map((result) => (
                    <button
                      key={result}
                      className={`choice-button result-button ${selectedResult === result ? 'selected' : ''
                        }`}
                      onClick={() => setSelectedResult(result)}
                    >
                      {result}
                    </button>
                  ))}
                </div>

                {selectedAction === 'attack' && (
                  <div className="attack-detail">
                    <p className="section-description">
                      Rodzaj ataku
                    </p>
                    <div className="choice-grid">
                      {['Atak po wystawie', 'Atak sytuacyjny'].map((type) => (
                        <button
                          key={type}
                          className={`choice-button detail-button ${attackType === type ? 'selected' : ''
                            }`}
                          onClick={() => setAttackType(type)}
                        >
                          {type}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              className="register-button"
              disabled={
                selectedPlayer === null ||
                !selectedAction ||
                !selectedResult
              }
              onClick={registerEvent}
            >
              {editingEventId !== null ? 'Zapisz zmiany' : 'Zarejestruj akcję'}
            </button>

            <p className="form-hint">
              Po zapisaniu wyboru formularz zostanie wyczyszczony.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}

export default App;



