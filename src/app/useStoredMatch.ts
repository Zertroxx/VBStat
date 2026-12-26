// Bieżący mecz: odczyt przy starcie, zapis po każdej zmianie, zastąpienie innym
// i zmiany z innych kart.
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { MatchStore } from '../storage/stores';
import type { Match } from '../types';

export function useStoredMatch(
  store: MatchStore,
  createFirst: () => Match, // gdy nie ma czego odczytać
  // Mecz zmienił się w innej karcie albo w bazie. isOther: to inny mecz niż dotąd.
  // isUndoCleared: przepadła przy tym historia cofania.
  onExternalChange: (next: Match, isOther: boolean, isUndoCleared: boolean) => void
) {
  const [loaded] = useState(() => store.load());
  const [canSave, setCanSave] = useState(loaded.canSave);
  const [notice, setNotice] = useState(loaded.notice);
  const [saveFailed, setSaveFailed] = useState(false);
  const [match, setMatch] = useState<Match>(() => loaded.match ?? createFirst());

  // Najnowszy mecz także dla działań, które kończą się później, np. importu.
  const latestMatch = useRef(match);
  useEffect(() => {
    latestMatch.current = match;
    if (canSave) {
      // Wynik zapisu znamy dopiero po próbie, dlatego stan ustawiamy tutaj.
      // oxlint-disable-next-line react/set-state-in-effect
      setSaveFailed(!store.save(match));
    }
  }, [store, match, canSave]);

  // Wczytuje nowszy stan z innej karty, żeby ta nie nadpisała go starszym.
  const notifyExternalChange = useEffectEvent(onExternalChange);
  const createEmpty = useEffectEvent(createFirst);
  useEffect(
    () =>
      store.subscribe((update) => {
        setCanSave(update.canSave);
        setNotice(update.notice);
        const next = update.isRemoved ? createEmpty() : update.match;
        if (next) {
          setMatch(next);
          notifyExternalChange(
            next,
            next.id !== latestMatch.current.id,
            update.isUndoCleared === true
          );
        }
      }),
    [store]
  );

  return {
    match,
    setMatch,
    latestMatch,
    canSave,
    saveFailed,
    notice, // np. o uszkodzonym zapisie

    // false: nie udało się i nic się nie zmieniło.
    replace(kept: Match | null, next: Match): boolean {
      if (!store.replace(kept, next)) {
        return false;
      }
      setMatch(next);
      return true;
    },

    loadPrevious: () => store.loadPrevious(),
  };
}
