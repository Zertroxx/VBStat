// Jedno połączenie z Supabase, wspólne dla logowania i danych. Powstaje przy
// pierwszym użyciu.
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './project';

export const SESSION_KEY = 'vbstat:session'; // logowanie zapisuje tu biblioteka

let client: SupabaseClient | null = null;

export function getClient(): SupabaseClient {
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    // W adresie aplikacja trzyma nazwę ekranu, a nie dane logowania.
    auth: { detectSessionInUrl: false, storageKey: SESSION_KEY },
  });
  return client;
}
