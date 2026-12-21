import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await getSupabase();
  await supabase?.auth.signOut();
  const locale = new URL(req.url).searchParams.get("locale") === "en" ? "en" : "ar";
  return NextResponse.redirect(new URL(`/${locale}`, req.url), { status: 303 });
}
