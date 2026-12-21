/**
 * Public Supabase settings (safe to expose to the browser).
 *
 * The app-specific names (NEXT_PUBLIC_ALLISAN_*) win over the generic ones. A hosting
 * add-on (for example Vercel's Supabase integration) injects the generic names for a
 * database of its own, which would silently point the site at the wrong project; the
 * app-specific names, set in .env.production, keep it on the project this app was set up on.
 */
export const supabaseUrl =
  process.env.NEXT_PUBLIC_ALLISAN_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey =
  process.env.NEXT_PUBLIC_ALLISAN_SUPABASE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "";

export const isSupabaseConfigured = () => Boolean(supabaseUrl && supabaseAnonKey);

/** The project ref in a Supabase URL (https://<ref>.supabase.co), or null. */
export function projectRef(url: string): string | null {
  return url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/)?.[1] ?? null;
}

/**
 * Whether a service-role key may be used with `url`. A legacy (JWT) key names its project
 * in the `ref` claim: a key for another project is refused, so a key injected for a
 * different database is treated as "not configured" instead of failing on every request.
 * Keys that do not name a project (sb_secret_...) cannot be checked and are accepted.
 */
export function serviceKeyMatchesProject(key: string, url: string): boolean {
  const parts = key.split(".");
  if (parts.length !== 3) return true;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    const ref = projectRef(url);
    return !payload.ref || !ref || payload.ref === ref;
  } catch {
    return true;
  }
}
