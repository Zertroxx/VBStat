// Opis błędu do skopiowania i wysłania autorowi. Nie może zawierać adresu e-mail
// ani kodu linku do drużyny, czyli niczego, co w adresie stoi po „#”.
import { APP_VERSION } from './version';

// Zastępuje to, czego nie wolno pokazać.
export function removeSecrets(text: string, hash: string): string {
  const code = hash.replace(/^#/, '');
  // Krótsze to nazwy ekranów aplikacji, np. „#mecz”.
  const known = code.length >= 16 ? text.split(code).join('…') : text;
  return known
    .replace(/((?:https?:\/\/|\/ogladaj)[^\s#()]*)#[^\s)]*/g, '$1#…')
    .replace(/#[\w-]{16,}/g, '#…')
    .replace(/\b[0-9a-f]{32,}\b/gi, '…')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '…');
}

export function describeError(error: unknown, now = new Date()): string {
  const { message, stack } = error instanceof Error ? error : { message: String(error), stack: '' };
  const text = [
    `Komunikat: ${message}`,
    `Wersja aplikacji: ${APP_VERSION}`,
    `Data: ${now.toISOString()}`,
    `Przeglądarka: ${navigator.userAgent}`,
    `Stos:\n${stack || 'brak'}`,
  ].join('\n');
  return removeSecrets(text, window.location.hash);
}
