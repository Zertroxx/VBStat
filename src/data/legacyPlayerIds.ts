// Numery zawodników z zapisów w wersjach 1–3 i odpowiadające im stałe ID.
// Tej tabeli nie wolno zmieniać: dzięki niej ten sam zawodnik ma to samo ID
// po aktualizacji starego meczu na każdym komputerze.
import type { Id } from '../utils/ids';

export const legacyPlayerIds: Record<number, Id> = {
  1: '72f0d19c-fca9-48ca-8297-056f2d206e54',
  2: 'e935b949-b250-4daf-8f8e-c67007dd2afc',
  3: 'a3f18849-2559-40d5-bf60-87b432f5966e',
  4: 'dba0682f-4a66-4360-9eac-d51fc1faa299',
  5: 'b7f87aec-538f-4ee1-bbc6-467c422215c5',
  6: '202cf803-f8b8-4e20-af5d-db54e4da3724',
  7: '1ec8ea71-05a8-4214-bab6-a9015c7c2826',
  8: 'e84700f3-3283-4e00-9615-34777fbaa9c4',
  9: '7a10445c-49f9-4795-b87a-f5ad895d33a2',
  10: '223919a4-d543-4a06-aee8-e2c8eeb3ec1b',
  11: '104ae6c0-214b-4984-a4f2-5f1ff1633d30',
  12: '7a8adc6e-04c0-48bf-992b-04a3e1553e71',
  13: '63b4c582-14f5-4509-8f6f-e4395b7dd301',
  14: 'c46137e6-347e-43c9-b97e-00db42b2f798',
};
