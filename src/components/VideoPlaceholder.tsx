// Puste miejsce na film, gdy set nie ma nagrania.
function VideoPlaceholder() {
  return (
    <div className="video-placeholder">
      <div className="play-icon">▶</div>
      <h2>Brak nagrania w tym secie</h2>
      <p>Dodaj link z YouTube poniżej albo rejestruj zdarzenia bez filmu.</p>
    </div>
  );
}

export default VideoPlaceholder;
