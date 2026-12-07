/**
 * supabase.js — Creates and exports a single Supabase client instance.
 *
 * All other files import this client to talk to the database and storage.
 * The client uses the public anon key (not a secret) and relies on
 * Row Level Security (RLS) to protect data.
 *
 * Session persistence is automatic — the browser remembers the login
 * so Dad isn't asked to log in every time.
 */

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

/**
 * Creates the Supabase client.
 *
 * @returns {SupabaseClient} The configured Supabase client instance.
 */
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    // Persist the session in localStorage so the login survives page reloads
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});