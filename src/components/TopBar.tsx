import type { ReactNode } from 'react';

interface TopBarProps {
  setNumber: number;
  children: ReactNode; // przyciski pliku meczu
}

// Górny pasek: nazwa aplikacji i dane meczu (nazwa i data są na razie wpisane na stałe).
function TopBar({ setNumber, children }: TopBarProps) {
  return (
    <header className="topbar">
      <h1 title="Analiza meczu siatkarskiego">VBStat</h1>

      {children}

      <div className="match-info">
        <strong>Przykładowy mecz</strong>
        <span>05.12.2026 · Set {setNumber}</span>
      </div>
    </header>
  );
}

export default TopBar;
