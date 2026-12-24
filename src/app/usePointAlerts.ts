import { useState } from 'react';
import type { PointWarning } from '../domain/pointWarnings';

// Które ostrzeżenia pokazać w pasku pod filmem: tylko te, które powstały po
// operacji w otwartym secie. Starsze, np. po odświeżeniu strony lub zmianie
// seta, widać w historii. Zamknięcie paska ukrywa sam komunikat.
export function usePointAlerts(warnings: PointWarning[], scope: string) {
  const keys = warnings.map((warning) => warning.key);
  const [state, setState] = useState({ scope, known: keys, open: [] as string[] });

  // Porównanie z poprzednim stanem podczas renderowania obejmuje każdą
  // operację: rejestrację, edycję, usuwanie i cofanie.
  if (state.scope !== scope) {
    setState({ scope, known: keys, open: [] });
  } else if (state.known.join() !== keys.join()) {
    setState({
      scope,
      known: keys,
      open: keys.filter((key) => state.open.includes(key) || !state.known.includes(key)),
    });
  }

  return {
    alerts: state.scope === scope ? warnings.filter(({ key }) => state.open.includes(key)) : [],
    close: () => setState((current) => ({ ...current, open: [] })),
  };
}
