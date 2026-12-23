interface TopBarProps {
  setNumber: number;
}

// Górny pasek: nazwa aplikacji i dane meczu (nazwa i data są na razie wpisane na stałe).
function TopBar({ setNumber }: TopBarProps) {
  return (
    <header className="topbar">
      <div>
        <h1>VBStat</h1>
        <p>Analiza meczu siatkarskiego</p>
      </div>

      <div className="match-info">
        <strong>Przykładowy mecz</strong>
        <span>05.12.2026 · Set {setNumber}</span>
      </div>
    </header>
  );
}

export default TopBar;
