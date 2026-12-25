// Projekt Supabase. Ten klucz jest publiczny z założenia: widzi go każdy, kto
// otworzy aplikację. Danych pilnują reguły w bazie (docs/BAZA.md, punkt 1).
// Klucza "secret" ani "service_role" nie wolno tu nigdy wpisać.
export const SUPABASE_URL = 'https://yrgdwxvlngdmotpgjczd.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_VtzA-6DuInR4hYx-6bJCSw_8BufA3M0';

// Pod jakim adresem działa opublikowana aplikacja. Zaczynają się nim linki do
// drużyn, także skopiowane w wersji uruchomionej na własnym komputerze. Zmiana
// adresu psuje linki, które już rozesłano.
export const PUBLIC_ADDRESS = 'https://vbstat.vbstat-app.workers.dev';
