// Wczytywanie udostępnionych meczów do statystyk z wielu meczów. Pamięta, których
// zawodników trzeba w nich ukryć.
import { useCallback, useMemo, useState } from 'react';
import type { Id } from '../utils/ids';
import { PROBLEMS } from './problems';
import type { SharedListItem, SharedReader } from './sharedReader';

export const versionOf = ({ version }: SharedListItem) => version;

export function useSharedRead(reader: SharedReader, code: string, items: SharedListItem[]) {
  const [hidden, setHidden] = useState<ReadonlyMap<Id, Id[]>>(new Map());

  const read = useCallback(
    async (id: Id) => {
      const answer = await reader.readMatch(code, items.find((item) => item.id === id)!);
      if (answer.kind === 'ok') {
        const { match, hiddenPlayers } = answer.value;
        setHidden((now) => new Map(now).set(id, hiddenPlayers));
        return { kind: 'ok' as const, match };
      }
      return {
        kind: 'problem' as const,
        text:
          answer.kind === 'invalid'
            ? 'Drużyna mogła cofnąć ich udostępnienie.'
            : PROBLEMS[answer.kind].text,
      };
    },
    [reader, code, items]
  );
  const hiddenPlayers = useMemo(() => [...hidden.values()].flat(), [hidden]);

  return { read, hiddenPlayers };
}
