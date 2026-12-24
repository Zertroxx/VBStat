import { useEffect, useEffectEvent } from 'react';
import { isTyping } from '../utils/keyboard';

interface VideoShortcuts {
  togglePlay: () => void;
  back: () => void;
  forward: () => void;
}

// Skróty filmu: spacja oraz strzałki w lewo i w prawo, bez Ctrl, Shift i Alt.
// Nie działają w polach tekstowych i listach wyboru.
//
// Po kliknięciu myszą przycisk zostaje aktywny i spacja nacisnęłaby go jeszcze
// raz. Dlatego spacja steruje wtedy filmem, a przycisk naciska tylko u osoby,
// która przeszła do niego klawiszem Tab.
export function useVideoShortcuts(isEnabled: boolean, shortcuts: VideoShortcuts) {
  const run = useEffectEvent((key: string) => {
    if (key === ' ') {
      shortcuts.togglePlay();
    } else if (key === 'ArrowLeft') {
      shortcuts.back();
    } else {
      shortcuts.forward();
    }
  });

  useEffect(() => {
    if (!isEnabled) {
      return;
    }
    let usesTab = false;
    let isSpaceHandled = false;

    function handlePointerDown() {
      usesTab = false;
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Tab') {
        usesTab = true;
      }
      const isShortcut = [' ', 'ArrowLeft', 'ArrowRight'].includes(e.key);
      const hasModifier = e.ctrlKey || e.metaKey || e.altKey || e.shiftKey;
      const element = e.target instanceof HTMLElement ? e.target : null;
      if (
        !isShortcut ||
        hasModifier ||
        e.defaultPrevented ||
        isTyping(element) ||
        element?.closest('select') ||
        (e.key === ' ' && usesTab && element?.closest('button, summary, a'))
      ) {
        return;
      }

      e.preventDefault();
      isSpaceHandled = e.key === ' ';
      // Przytrzymany klawisz działa raz.
      if (!e.repeat) {
        run(e.key);
      }
    }

    // Część przeglądarek naciska przycisk dopiero po puszczeniu spacji.
    function handleKeyUp(e: KeyboardEvent) {
      if (e.key === ' ' && isSpaceHandled) {
        e.preventDefault();
        isSpaceHandled = false;
      }
    }

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isEnabled]);
}
