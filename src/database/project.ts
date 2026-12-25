// Projekt Supabase. Ten klucz jest publiczny z założenia: widzi go każdy, kto
// otworzy aplikację. Danych pilnują reguły w bazie (docs/BAZA.md, punkt 1).
// Klucza "secret" ani "service_role" nie wolno tu nigdy wpisać.
export const SUPABASE_URL = 'https://yrgdwxvlngdmotpgjczd.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_VtzA-6DuInR4hYx-6bJCSw_8BufA3M0';

// Pod jakim adresem będzie strona dla oglądających. null: aplikacja nie jest
// jeszcze opublikowana, więc link prowadzi do tego komputera.
export const PUBLIC_ADDRESS: string | null = null;
