import "server-only";
import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { clientKey, rateLimit } from "./ratelimit";
import { getCurrentUser, getSupabase } from "./supabase/server";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ error, ...extra }, { status });

/** Parse and validate a JSON body; returns a 400 response on failure. */
export async function parseBody<T>(req: Request, schema: ZodType<T>) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { error: fail(400, "invalid_json") } as const;
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { error: fail(400, "invalid_input", { issues: parsed.error.issues }) } as const;
  return { data: parsed.data } as const;
}

/** Require a signed-in user (verified server-side) and apply a per-user rate limit. */
export async function requireUser(req: Request, limitPerMinute = 60) {
  const supabase = await getSupabase();
  if (!supabase) return { error: fail(503, "auth_not_configured") } as const;
  const user = await getCurrentUser();
  if (!user) return { error: fail(401, "unauthorized") } as const;
  const rl = rateLimit(`${clientKey(req, user.id)}:${new URL(req.url).pathname}`, limitPerMinute, 60_000);
  if (!rl.ok) return { error: fail(429, "rate_limited") } as const;
  return { user, supabase } as const;
}
