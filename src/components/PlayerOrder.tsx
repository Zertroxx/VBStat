import { useState } from 'react';
import { swapPlayers } from '../domain/suggestions';
import type { MatchPlayer } from '../types';
import type { Id } from '../utils/ids';
import Jersey from './Jersey';

interface PlayerOrderProps {
  players: MatchPlayer[]; // w obecnej kolejności
  isCustom: boolean;
  onChange: (order: Id[]) => void; // pusta lista: kolejność domyślna
  onClose: () => void;
}

// Układanie koszulek: dwie osoby zamieniają się miejscami, po kliknięciu jednej
// i drugiej albo po przeciągnięciu.
function PlayerOrder({ players, isCustom, onChange, onClose }: PlayerOrderProps) {
  const [picked, setPicked] = useState<Id | null>(null);

  function swapWith(id: Id) {
    if (picked && picked !== id) {
      onChange(
        swapPlayers(
          players.map((player) => player.id),
          picked,
          id
        )
      );
    }
    setPicked(null);
  }

  return (
    <section aria-label="Układanie koszulek">
      <p className="section-description">
        {picked
          ? 'Teraz kliknij osobę, z którą ma się zamienić miejscem.'
          : 'Kliknij dwie koszulki albo przeciągnij jedną na drugą, żeby zamieniły się miejscami.'}
      </p>
      <div className="player-grid">
        {players.map(({ id, number, name }) => (
          <button
            key={id}
            className={`player-card movable ${picked === id ? 'selected' : ''}`}
            aria-pressed={picked === id}
            draggable
            onClick={() => (picked ? swapWith(id) : setPicked(id))}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', name); // bez danych Firefox nie zaczyna
              setPicked(id);
            }}
            onDragOver={(e) => {
              if (picked) {
                e.preventDefault();
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              swapWith(id);
            }}
            onDragEnd={() => setPicked(null)}
          >
            <Jersey number={number} />
            <span className="player-name">{name}</span>
          </button>
        ))}
      </div>
      <div className="order-actions">
        <button className="register-button" onClick={onClose}>
          Gotowe
        </button>
        <button className="cancel-button" disabled={!isCustom} onClick={() => onChange([])}>
          Kolejność domyślna
        </button>
      </div>
    </section>
  );
}

export default PlayerOrder;
