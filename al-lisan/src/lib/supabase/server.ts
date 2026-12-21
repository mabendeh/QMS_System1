import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { isSupabaseConfigured, serviceKeyMatchesProject, supabaseAnonKey, supabaseUrl } from "./env";

/** Request-scoped client acting as the signed-in user (RLS applies). Null if not configured. */
export async function getSupabase() {
  if (!isSupabaseConfigured()) return null;
  const cookieStore = await cookies();
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are refreshed by src/proxy.ts instead.
        }
      },
    },
  });
}

/** The verified current user (validated with the Supabase Auth server), or null. */
export async function getCurrentUser() {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

/**
 * Service-role client for trusted server tasks only (Stripe webhooks, usage metering).
 * Bypasses RLS — never import from client code.
 */
export function getServiceSupabase() {
  const key = process.env.ALLISAN_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !key || !serviceKeyMatchesProject(key, supabaseUrl)) return null;
  return createAdminClient(supabaseUrl, key, { auth: { persistSession: false } });
}
