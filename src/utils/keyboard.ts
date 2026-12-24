// Czy klawisze trafiają teraz do pola, w którym się pisze. Suwak (np. pasek
// postępu filmu) też jest polem "input", ale niczego się w nim nie wpisuje.
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest('input:not([type="range"]), textarea, [contenteditable="true"]') !== null
  );
}
