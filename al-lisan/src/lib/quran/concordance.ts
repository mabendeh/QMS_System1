import "server-only";
import { normalizeArabic, stripDiacritics } from "./arabic";
import { getSurahs, getVerses } from "./data";

/**
 * Concordance and collocation over the Quranic corpus (the corpus-linguistics tools of
 * AntConc and Sketch Engine, applied to the Quran's own morphology).
 *
 * Every number is counted from the Quranic Arabic Corpus segmentation of the Tanzil text:
 * a hit is a word (or a run of words for a phrase) that matches the query, shown with its
 * neighbours (KWIC); collocates are the words found within a window around the hits, scored by
 * Dunning's log-likelihood against their frequency in the whole Quran. Association is not
 * meaning: the page says so, and lists the counts behind every score.
 */

export type Token = { i: number; s: number; a: number; w: number; text: string; norm: string; root: string | null; lemma: string | null; bareLemma: string | null; pos: string; coarse: string };

const bare = (s: string) => stripDiacritics(s).replace(/[ٱأإآ]/g, "ا");

let tokensCache: Promise<{ tokens: Token[]; surahWords: number[]; meccan: Set<number> }> | null = null;
/** The whole Quran as one flat list of words, in mushaf order. */
export function getTokens() {
  return (tokensCache ??= (async () => {
    const tokens: Token[] = [];
    const surahs = await getSurahs();
    const surahWords: number[] = [];
    const meccan = new Set(surahs.filter((s) => s.revelation === "meccan").map((s) => s.number));
    for (const s of surahs) {
      let n = 0;
      for (const v of await getVerses(s.number)) {
        v.words.forEach((w, k) => {
          const text = v.tanzilWords?.[k] ?? w.text;
          tokens.push({
            i: tokens.length,
            s: s.number,
            a: v.ayah,
            w: k + 1,
            text,
            norm: normalizeArabic(text).replace(/\s/g, ""),
            root: w.root ?? null,
            lemma: w.lemma ?? null,
            bareLemma: w.lemma ? bare(w.lemma) : null,
            pos: w.stem?.pos ?? "",
            coarse: w.stem?.coarse ?? "",
          });
          n++;
        });
      }
      surahWords.push(n);
    }
    return { tokens, surahWords, meccan };
  })());
}

export const BY = ["word", "root", "lemma", "phrase"] as const;
export type By = (typeof BY)[number];
export type ConcordanceQuery = { q: string; by: By; pos?: string; from?: number; to?: number; rev?: "meccan" | "medinan"; window?: number };

/** A word query: normalized letters; «*» stands for any letters (prefix, suffix or both). */
function wordMatcher(q: string): (t: Token) => boolean {
  const n = normalizeArabic(q).replace(/\s/g, "");
  if (!n.includes("*")) return (t) => t.norm === n;
  const re = new RegExp("^" + n.split("*").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
  return (t) => re.test(t.norm);
}

export type Hit = { s: number; a: number; w: number; start: number; end: number };

/** Hits of a query, in mushaf order. A phrase hit spans several words (start..end, token indexes). */
export async function findHits(query: ConcordanceQuery): Promise<Hit[]> {
  const { tokens, meccan } = await getTokens();
  const q = query.q.trim();
  if (!q) return [];
  const inScope = (t: Token) =>
    (!query.from || t.s >= query.from) && (!query.to || t.s <= query.to) && (!query.rev || (query.rev === "meccan") === meccan.has(t.s)) && (!query.pos || t.pos === query.pos || t.coarse === query.pos);
  const hits: Hit[] = [];
  if (query.by === "phrase") {
    const parts = q.split(/\s+/).filter(Boolean).map(wordMatcher);
    for (let i = 0; i + parts.length <= tokens.length; i++) {
      if (!inScope(tokens[i])) continue;
      let ok = true;
      for (let k = 0; k < parts.length && ok; k++) {
        const t = tokens[i + k];
        ok = t.s === tokens[i].s && t.a === tokens[i].a && parts[k](t);
      }
      if (ok) hits.push({ s: tokens[i].s, a: tokens[i].a, w: tokens[i].w, start: i, end: i + parts.length - 1 });
    }
    return hits;
  }
  const match: (t: Token) => boolean =
    query.by === "root"
      ? ((r) => (t) => t.root === r)(q.replace(/[\s\-ـ،,]/g, "").replace(/[ٱإآ]/g, "ا"))
      : query.by === "lemma"
        ? ((l) => (t) => t.bareLemma === l)(bare(q))
        : wordMatcher(q);
  for (const t of tokens) if (match(t) && inScope(t)) hits.push({ s: t.s, a: t.a, w: t.w, start: t.i, end: t.i });
  return hits;
}

export type Line = Hit & { left: string[]; match: string[]; right: string[] };

/** Key word in context: up to `span` words on each side, never crossing into another verse. */
export async function kwic(hits: Hit[], span = 6): Promise<Line[]> {
  const { tokens } = await getTokens();
  return hits.map((h) => {
    const same = (t: Token | undefined) => !!t && t.s === h.s && t.a === h.a;
    const left: string[] = [];
    for (let i = h.start - 1; i >= h.start - span && same(tokens[i]); i--) left.unshift(tokens[i].text);
    const right: string[] = [];
    for (let i = h.end + 1; i <= h.end + span && same(tokens[i]); i++) right.push(tokens[i].text);
    return { ...h, left, match: tokens.slice(h.start, h.end + 1).map((t) => t.text), right };
  });
}

export type Distribution = { bySurah: { s: number; n: number; per1000: number }[]; meccan: number; medinan: number; verses: number };

export async function distribution(hits: Hit[]): Promise<Distribution> {
  const { surahWords, meccan } = await getTokens();
  const by = new Map<number, number>();
  for (const h of hits) by.set(h.s, (by.get(h.s) ?? 0) + 1);
  const m = hits.filter((h) => meccan.has(h.s)).length;
  return {
    bySurah: [...by].map(([s, n]) => ({ s, n, per1000: (n / surahWords[s - 1]) * 1000 })).sort((x, y) => y.n - x.n || x.s - y.s),
    meccan: m,
    medinan: hits.length - m,
    verses: new Set(hits.map((h) => `${h.s}:${h.a}`)).size,
  };
}

export type Collocate = { lemma: string; root: string | null; example: string; observed: number; left: number; right: number; expected: number; ll: number; mi: number; corpus: number };

/**
 * Collocates by lemma within ±window words of the hits, inside the same verse. Scored by
 * Dunning's log-likelihood (G²) of the observed count against the count expected from the
 * lemma's frequency in the whole Quran; MI (log₂ observed/expected) is shown beside it.
 * Particles and pronouns are left out unless asked for, since they collocate with everything.
 */
export async function collocates(hits: Hit[], window = 3, opts: { particles?: boolean; min?: number; top?: number } = {}): Promise<Collocate[]> {
  const { tokens } = await getTokens();
  const N = tokens.length;
  const freq = new Map<string, number>();
  for (const t of tokens) if (t.lemma) freq.set(t.lemma, (freq.get(t.lemma) ?? 0) + 1);
  const hitTokens = new Set<number>();
  for (const h of hits) for (let i = h.start; i <= h.end; i++) hitTokens.add(i);
  const seen = new Map<string, { root: string | null; example: string; left: number; right: number }>();
  let windowSlots = 0;
  for (const h of hits) {
    const same = (t: Token | undefined) => !!t && t.s === h.s && t.a === h.a;
    const visit = (i: number, side: "left" | "right") => {
      const t = tokens[i];
      if (!same(t) || hitTokens.has(i)) return false;
      windowSlots++;
      if (!t.lemma || (!opts.particles && t.coarse === "P")) return true;
      const e = seen.get(t.lemma) ?? seen.set(t.lemma, { root: t.root, example: t.text, left: 0, right: 0 }).get(t.lemma)!;
      e[side]++;
      return true;
    };
    for (let i = h.start - 1; i >= h.start - window; i--) if (!visit(i, "left")) break;
    for (let i = h.end + 1; i <= h.end + window; i++) if (!visit(i, "right")) break;
  }
  const min = opts.min ?? 3;
  const out: Collocate[] = [];
  for (const [lemma, e] of seen) {
    const O = e.left + e.right;
    if (O < min) continue;
    const f = freq.get(lemma) ?? O;
    const E = (f * windowSlots) / N;
    // G² for the 2×2 table: [O, windowSlots−O] vs [f−O, N−windowSlots−(f−O)]
    const cells = [
      [O, E],
      [windowSlots - O, windowSlots - E],
      [f - O, f - E],
      [N - windowSlots - (f - O), N - windowSlots - (f - E)],
    ];
    const ll = 2 * cells.reduce((acc, [o, ex]) => (o > 0 && ex > 0 ? acc + o * Math.log(o / ex) : acc), 0);
    if (O <= E) continue; // only words that occur more than expected
    out.push({ lemma, root: e.root, example: e.example, observed: O, left: e.left, right: e.right, expected: E, ll, mi: Math.log2(O / E), corpus: f });
  }
  return out.sort((x, y) => y.ll - x.ll).slice(0, opts.top ?? 30);
}

/** Parse request parameters into a query; null when there is nothing to search. */
export function parseQuery(sp: Record<string, string | undefined>): ConcordanceQuery | null {
  const q = (sp.q ?? "").trim().slice(0, 120);
  if (!q) return null;
  const by = (BY as readonly string[]).includes(sp.by ?? "") ? (sp.by as By) : q.includes(" ") ? "phrase" : "word";
  const num = (x?: string) => (x && /^\d{1,3}$/.test(x) && Number(x) >= 1 && Number(x) <= 114 ? Number(x) : undefined);
  return {
    q,
    by,
    pos: sp.pos && /^[A-Z]{1,6}$/.test(sp.pos) ? sp.pos : undefined,
    from: num(sp.from),
    to: num(sp.to),
    rev: sp.rev === "meccan" || sp.rev === "medinan" ? sp.rev : undefined,
    window: sp.window && /^[1-5]$/.test(sp.window) ? Number(sp.window) : 3,
  };
}
