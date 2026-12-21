/**
 * Loads the generated Quran data (npm run data:build) into PostgreSQL/Supabase.
 *
 *   DATABASE_URL=postgres://... npm run db:seed-quran
 *
 * Use the Supabase "direct connection" string (Project Settings → Database). Idempotent:
 * existing rows are replaced inside a single transaction.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import type { RawVerse, RootEntry, SurahMeta } from "../src/lib/quran/types";

const GEN = path.join(process.cwd(), "data/generated");
const read = <T>(f: string): T => JSON.parse(readFileSync(path.join(GEN, f), "utf8"));
const SOURCE = "qac-morphology-0.4";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL");
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const surahs = read<SurahMeta[]>("surahs.json");
  const roots = read<Record<string, RootEntry>>("roots.json");

  try {
    await client.query("begin");
    await client.query(
      "truncate public.morphology_segments, public.words, public.lemmas, public.roots, public.verses, public.surahs cascade",
    );

    await client.query(
      `insert into public.surahs (number, name_ar, transliteration, name_en, revelation, verse_count)
       select * from unnest($1::smallint[], $2::text[], $3::text[], $4::text[], $5::text[], $6::smallint[])`,
      [
        surahs.map((s) => s.number),
        surahs.map((s) => s.nameAr),
        surahs.map((s) => s.transliteration),
        surahs.map((s) => s.nameEn),
        surahs.map((s) => s.revelation),
        surahs.map((s) => s.verses),
      ],
    );

    const rootList = Object.entries(roots);
    await client.query(
      `insert into public.roots (root, occurrence_count) select * from unnest($1::text[], $2::int[])`,
      [rootList.map(([r]) => r), rootList.map(([, e]) => e.count)],
    );

    // Lemmas (with their root, where the corpus gives one).
    const lemmaKeys = new Map<string, { lemma: string; root: string | null }>();
    for (let s = 1; s <= 114; s++) {
      for (const v of read<RawVerse[]>(`surah/${s}.json`)) {
        for (const w of v.words) {
          for (const [, , f] of w.segs) {
            const feats = f.split("|");
            const lem = feats.find((x) => x.startsWith("LEM:"))?.slice(4);
            if (!lem) continue;
            const root = feats.find((x) => x.startsWith("ROOT:"))?.slice(5) ?? null;
            lemmaKeys.set(`${lem}|${root ?? ""}`, { lemma: lem, root });
          }
        }
      }
    }
    const lemmaArr = [...lemmaKeys.values()];
    const { rows: lemmaRows } = await client.query<{ id: string; lemma: string; root: string | null }>(
      `insert into public.lemmas (lemma, root) select * from unnest($1::text[], $2::text[]) returning id, lemma, root`,
      [lemmaArr.map((l) => l.lemma), lemmaArr.map((l) => l.root)],
    );
    const lemmaId = new Map(lemmaRows.map((r) => [`${r.lemma}|${r.root ?? ""}`, Number(r.id)]));

    let verses = 0;
    let words = 0;
    let segments = 0;
    for (let s = 1; s <= 114; s++) {
      const data = read<RawVerse[]>(`surah/${s}.json`);
      const V = { s: [] as number[], a: [] as number[], t: [] as string[] };
      const W = { s: [] as number[], a: [] as number[], p: [] as number[], t: [] as string[], r: [] as (string | null)[], l: [] as (number | null)[] };
      const S = { s: [] as number[], a: [] as number[], p: [] as number[], g: [] as number[], f: [] as string[], c: [] as string[], x: [] as string[], vf: [] as (number | null)[] };
      for (const v of data) {
        V.s.push(s); V.a.push(v.a);
        V.t.push(v.words.map((w) => w.segs.map((g) => g[0]).join("")).join(" "));
        for (const w of v.words) {
          let root: string | null = null;
          let lid: number | null = null;
          w.segs.forEach(([form, tag, f], i) => {
            const feats = f.split("|");
            const r = feats.find((x) => x.startsWith("ROOT:"))?.slice(5) ?? null;
            const lem = feats.find((x) => x.startsWith("LEM:"))?.slice(4);
            if (r && !root) root = r;
            if (lem && (r || lid === null)) lid = lemmaId.get(`${lem}|${r ?? ""}`) ?? lid;
            const vf = feats.find((x) => x.startsWith("VF:"));
            S.s.push(s); S.a.push(v.a); S.p.push(w.n); S.g.push(i + 1);
            S.f.push(form); S.c.push(tag); S.x.push(f); S.vf.push(vf ? Number(vf.slice(3)) : null);
          });
          W.s.push(s); W.a.push(v.a); W.p.push(w.n);
          W.t.push(w.segs.map((g) => g[0]).join("")); W.r.push(root); W.l.push(lid);
        }
      }
      await client.query(
        `insert into public.verses (surah, ayah, text_uthmani, text_source)
         select s, a, t, $4 from unnest($1::smallint[], $2::smallint[], $3::text[]) as x(s, a, t)`,
        [V.s, V.a, V.t, SOURCE],
      );
      await client.query(
        `insert into public.words (surah, ayah, position, text_uthmani, root, lemma_id)
         select * from unnest($1::smallint[], $2::smallint[], $3::smallint[], $4::text[], $5::text[], $6::bigint[])`,
        [W.s, W.a, W.p, W.t, W.r, W.l],
      );
      await client.query(
        `insert into public.morphology_segments (surah, ayah, position, segment, form, coarse_tag, features, verb_form, source_id)
         select s, a, p, g, f, c, x, vf, $9 from unnest($1::smallint[], $2::smallint[], $3::smallint[], $4::smallint[],
           $5::text[], $6::text[], $7::text[], $8::smallint[]) as u(s, a, p, g, f, c, x, vf)`,
        [S.s, S.a, S.p, S.g, S.f, S.c, S.x, S.vf, SOURCE],
      );
      verses += V.s.length;
      words += W.s.length;
      segments += S.s.length;
    }
    await client.query("commit");
    console.log(`db:seed-quran ok — ${verses} verses, ${words} words, ${segments} segments, ${rootList.length} roots`);
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
