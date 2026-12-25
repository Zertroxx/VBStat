import type { SyncStatus } from '../database/matchSync';

const LABELS: Partial<Record<SyncStatus, { text: string; tone: 'good' | 'busy' | 'waiting' }>> = {
  saved: { text: 'Zapisano w bazie', tone: 'good' },
  saving: { text: 'Zapisywanie…', tone: 'busy' },
  offline: { text: 'Czeka na internet', tone: 'waiting' },
  failed: { text: 'Nie wysłano, spróbuję ponownie', tone: 'waiting' },
  signedOut: { text: 'Zaloguj się, żeby wysłać', tone: 'waiting' },
  locked: { text: 'Edytuje inny komputer', tone: 'waiting' },
  conflict: { text: 'Są dwie wersje meczu', tone: 'waiting' },
  missing: { text: 'Nie ma go w bazie', tone: 'waiting' },
};

const ICONS = {
  good: <path d="M2 7.5 5.5 11 12 3.5" />,
  busy: <path d="M7 12V2M3 6l4-4 4 4" />,
  waiting: <path d="M7 2v6M7 11.5v.01" />,
};

// Czy zmiany w meczu są już w bazie. Mały napis w górnym pasku.
function SyncBadge({ status, title }: { status: SyncStatus; title?: string }) {
  const label = LABELS[status];
  return (
    label && (
      <span className={`sync-badge ${label.tone}`} title={title}>
        <svg viewBox="0 0 14 14" aria-hidden="true">
          {ICONS[label.tone]}
        </svg>
        {label.text}
      </span>
    )
  );
}

export default SyncBadge;
