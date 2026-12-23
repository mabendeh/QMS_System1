import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { GameProvider, type Platform } from "@/game/context";
import { noLive } from "@/game/live";
import { EvidencePage, JournalPage, MapPage, MethodPage, Opening, Shell } from "@/game/pages";
import { World1 } from "@/game/World1";
import { dirOf, type Locale } from "@/lib/l10n";

/** The same game without a server: one HTML file, routed by plain hashes such as #ar-map. */
const pages = { "/": Opening, "/map": MapPage, "/evidence": EvidencePage, "/method": MethodPage, "/journal": JournalPage, "/world/1": World1 };
type Path = keyof typeof pages;
type Route = { locale: Locale; path: Path };
const href = (l: Locale, p: string) => `#${l}${p === "/" ? "" : p.replaceAll("/", "-")}`;
const routes = new Map((["en", "ar"] as const).flatMap((locale) => (Object.keys(pages) as Path[]).map((path) => [href(locale, path), { locale, path }] as const)));
const start = (): Route => routes.get(location.hash) ?? { locale: navigator.language.startsWith("ar") ? "ar" : "en", path: "/" };

function App() {
  const [route, setRoute] = useState(start);
  useEffect(() => {
    // An unknown hash, such as the skip link's #main, is an ordinary jump within the page.
    const go = () => { const r = routes.get(location.hash); if (r) { setRoute(r); scrollTo(0, 0); } };
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, []);
  const { locale, path } = route;
  useEffect(() => { document.documentElement.lang = locale; document.documentElement.dir = dirOf(locale); }, [locale]);
  const platform = useMemo<Platform>(() => ({
    path, sandbox: true,
    localeHref: (l) => href(l, path),
    Link: ({ href: to, children, ...rest }) => <a href={href(locale, to)} {...rest}>{children}</a>,
  }), [locale, path]);
  const Page = pages[path];
  return <GameProvider locale={locale} data={noLive} platform={platform}><Shell><Page key={path} /></Shell></GameProvider>;
}
createRoot(document.getElementById("root")!).render(<App />);
