import { useState } from 'react';
import ActionPanel from '../components/ActionPanel';
import EventHistory from '../components/EventHistory';
import RosterSetup from '../components/RosterSetup';
import TopBar from '../components/TopBar';
import VideoPlaceholder from '../components/VideoPlaceholder';
import { actionTypes, roster } from '../data/mockData';
import type { ActionType } from '../data/mockData';
import type { SelectedPlayer, VolleyballEvent } from '../types';
import '../styles/App.css';

// Główny komponent: przechowuje wspólny stan i przekazuje go do paneli.
function App() {
  const [activePlayers, setActivePlayers] = useState<number[]>(
    roster.slice(0, 8).map((player) => player.id)
  );
  const [selectedPlayer, setSelectedPlayer] = useState<SelectedPlayer>(null);
  const [selectedAction, setSelectedAction] = useState<string | null>(null);
  const [selectedResult, setSelectedResult] = useState<string | null>(null);
  const [attackType, setAttackType] = useState('Atak po wystawie');
  const [events, setEvents] = useState<VolleyballEvent[]>([]);
  const [editingEventId, setEditingEventId] = useState<number | null>(null);

  // Dodaje zawodnika do składu meczowego lub go z niego usuwa.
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

  // Zmiana rodzaju akcji czyści wybrany wcześniej wynik.
  function chooseAction(actionId: string) {
    setSelectedAction(actionId);
    setSelectedResult(null);
  }

  // Wczytuje zapisane zdarzenie do panelu, żeby można było je poprawić.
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

  // Zapisuje nowe zdarzenie albo zmiany w edytowanym, a potem czyści formularz.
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

  return (
    <div className="app">
      <TopBar />

      <main>
        <RosterSetup
          activePlayers={activePlayers}
          matchPlayersCount={matchPlayers.length}
          onTogglePlayer={togglePlayer}
        />

        <div className="workspace">
          <section className="analysis-panel">
            <VideoPlaceholder />

            <EventHistory
              events={events}
              editingEventId={editingEventId}
              onEditEvent={editEvent}
              onDeleteEvent={deleteEvent}
              onToggleFavorite={toggleFavorite}
            />
          </section>

          <ActionPanel
            currentAction={currentAction}
            matchPlayers={matchPlayers}
            selectedPlayer={selectedPlayer}
            selectedAction={selectedAction}
            selectedResult={selectedResult}
            attackType={attackType}
            isEditing={editingEventId !== null}
            onSelectPlayer={setSelectedPlayer}
            onChooseAction={chooseAction}
            onSelectResult={setSelectedResult}
            onSelectAttackType={setAttackType}
            onRegister={registerEvent}
          />
        </div>
      </main>
    </div>
  );
}

export default App;
