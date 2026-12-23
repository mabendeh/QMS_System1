import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { accountsOn, SCHEMA, supabaseKey, supabaseUrl } from "./env";

/** Acts as the signed-in person; row level security applies. No service-role key exists in this app. */
export async function getSupabase() {
  if (!accountsOn()) return null;
  const jar = await cookies();
  return createServerClient(supabaseUrl, supabaseKey, {
    db: { schema: SCHEMA },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => {
        try {
          all.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          /* Server Components cannot set cookies; src/proxy.ts refreshes the session. */
        }
      },
    },
  });
}

export type Role = "player" | "editor" | "reviewer" | "admin";
/** The verified user and role. Creates the profile on first sight. Cached for one request. */
export const getMe = cache(async (): Promise<{ id: string; role: Role } | null> => {
  const db = await getSupabase();
  if (!db) return null;
  const { data } = await db.auth.getUser();
  if (!data.user) return null;
  const { data: row, error } = await db.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (!row && !error) await db.from("profiles").insert({ id: data.user.id });
  return { id: data.user.id, role: (row?.role as Role | undefined) ?? "player" };
});
