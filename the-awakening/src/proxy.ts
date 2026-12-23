import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isLocale, type Locale } from "@/lib/l10n";
import { accountsOn, supabaseKey, supabaseUrl } from "@/lib/supabase/env";

const COOKIE = "AWAKENING_LOCALE";
const preferred = (req: NextRequest): Locale => {
  const saved = req.cookies.get(COOKIE)?.value;
  if (isLocale(saved)) return saved;
  for (const part of (req.headers.get("accept-language") ?? "").split(",")) {
    const l = part.trim().slice(0, 2).toLowerCase();
    if (isLocale(l)) return l;
  }
  return "en";
};

/** Language routing, and refreshing the session cookie. Authorisation happens in pages, actions and the database. */
export default async function proxy(req: NextRequest) {
  const first = req.nextUrl.pathname.split("/")[1];
  if (!isLocale(first)) {
    const url = req.nextUrl.clone();
    url.pathname = `/${preferred(req)}${url.pathname === "/" ? "" : url.pathname}`;
    return NextResponse.redirect(url);
  }
  let res = NextResponse.next({ request: req });
  if (accountsOn()) {
    const db = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (all) => {
          all.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          all.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    });
    await db.auth.getUser();
  }
  res.cookies.set(COOKIE, first, { maxAge: 31536000, sameSite: "lax", path: "/" });
  return res;
}
export const config = { matcher: ["/((?!api|_next|_vercel|media|.*\\..*).*)"] };
