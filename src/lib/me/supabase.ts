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
