import { useState } from 'react';

interface FirstTeamProps {
  // Dlaczego nie ma jeszcze listy drużyn. null: w bazie nie ma żadnej drużyny.
  waiting: 'loading' | 'failed' | null;
  canAdd: boolean; // drużyny tworzy tylko admin
  isDisabled: boolean;
  problem: string | null;
  onAdd: (name: string) => void;
  onRetry: () => void;
  onMenu: () => void;
}

// Ekran drużyn, gdy nie ma czego pokazać: pobieranie, brak połączenia albo pusta baza.
function FirstTeam({
  waiting,
  canAdd,
  isDisabled,
  problem,
  onAdd,
  onRetry,
  onMenu,
}: FirstTeamProps) {
  const [name, setName] = useState('');

  return (
    <div className="app teams-screen">
      <header className="topbar">
        <button className="secondary-button" onClick={onMenu}>
          Menu
        </button>
        <strong className="app-name">VBStat</strong>
        <h1>Drużyny i zawodnicy</h1>
      </header>
      {problem && (
        <p className="storage-notice" role="alert">
          {problem}
        </p>
      )}
      <section className="team-panel first-team">
        {waiting === 'loading' && <p role="status">Pobieranie drużyn…</p>}
        {waiting === 'failed' && (
          <>
            <p role="alert">Nie udało się pobrać drużyn. Sprawdź internet i spróbuj ponownie.</p>
            <button className="primary-button" onClick={onRetry}>
              Spróbuj ponownie
            </button>
          </>
        )}
        {waiting === null && !canAdd && (
          <p>Nie masz jeszcze przypisanej drużyny. Przypisuje ją admin.</p>
        )}
        {waiting === null && canAdd && (
          <>
            <h2>Dodaj pierwszą drużynę</h2>
            <form
              className="team-name-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (name.trim()) {
                  onAdd(name.trim());
                }
              }}
            >
              <input
                aria-label="Nazwa nowej drużyny"
                placeholder="Nazwa nowej drużyny"
                maxLength={60}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <button
                type="submit"
                className="primary-button"
                disabled={!name.trim() || isDisabled}
              >
                Utwórz
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

export default FirstTeam;
