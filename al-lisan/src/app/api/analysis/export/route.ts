import { fail } from "@/lib/api";
import { normalizeParams, reportKey, reportToMarkdown } from "@/lib/analysis/report";
import { buildAnalysisInput, getVerseCounts } from "@/lib/analysis/report-input";
import { getStoredReport, getVerifiedPassages } from "@/lib/analysis/report-store";
import { NO_VERIFIED_SOURCE } from "@/lib/shahrour/library";

/**
 * Export a report: ?surah=&from=&to=&window=&depth=&lenses=&strict=&locale=&format=json|md
 * JSON carries the request, the computed facts and the saved commentary (or null).
 */
export async function GET(req: Request) {
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const params = normalizeParams(q, await getVerseCounts());
  if (!params) return fail(404, "range_not_found");
  const input = await buildAnalysisInput(params, { passages: await getVerifiedPassages() });
  if (!input) return fail(404, "range_not_found");
  const stored = await getStoredReport(params);
  const name = `al-lisan-${params.surah}-${params.from}-${params.to}-${params.locale}`;

  if (q.format === "md") {
    return new Response(reportToMarkdown(params, input.facts, stored, NO_VERIFIED_SOURCE), {
      headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="${name}.md"` },
    });
  }
  return new Response(JSON.stringify({ key: reportKey(params), request: params, facts: input.facts, commentary: stored }, null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${name}.json"` },
  });
}
