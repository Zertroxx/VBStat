// Stałe ID (UUID): unikalne między meczami i komputerami. Nie mówią nic
// o kolejności ani czasie; kolejność wpisów to ich miejsce w historii.
export type Id = `${string}-${string}-${string}-${string}-${string}`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function newId(): Id {
  return crypto.randomUUID();
}

export function isId(value: unknown): value is Id {
  return typeof value === 'string' && UUID.test(value);
}
