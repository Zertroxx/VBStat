import { useEffect, useEffectEvent } from 'react';
import { isTyping } from './keyboard';

// Enter zatwierdza formularz w panelu. Po kliknięciu myszą przycisk zostaje
// aktywny i Enter nacisnąłby go jeszcze raz, więc przyciski naciska tylko u osoby,
// która przeszła do nich klawiszem Tab (tak samo jak spacja w skrótach filmu).
export function useEnterKey(isEnabled: boolean, panelSelector: string, onEnter: () => boolean) {
  const run = useEffectEvent(onEnter); // false: nie ma jeszcze czego zatwierdzić

  useEffect(() => {
    if (!isEnabled) {
      return;
    }
    let usesTab = false;

    function handlePointerDown() {
      usesTab = false;
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Tab') {
        usesTab = true;
      }
      const element = e.target instanceof HTMLElement ? e.target : null;
      const button = element?.closest('button, summary, a') ?? null;
      const isInPanel = button?.closest(panelSelector) != null;
      if (
        e.key !== 'Enter' ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.shiftKey ||
        e.defaultPrevented ||
        isTyping(element) ||
        element?.closest('select, form') ||
        (usesTab && button)
      ) {
        return;
      }
      // Przytrzymany klawisz działa raz.
      const isDone = !e.repeat && run();
      if (isDone || isInPanel) {
        e.preventDefault();
      }
    }

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isEnabled, panelSelector]);
}
