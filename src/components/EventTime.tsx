import type { Recording, VideoMark } from '../types';
import { LEAD_SECONDS } from '../domain/recordings';
import { formatTime } from '../utils/eventDisplay';

interface EventTimeProps {
  video: VideoMark | null;
  recordings: Recording[];
  onShowMoment: (video: VideoMark) => void;
}

// Czas zdarzenia. Kliknięcie pokazuje nagranie tuż przed tym momentem, o ile nagranie
// nie zostało usunięte.
function EventTime({ video, recordings, onShowMoment }: EventTimeProps) {
  if (!video) {
    return (
      <span className="event-time" title="Zapisano bez nagrania">
        –
      </span>
    );
  }

  const time = formatTime(video.seconds);
  const index = recordings.findIndex((item) => item.id === video.recordingId);
  const recording = recordings[index];
  // Przy jednym nagraniu wiadomo, o które chodzi.
  const label = recording && recordings.length > 1 && <small>film {index + 1}</small>;

  if (!recording || recording.isRemoved) {
    return (
      <span
        className="event-time"
        title={recording ? `Nagranie „${recording.name}” usunięto` : 'Nagranie niedostępne'}
      >
        {time}
        {label}
      </span>
    );
  }

  return (
    <button
      className="event-time event-time-link"
      onClick={() => onShowMoment(video)}
      title={`Pokaż w nagraniu „${recording.name}”, ${LEAD_SECONDS} s wcześniej`}
      aria-label={`Pokaż moment ${time} w nagraniu ${recording.name}`}
    >
      {time}
      {label}
    </button>
  );
}

export default EventTime;
