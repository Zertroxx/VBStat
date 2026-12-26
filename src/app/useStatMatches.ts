// Pełne zapisy meczów do statystyk zaawansowanych, pobierane po kilka naraz.
// Raz pobrany mecz zostaje w pamięci, dopóki się nie zmieni.
import { useEffect, useRef, useState } from 'react';
import type { MatchSync } from '../database/matchSync';
import type { Match } from '../types';
import type { Id } from '../utils/ids';

const AT_ONCE = 4;

type Loaded = { match: Match } | { problem: string };

export interface StatMatches<Entry> {
  matches: Match[];
  problems: { entry: Entry; text: string }[];
  waiting: number;
  retry: () => void;
}

// versionOf: zmienia się razem z meczem.
export function useStatMatches<Entry extends { id: Id }>(
  read: MatchSync['read'] | null,
  current: Match | null,
  wanted: Entry[],
  versionOf: (entry: Entry) => string
): StatMatches<Entry> {
  const keyOf = (entry: Entry) => `${entry.id}:${versionOf(entry)}`;
  const [loaded, setLoaded] = useState<ReadonlyMap<string, Loaded>>(new Map());
  const started = useRef(new Set<string>());

  // Bieżący mecz jest już wczytany, razem ze zmianami, których nie ma jeszcze w bazie.
  const missing = wanted.filter((entry) => entry.id !== current?.id && !loaded.has(keyOf(entry)));
  const missingKeys = missing.map(keyOf).join(' ');

  useEffect(() => {
    const queue = missing.filter((entry) => !started.current.has(keyOf(entry)));
    queue.forEach((entry) => started.current.add(keyOf(entry)));

    async function work() {
      for (let entry = queue.shift(); entry && read; entry = queue.shift()) {
        const key = keyOf(entry);
        const result = await read(entry.id).catch(() => ({
          kind: 'problem' as const,
          text: 'Nie udało się pobrać meczu.',
        }));
        started.current.delete(key);
        setLoaded((now) =>
          new Map(now).set(key, result.kind === 'ok' ? { match: result.match } : { problem: result.text })
        );
      }
    }
    for (let i = 0; i < AT_ONCE; i += 1) {
      void work();
    }
    // Zależy od listy brakujących meczów, a nie od tablicy, która jest za każdym razem nowa.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [read, missingKeys]);

  const answers = wanted.map((entry) =>
    entry.id === current?.id ? { match: current } : loaded.get(keyOf(entry))
  );
  return {
    matches: answers.flatMap((answer) => (answer && 'match' in answer ? [answer.match] : [])),
    problems: wanted.flatMap((entry, index) => {
      const answer = answers[index];
      return answer && 'problem' in answer ? [{ entry, text: answer.problem }] : [];
    }),
    waiting: missing.length,
    retry: () => setLoaded((now) => new Map([...now].filter(([, item]) => 'match' in item))),
  };
}
