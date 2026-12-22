import { categoryById } from "./atlas/taxonomy";
/**
 * Pure route validation used by the proxy so that unknown URLs get a real HTTP 404
 * (pages stream, so a notFound() thrown during render can only produce a "soft" 404).
 * Pages still call notFound() themselves; this is the fast, status-code-correct path.
 */

export type RouteData = {
  /** verses per surah, index 0 = surah 1 */
  verseCounts: number[];
  /** set of known roots (Arabic letters, unspaced) */
  roots: Set<string>;
  /** set of "<POS>|<lemma>" particle keys */
  particles: Set<string>;
  /** set of "<kind>|<id>" pattern keys, kind = refrain | phrase | pair */
  patterns: Set<string>;
};

const STATIC = new Set(["", "quran", "particles", "patterns", "learn", "search", "sources", "pricing", "assistant", "analysis", "compare", "library", "secrets", "topics", "study", "promises", "concordance", "atlas", "dashboard", "admin"]);
const AUTH = new Set(["login", "signup", "forgot", "update-password"]);
const PROTECTED = new Set(["dashboard", "admin"]);

const isPositiveInt = (s: string) => /^[1-9][0-9]{0,2}$/.test(s);

export type RouteCheck = "ok" | "not-found" | "protected";

/** `segments` is the path after the locale, already URI-decoded, e.g. ["quran","96","1"]. */
export function checkRoute(segments: string[], data: RouteData): RouteCheck {
  const [head = "", a, b, ...rest] = segments;
  if (rest.length) return "not-found";

  if (head === "quran") {
    if (a === undefined) return "ok";
    if (a === "surahs") return b === undefined ? "ok" : "not-found";
    if (!isPositiveInt(a)) return "not-found";
    const n = Number(a);
    if (n > data.verseCounts.length) return "not-found";
    if (b === undefined) return "ok";
    if (!isPositiveInt(b)) return "not-found";
    return Number(b) <= data.verseCounts[n - 1] ? "ok" : "not-found";
  }
  if (head === "root") {
    if (a === undefined || b !== undefined) return "not-found";
    return data.roots.has(a) ? "ok" : "not-found";
  }
  if (head === "particles" && a !== undefined) {
    return b !== undefined && data.particles.has(`${a}|${b}`) ? "ok" : "not-found";
  }
  if (head === "patterns" && a !== undefined) {
    return b !== undefined && data.patterns.has(`${a}|${b}`) ? "ok" : "not-found";
  }
  if (head === "atlas" && a !== undefined) {
    const cat = categoryById.get(a);
    if (!cat) return "not-found";
    return b === undefined || cat.concepts.some((c) => c.id === `${a}.${b}`) ? "ok" : "not-found";
  }
  if (head === "admin" && a === "research") return b === undefined ? "protected" : "not-found";
  if (head === "auth") {
    return a !== undefined && b === undefined && AUTH.has(a) ? "ok" : "not-found";
  }
  if (STATIC.has(head) && a === undefined) return PROTECTED.has(head) ? "protected" : "ok";
  return "not-found";
}
