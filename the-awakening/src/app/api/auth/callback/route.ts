import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";

/** Return point for email confirmation and password reset. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const db = await getSupabase();
  if (code && db && !(await db.auth.exchangeCodeForSession(code)).error) return NextResponse.redirect(new URL(next, url.origin));
  return NextResponse.redirect(new URL(`/${next.slice(1, 3)}/auth?error=link`, url.origin));
}
