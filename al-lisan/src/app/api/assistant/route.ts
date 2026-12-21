import { z } from "zod";
import { fail, parseBody } from "@/lib/api";
import { getProvider } from "@/lib/ai";
import { buildUserTurn, SYSTEM_PROMPT } from "@/lib/ai/prompts";
import type { ChatTurn } from "@/lib/ai/provider";
import { retrieve, verifyCitations } from "@/lib/ai/retrieval";
import { getUserPlan } from "@/lib/billing/entitlements";
import { aiMessagesLast24h } from "@/lib/billing/usage";
import { FREE_PLAN } from "@/lib/billing/plans";
import { clientKey, rateLimit } from "@/lib/ratelimit";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCurrentUser, getServiceSupabase } from "@/lib/supabase/server";

export const maxDuration = 300;

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8000) }))
    .min(1)
    .max(30)
    .refine((m) => m[m.length - 1].role === "user", "last message must be from the user"),
  locale: z.enum(["ar", "en"]),
  verseKey: z
    .string()
    .regex(/^\d{1,3}:\d{1,3}$/)
    .nullish(),
  conversationId: z.string().uuid().nullish(),
});

const DAY = 24 * 60 * 60 * 1000;

/**
 * Streams an answer as NDJSON lines:
 *   {"type":"meta","docs":[...],"usage":{"used":n,"limit":n},"conversationId":...}
 *   {"type":"text","text":"..."}            (many)
 *   {"type":"done","citations":[{id,verified}],"model":...}
 *   {"type":"error","error":"..."}          (if the provider fails mid-stream)
 */
export async function POST(req: Request) {
  const provider = getProvider();
  if (!provider) return fail(503, "ai_not_configured");

  const parsed = await parseBody(req, Body);
  if ("error" in parsed) return parsed.error;
  const { messages, locale, verseKey, conversationId } = parsed.data;
  const question = messages[messages.length - 1].content;
  if (question.length > 4000) return fail(400, "question_too_long");

  // --- Who is asking, and are they within their plan's quota? (server-side) ---
  const user = await getCurrentUser();
  const db = getServiceSupabase();
  let used = 0;
  let limit = FREE_PLAN.entitlements.aiMessagesPerDay;

  if (user) {
    const plan = await getUserPlan(user.id);
    limit = plan.entitlements.aiMessagesPerDay;
    if (!db) return fail(503, "usage_metering_not_configured");
    used = await aiMessagesLast24h(user.id);
    if (used >= limit) return fail(429, "quota_exceeded", { used, limit });
  } else if (isSupabaseConfigured() || process.env.AI_ALLOW_ANONYMOUS !== "true") {
    return fail(401, "unauthorized");
  } else {
    // Local development without auth (AI_ALLOW_ANONYMOUS=true): per-IP daily limit.
    const rl = rateLimit(`${clientKey(req)}:ai`, limit, DAY);
    if (!rl.ok) return fail(429, "quota_exceeded", { used: limit, limit });
    used = limit - rl.remaining - 1;
  }
  const burst = rateLimit(`${clientKey(req, user?.id)}:ai-burst`, 6, 60_000);
  if (!burst.ok) return fail(429, "rate_limited");

  // --- Retrieval ---
  const docs = await retrieve({ question, verseKey });
  const history: ChatTurn[] = messages.slice(-11, -1);
  const turns: ChatTurn[] = [...history, { role: "user", content: buildUserTurn({ question, docs, locale, verseKey }) }];

  // --- Persist the user's message (service role: quotas/citations cannot be forged) ---
  let convId = conversationId ?? null;
  if (user && db) {
    if (convId) {
      const { data } = await db.from("ai_conversations").select("id").eq("id", convId).eq("user_id", user.id).maybeSingle();
      if (!data) convId = null;
    }
    if (!convId) {
      const { data } = await db
        .from("ai_conversations")
        .insert({ user_id: user.id, title: question.slice(0, 120), context_verse: verseKey ?? null })
        .select("id")
        .single();
      convId = data?.id ?? null;
    }
    if (convId) {
      await db.from("ai_messages").insert({ conversation_id: convId, user_id: user.id, role: "user", content: question, locale });
    }
  }

  const encoder = new TextEncoder();
  const line = (o: unknown) => encoder.encode(JSON.stringify(o) + "\n");

  const body = new ReadableStream({
    async start(controller) {
      controller.enqueue(
        line({
          type: "meta",
          conversationId: convId,
          usage: { used: used + 1, limit },
          docs: docs.map((d) => ({ id: d.id, title: d.title, sourceId: d.sourceId })),
        }),
      );
      let answer = "";
      try {
        for await (const ev of provider.stream({ system: SYSTEM_PROMPT, messages: turns, maxTokens: 16000, signal: req.signal })) {
          if (ev.type === "text") {
            answer += ev.text;
            controller.enqueue(line(ev));
          } else {
            const citations = verifyCitations(answer, docs);
            if (user && db) {
              await db.from("usage_records").insert({ user_id: user.id, feature: "ai_message", quantity: 1 });
              if (convId) {
                const { data: msg } = await db
                  .from("ai_messages")
                  .insert({
                    conversation_id: convId,
                    user_id: user.id,
                    role: "assistant",
                    content: answer,
                    locale,
                    model: ev.model,
                    input_tokens: ev.inputTokens,
                    output_tokens: ev.outputTokens,
                  })
                  .select("id")
                  .single();
                if (msg && citations.length) {
                  await db.from("ai_citations").insert(
                    citations.map((c) => ({
                      message_id: msg.id,
                      doc_id: c.id,
                      source_id: c.sourceId && c.sourceId !== "editorial" ? c.sourceId : null,
                      verified: c.verified,
                    })),
                  );
                }
              }
            }
            controller.enqueue(line({ type: "done", citations, model: ev.model, stopReason: ev.stopReason }));
          }
        }
      } catch (err) {
        if (!req.signal.aborted) {
          console.error("assistant stream failed", err);
          controller.enqueue(line({ type: "error", error: "provider_error" }));
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(body, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
