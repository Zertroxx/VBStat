// Górny pasek: nazwa aplikacji i dane meczu (na razie wpisane na stałe).
function TopBar() {
  return (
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
  );
}

export default TopBar;
