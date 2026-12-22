import { NextResponse } from "next/server";
import { findHits, kwic, parseQuery } from "@/lib/quran/concordance";

/** Concordance export: every hit as a CSV row (reference, words before, match, words after). */
export async function GET(req: Request) {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const q = parseQuery(sp);
  if (!q) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  const lines = await kwic((await findHits(q)).slice(0, 5000), 8);
  const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = ["surah,ayah,word,before,match,after", ...lines.map((l) => [l.s, l.a, l.w, cell(l.left.join(" ")), cell(l.match.join(" ")), cell(l.right.join(" "))].join(","))];
  return new NextResponse("\ufeff" + rows.join("\n") + "\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="concordance-${q.by}.csv"`,
      "Cache-Control": "public, s-maxage=86400",
    },
  });
}
