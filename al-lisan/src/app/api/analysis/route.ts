import { z } from "zod";
import { fail, json, parseBody } from "@/lib/api";
import { getProvider } from "@/lib/ai";
import { buildReportTurn, DEPTH_LIMITS, normalizeParams, parseRawReport, REPORT_SYSTEM, validateReport } from "@/lib/analysis/report";
import { buildAnalysisInput, getVerseCounts } from "@/lib/analysis/report-input";
import { getStoredReport, getVerifiedPassages, saveReport } from "@/lib/analysis/report-store";
import { getUserPlan } from "@/lib/billing/entitlements";
import { FREE_PLAN } from "@/lib/billing/plans";
import { aiMessagesLast24h } from "@/lib/billing/usage";
import { clientKey, rateLimit } from "@/lib/ratelimit";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCurrentUser, getServiceSupabase } from "@/lib/supabase/server";

export const maxDuration = 300;

const Body = z.object({
  surah: z.number().int(),
  from: z.number().int(),
  to: z.number().int(),
  window: z.number().int().optional(),
  depth: z.enum(["quick", "deep", "research"]).optional(),
  lenses: z.boolean().optional(),
  strict: z.boolean().optional(),
  locale: z.enum(["ar", "en"]),
});

const DAY = 24 * 60 * 60 * 1000;

/**
 * Returns the commentary of an analysis report: { report, cached }.
 * A saved report is returned to anyone. Generating one needs a signed-in user, counts as
 * one AI question against the plan's daily quota, and is then saved for everyone.
 * The model's reply is checked by validateReport before it is returned or saved.
 */
export async function POST(req: Request) {
  const parsed = await parseBody(req, Body);
  if ("error" in parsed) return parsed.error;
  const verseCounts = await getVerseCounts();
  const params = normalizeParams(parsed.data, verseCounts);
  if (!params) return fail(404, "range_not_found");

  const saved = await getStoredReport(params);
  if (saved) return json({ report: saved, cached: true });

  const provider = getProvider();
  if (!provider) return fail(503, "ai_not_configured");

  const user = await getCurrentUser();
  const db = getServiceSupabase();
  if (user) {
    if (!db) return fail(503, "usage_metering_not_configured");
    const limit = (await getUserPlan(user.id)).entitlements.aiMessagesPerDay;
    const used = await aiMessagesLast24h(user.id);
    if (used >= limit) return fail(429, "quota_exceeded", { used, limit });
  } else if (isSupabaseConfigured() || process.env.AI_ALLOW_ANONYMOUS !== "true") {
    return fail(401, "unauthorized");
  } else {
    const limit = FREE_PLAN.entitlements.aiMessagesPerDay;
    if (!rateLimit(`${clientKey(req)}:ai`, limit, DAY).ok) return fail(429, "quota_exceeded", { used: limit, limit });
  }
  if (!rateLimit(`${clientKey(req, user?.id)}:ai-burst`, 6, 60_000).ok) return fail(429, "rate_limited");

  const input = await buildAnalysisInput(params, { passages: await getVerifiedPassages() });
  if (!input) return fail(404, "range_not_found");

  let reply = "";
  let model = provider.model;
  try {
    for await (const ev of provider.stream({
      system: REPORT_SYSTEM,
      messages: [{ role: "user", content: buildReportTurn({ params, facts: input.facts, docs: input.docs }) }],
      maxTokens: DEPTH_LIMITS[params.depth].maxTokens,
      signal: req.signal,
    })) {
      if (ev.type === "text") reply += ev.text;
      else model = ev.model;
    }
  } catch (err) {
    console.error("analysis report failed", err);
    return fail(502, "provider_error");
  }

  const raw = parseRawReport(reply);
  if (!raw) {
    console.error("analysis reply was not a valid report", params.surah, params.from, params.to);
    return fail(502, "invalid_report");
  }
  const report = validateReport(raw, {
    docIds: new Set(input.docs.map((d) => d.id)),
    facts: input.facts,
    verseCounts,
    lenses: params.lenses,
    strict: params.strict,
  });

  if (user && db) await db.from("usage_records").insert({ user_id: user.id, feature: "ai_message", quantity: 1 });
  const stored = await saveReport(params, report, model, user?.id ?? null);

  return json({ report: { report, model, verification: "draft", createdAt: new Date().toISOString() }, cached: false, stored });
}
