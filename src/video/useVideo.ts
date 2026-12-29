// Łączy nagrania seta z odtwarzaczem: które nagranie jest aktywne, jaki jest
// jego czas i jak przejść do zapisanego momentu. Aktywne nagranie i pozycja
// filmu dotyczą tylko tej karty przeglądarki, więc nie trafiają do zapisu meczu.
import { useRef, useState } from 'react';
import { createVideoMark, lastMomentOf, lastUsedRecordingId, withLead } from '../domain/recordings';
import type { MatchSet, Recording, VideoMark } from '../types';
import { initialVideoState } from './videoController';
import type { VideoController, VideoState } from './videoController';
import type { Id } from '../utils/ids';

// ID seta → ID nagrania, od którego zaczynamy: to z ostatniego zdarzenia.
function initialChoice(sets: MatchSet[]): Record<Id, string | null> {
  return Object.fromEntries(sets.map((set) => [set.id, lastUsedRecordingId(set)]));
}

export function useVideo(sets: MatchSet[], currentSet: MatchSet) {
  const [chosen, setChosen] = useState(() => initialChoice(sets));
  const [state, setState] = useState<VideoState>(initialVideoState);
  const attached = useRef<{ recordingId: string; controller: VideoController } | null>(null);
  const positions = useRef(new Map<string, number>()); // ID nagrania → sekunda
  const frameRef = useRef<HTMLDivElement>(null);

  const available = currentSet.recordings.filter((recording) => !recording.isRemoved);
  const activeRecording: Recording | null =
    available.find((recording) => recording.id === chosen[currentSet.id]) ??
    available[0] ??
    null;

  function choose(recordingId: string, setId = currentSet.id) {
    setChosen((current) => ({ ...current, [setId]: recordingId }));
  }

  return {
    activeRecording,
    state,
    frameRef,
    choose,

    // Po wczytaniu innego meczu wcześniejsze wybory nie mają znaczenia.
    reset(newSets: MatchSet[]) {
      setChosen(initialChoice(newSets));
    },

    // Moment do zapisania w nowym zdarzeniu. null: zdarzenie bez timestampu.
    currentMark(): VideoMark | null {
      const { recordingId, controller } = attached.current ?? {};
      return recordingId && controller
        ? createVideoMark(recordingId, controller.getTime())
        : null;
    },

    // Pozycja filmu dla paska postępu. null: film jeszcze nie ruszył.
    getPosition(): { time: number; duration: number } | null {
      const time = attached.current?.controller.getTime() ?? null;
      const duration = attached.current?.controller.getDuration() ?? null;
      return time !== null && duration !== null ? { time, duration } : null;
    },

    // Pokazuje film tuż przed zapisanym momentem, w razie potrzeby zmieniając nagranie.
    showMoment({ recordingId, seconds }: VideoMark) {
      const start = withLead(seconds);
      positions.current.set(recordingId, start);
      if (attached.current?.recordingId === recordingId) {
        attached.current.controller.showAt(start);
      } else {
        choose(recordingId);
      }
      frameRef.current?.scrollIntoView({ block: 'nearest' });
    },

    control(action: (controller: VideoController) => void) {
      if (attached.current) {
        action(attached.current.controller);
      }
    },

    // Wywoływane przez odtwarzacz, gdy pojawia się na ekranie. Film wraca tam,
    // gdzie był przed zmianą nagrania, i zachowuje wybraną prędkość. Otwarty pierwszy
    // raz zacznie się tuż przed ostatnią zapisaną akcją, ale sam się nie włącza, więc
    // do tego czasu zdarzenia nadal zapisują się bez timestampu.
    attach(recordingId: string, controller: VideoController) {
      attached.current = { recordingId, controller };
      controller.setRate(state.rate);
      const position = positions.current.get(recordingId);
      if (position !== undefined) {
        controller.showAt(position);
        return;
      }
      const last =
        activeRecording?.id === recordingId
          ? lastMomentOf(sets, currentSet.id, activeRecording)
          : null;
      if (last !== null) {
        controller.startAt(withLead(last));
      }
    },

    detach(recordingId: string, controller: VideoController) {
      const time = controller.getTime();
      if (time !== null) {
        positions.current.set(recordingId, time);
      }
      attached.current = null;
      setState(({ rate }) => ({ ...initialVideoState, rate }));
    },

    setState,
  };
}

export type Video = ReturnType<typeof useVideo>;
