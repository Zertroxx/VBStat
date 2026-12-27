import { useEffect, useEffectEvent } from 'react';

// Woła podaną funkcję, gdy internet znika albo wraca.
export function useConnectionChange(onChange: () => void) {
  const changed = useEffectEvent(onChange);

  useEffect(() => {
    const handle = () => changed();
    window.addEventListener('online', handle);
    window.addEventListener('offline', handle);
    return () => {
      window.removeEventListener('online', handle);
      window.removeEventListener('offline', handle);
    };
  }, []);
}
