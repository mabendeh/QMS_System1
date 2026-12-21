import { readFileSync } from "node:fs";
import path from "node:path";
import { createServerClient } from "@supabase/ssr";
import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { checkRoute, type RouteData } from "./lib/routes";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "./lib/supabase/env";

const intl = createIntlMiddleware(routing);

let routeData: RouteData | null = null;
function getRouteData(): RouteData | null {
  if (routeData) return routeData;
  try {
    const dir = path.join(process.cwd(), "data/generated");
    const surahs = JSON.parse(readFileSync(path.join(dir, "surahs.json"), "utf8")) as { verses: number }[];
    const roots = JSON.parse(readFileSync(path.join(dir, "roots.json"), "utf8")) as Record<string, unknown>;
    const particles = JSON.parse(readFileSync(path.join(dir, "particles.json"), "utf8")) as Record<string, unknown>;
    const patterns = JSON.parse(readFileSync(path.join(dir, "patterns.json"), "utf8")) as {
      refrains: { id: string }[];
      phrases: { id: string }[];
      rootPairs: { a: string; b: string }[];
    };
    routeData = {
      verseCounts: surahs.map((s) => s.verses),
      roots: new Set(Object.keys(roots)),
      particles: new Set(Object.keys(particles)),
      patterns: new Set([
        ...patterns.refrains.map((r) => `refrain|${r.id}`),
        ...patterns.phrases.map((p) => `phrase|${p.id}`),
        ...patterns.rootPairs.map((p) => `pair|${p.a}-${p.b}`),
      ]),
    };
  } catch {
    return null; // data not built: let the pages report the problem
  }
  return routeData;
}

function decode(seg: string) {
  try {
    return decodeURIComponent(seg);
  } catch {
    return "\u0000"; // malformed escape: never matches a route
  }
}

/**
 * 1. Locale routing (/ -> /ar, remembers NEXT_LOCALE).
 * 2. Real HTTP 404s for unknown routes, surahs, verses and roots (pages stream, so a
 *    notFound() during render alone could only produce a soft 404).
 * 3. Refreshes the Supabase auth session cookie, and redirects signed-out visitors away
 *    from /dashboard and /admin. This is a convenience only: authorization is enforced
 *    server-side in every protected page, action and API route.
 */
export default async function proxy(request: NextRequest) {
  const response = intl(request);
  if (response.status >= 300 && response.status < 400) return response; // locale redirect

  const [, locale, ...rest] = request.nextUrl.pathname.split("/");
  if (!routing.locales.includes(locale as never)) return response;
  const segments = rest.filter((s, i) => s !== "" || i < rest.length - 1).map(decode);

  const data = getRouteData();
  const check = data ? checkRoute(segments, data) : "ok";

  if (check === "not-found") {
    const notFound = NextResponse.rewrite(request.nextUrl, { status: 404 });
    response.cookies.getAll().forEach((c) => notFound.cookies.set(c));
    return notFound;
  }

  let signedIn = false;
  if (isSupabaseConfigured()) {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet, headers) => {
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
        },
      },
    });
    const { data: auth } = await supabase.auth.getUser();
    signedIn = Boolean(auth.user);
  }

  if (check === "protected" && !signedIn) {
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}/auth/login`;
    url.search = "";
    const redirect = NextResponse.redirect(url, 307);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export const config = {
  // Skip API routes, Next internals, and files with an extension.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
