
import { useState } from 'react';
import './App.css';

const roster = [
  { id: 1, number: 16, name: 'Marek S.' },
  { id: 2, number: 7, name: 'Tomek K.' },
  { id: 3, number: 12, name: 'Paweł W.' },
  { id: 4, number: 4, name: 'Kuba M.' },
  { id: 5, number: 9, name: 'Michał P.' },
  { id: 6, number: 3, name: 'Bartek L.' },
  { id: 7, number: 11, name: 'Adam R.' },
  { id: 8, number: 5, name: 'Piotr Z.' },
  { id: 9, number: 2, name: 'Kamil D.' },
  { id: 10, number: 8, name: 'Łukasz C.' },
  { id: 11, number: 13, name: 'Daniel B.' },
  { id: 12, number: 6, name: 'Filip N.' },
  { id: 13, number: 10, name: 'Szymon G.' },
  { id: 14, number: 14, name: 'Oskar J.' },
];

const actionTypes = [
  {
    id: 'attack',
    label: 'Atak',
    results: ['Punkt', 'Wybroniony', 'Zablokowany', 'Błąd'],
  },
  {
    id: 'serve',
    label: 'Zagrywka',
    results: ['As', 'Udana', 'Błąd'],
  },
  {
    id: 'reception',
    label: 'Przyjęcie',
    results: ['Perfekcyjne', 'Pozytywne', 'Negatywne', 'Błąd'],
  },
  {
    id: 'block',
    label: 'Blok',
    results: ['Punkt', 'Wyblok', 'Bez efektu'],
  },
  {
    id: 'defense',
    label: 'Obrona',
    results: ['Obrona', 'Obrona do kontry', 'Błąd'],
  },
  {
    id: 'setting',
    label: 'Rozegranie',
    results: ['Pozytywne', 'Negatywne'],
  },
  {
    id: 'other',
    label: 'Inne',
    results: [
      'Błąd siatki',
      'Przekroczenie linii',
      'Przebicie w aut',
      'Inne',
    ],
  },
];

function App() {
  const [activePlayers, setActivePlayers] = useState(
    roster.slice(0, 8).map((player) => player.id)
  );
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [showSetup, setShowSetup] = useState(false);
  const [selectedAction, setSelectedAction] = useState(null);
  const [selectedResult, setSelectedResult] = useState(null);
  const [attackType, setAttackType] = useState('Atak po wystawie');
  const [events, setEvents] = useState([]);
  const [collapsedActions, setCollapsedActions] = useState({});

  function togglePlayer(playerId) {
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

  const currentAction = actionTypes.find(
    (action) => action.id === selectedAction
  );

  function chooseAction(actionId) {
    setSelectedAction(actionId);
    setSelectedResult(null);
  }

  function registerEvent() {
    if (selectedPlayer === null || !currentAction || !selectedResult) {
      return;
    }

    const playerName =
      selectedPlayer === 'team'
        ? 'Drużyna'
        : roster.find((player) => player.id === selectedPlayer).name;

    const newEvent = {
      id: Date.now(),
      time: '00:00',
      player: playerName,
      action: currentAction.label,
      result: selectedResult,
      detail: selectedAction === 'attack' ? attackType : null,
    };

    setEvents((current) => [newEvent, ...current]);
    setSelectedPlayer(null);
    setSelectedAction(null);
    setSelectedResult(null);
    setAttackType('Atak po wystawie');
  }
const groupedEvents = [...events]
  .reverse()
  .reduce((groups, event) => {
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
              {showSetup ? 'Zamknij konfigurację' : 'Konfiguruj skład'}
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
              {group.events.length} zdarzeń
              {collapsedActions[group.id] ? '  + ' : '  − '}
            </span>
          </button>

          {!collapsedActions[group.id] && (
            <div className="action-group-events">
              {group.events.map((event) => (
                <div className="event-row" key={event.id}>
                  <span className="event-time">{event.time}</span>

                  <div className="event-description">
                    <strong>{event.player}</strong>
                    <span>{event.action}</span>
                    {event.detail && <small>{event.detail}</small>}
                  </div>

                  <span className="event-result">
                    {event.result}
                  </span>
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
              <h2>Rejestracja akcji</h2>
              <span>{matchPlayers.length} zawodników</span>
            </div>

            <p className="section-description">
              1. Wybierz zawodnika lub całą drużynę.
            </p>

            <div className="player-grid">
              {matchPlayers.map((player) => (
                <button
                  key={player.id}
                  className={`player-card ${
                    selectedPlayer === player.id ? 'selected' : ''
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
                className={`team-card ${
                  selectedPlayer === 'team' ? 'selected' : ''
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
                    className={`choice-button ${
                      selectedAction === action.id ? 'selected' : ''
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
                      className={`choice-button result-button ${
                        selectedResult === result ? 'selected' : ''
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
                          className={`choice-button detail-button ${
                            attackType === type ? 'selected' : ''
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
              Zarejestruj akcję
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
