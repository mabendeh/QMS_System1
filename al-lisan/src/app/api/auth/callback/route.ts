import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";

/** Email confirmation / password-recovery / OAuth return: exchanges the code for a session. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const nextParam = url.searchParams.get("next") ?? "/ar/dashboard";
  // Only allow same-site relative redirects.
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/ar/dashboard";
  const supabase = await getSupabase();
  if (code && supabase) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  return NextResponse.redirect(new URL("/ar/auth/login?error=callback", url.origin));
}
