import { twoDigits } from './dates';

// Wersja aplikacji: czas budowania (vite.config.js). W `npm run dev` i w testach
// jest „dev”, a sprawdzanie nowej wersji jest wtedy wyłączone.
export const APP_VERSION: string = __APP_VERSION__;

// Np. „Wersja z 29.12.2026, 12:40” w czasie tej przeglądarki. null: bez numeru.
export function describeVersion(version: string): string | null {
  const date = new Date(version);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const day = `${twoDigits(date.getDate())}.${twoDigits(date.getMonth() + 1)}.${date.getFullYear()}`;
  return `Wersja z ${day}, ${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}
