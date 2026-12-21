import { NextResponse } from "next/server";
import { z } from "zod";
import { getTafsir } from "@/lib/tafsir/fetch";
import { getTafsirSource } from "@/lib/tafsir/sources";

const Query = z.object({ id: z.string().max(40), s: z.coerce.number().int().min(1).max(114), a: z.coerce.number().int().min(1).max(286) });

/**
 * One classical tafsir's comment on one verse, loaded when the reader opens its tab, so a verse
 * page carries one text instead of nine. The texts are pinned to a release and never change, so
 * responses are cached at the edge for a month.
 */
export async function GET(req: Request) {
  const q = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const source = getTafsirSource(q.data.id);
  if (!source) return NextResponse.json({ error: "unknown_tafsir" }, { status: 404 });
  const r = await getTafsir(source, q.data.s, q.data.a);
  return NextResponse.json(
    { id: source.id, text: r.text, filedUnder: r.filedUnder },
    { headers: { "Cache-Control": "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400" } },
  );
}
