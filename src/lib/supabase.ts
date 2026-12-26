import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.ts';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

/**
 * True only when both public Supabase environment variables are configured.
 * The existing Relay preview UI continues to work cleanly while false.
 */
export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    /^https?:\/\//i.test(supabaseUrl),
);

/**
 * Shared Supabase browser client.
 * Uses the public anon key only — Row Level Security (RLS) enforces all access rules.
 * Never expose a service_role key in client-side code or VITE_* variables.
 */
export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

/**
 * Throws a clear error if a caller requires an active Supabase connection
 * before environment variables have been configured.
 */
export function requireSupabase(): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment variables.',
    );
  }
  return supabase;
}
