import { z } from "zod";
import { fail, json, parseBody } from "@/lib/api";
import { getProvider } from "@/lib/ai";
import { retrieve } from "@/lib/ai/retrieval";
import { buildVerseAnalysisTurn, parseVerseAnalysis, VERSE_ANALYSIS_SYSTEM } from "@/lib/analysis/verse-analysis";
import { getStoredVerseAnalysis, saveVerseAnalysis } from "@/lib/analysis/verse-analysis-store";
import { getUserPlan } from "@/lib/billing/entitlements";
import { FREE_PLAN } from "@/lib/billing/plans";
import { aiMessagesLast24h } from "@/lib/billing/usage";
import { getSurah, getVerse } from "@/lib/quran/data";
import { clientKey, rateLimit } from "@/lib/ratelimit";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCurrentUser, getServiceSupabase } from "@/lib/supabase/server";

export const maxDuration = 300;

const Body = z.object({
  surah: z.number().int().min(1).max(114),
  ayah: z.number().int().min(1).max(286),
  locale: z.enum(["ar", "en"]),
});

const DAY = 24 * 60 * 60 * 1000;

/**
 * Returns the analysis of one verse: { analysis, cached }.
 * A saved analysis is returned to anyone. Generating a new one needs a signed-in user,
 * counts as one AI question against the plan's daily quota, and is then saved for everyone.
 */
export async function POST(req: Request) {
  const parsed = await parseBody(req, Body);
  if ("error" in parsed) return parsed.error;
  const { surah, ayah, locale } = parsed.data;

  const [verse, meta] = await Promise.all([getVerse(surah, ayah), getSurah(surah)]);
  if (!verse || !meta) return fail(404, "verse_not_found");

  const saved = await getStoredVerseAnalysis(surah, ayah, locale);
  if (saved) return json({ analysis: saved, cached: true });

  const provider = getProvider();
  if (!provider) return fail(503, "ai_not_configured");

  // --- Who is asking, and are they within their plan's quota? (same rules as the Companion) ---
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

  const docs = await retrieve({ question: "", verseKey: verse.key });
  const turn = buildVerseAnalysisTurn({
    verseKey: verse.key,
    surahName: `${meta.nameAr} (${meta.transliteration})`,
    revelation: meta.revelation,
    locale,
    docs,
  });

  let reply = "";
  let model = provider.model;
  try {
    for await (const ev of provider.stream({
      system: VERSE_ANALYSIS_SYSTEM,
      messages: [{ role: "user", content: turn }],
      maxTokens: 12000,
      signal: req.signal,
    })) {
      if (ev.type === "text") reply += ev.text;
      else model = ev.model;
    }
  } catch (err) {
    console.error("verse analysis failed", err);
    return fail(502, "provider_error");
  }

  const sections = parseVerseAnalysis(reply);
  if (!sections) {
    console.error("verse analysis reply was not valid", verse.key);
    return fail(502, "invalid_analysis");
  }

  if (user && db) await db.from("usage_records").insert({ user_id: user.id, feature: "ai_message", quantity: 1 });
  const stored = await saveVerseAnalysis({ surah, ayah, locale, sections, model, userId: user?.id ?? null });

  return json({
    analysis: { sections, model, verification: "draft", createdAt: new Date().toISOString() },
    cached: false,
    stored,
  });
}
