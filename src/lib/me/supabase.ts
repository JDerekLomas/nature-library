"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Accounts switch on once the Supabase keys are in the environment. */
export const ACCOUNTS_ON = !!(URL && KEY);

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!ACCOUNTS_ON) throw new Error("Accounts are not configured");
  return (client ??= createBrowserClient(URL!, KEY!));
}

/** Which sign-in providers are switched on in Supabase, so a button never leads to "provider is not enabled". */
export async function enabledProviders(): Promise<Record<string, boolean>> {
  if (!ACCOUNTS_ON) return {};
  try {
    const r = await fetch(`${URL}/auth/v1/settings`, { headers: { apikey: KEY! } });
    return (await r.json()).external ?? {};
  } catch {
    return {};
  }
}

/**
 * The id the accounts service will act for right now, or null. Null covers "signed out" and also "the sign-in token
 * has expired and cannot be renewed yet" (no signal): in that state requests go out anonymously and row-level security
 * answers with empty lists rather than errors, so nothing read then may be trusted, and nothing may be written.
 * Never waits long: with no connectivity the client's own retry would hold a page for many seconds.
 */
export async function sessionUid(ms = 4000): Promise<string | null> {
  if (!ACCOUNTS_ON) return null;
  try {
    const got = await Promise.race([sb().auth.getSession(), new Promise<null>((res) => setTimeout(() => res(null), ms))]);
    return got?.data.session?.user.id ?? null;
  } catch {
    return null;
  }
}
