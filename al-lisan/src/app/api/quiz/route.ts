import { z } from "zod";
import { fail, json, parseBody } from "@/lib/api";
import { buildRootQuiz, scoreQuiz } from "@/lib/learn/quiz";
import { clientKey, rateLimit } from "@/lib/ratelimit";
import { getCurrentUser, getSupabase } from "@/lib/supabase/server";

const Body = z.object({
  surah: z.number().int().min(1).max(114),
  seed: z.number().int().min(0).max(2_000_000_000),
  answers: z.array(z.string().max(8).nullable()).max(20),
});

/**
 * Scores a root quiz. The quiz is rebuilt on the server from (surah, seed), so the score cannot be
 * forged by the client. Signed-in users get the result saved (RLS: own rows only); `saved` says
 * truthfully whether that happened.
 */
export async function POST(req: Request) {
  const body = await parseBody(req, Body);
  if ("error" in body) return body.error;
  const user = await getCurrentUser();
  if (!rateLimit(`${clientKey(req, user?.id)}:quiz`, 30, 60_000).ok) return fail(429, "rate_limited");

  const quiz = await buildRootQuiz(body.data.surah, body.data.seed);
  if (!quiz) return fail(400, "quiz_unavailable");
  const result = scoreQuiz(quiz, body.data.answers);

  let saved = false;
  const supabase = user ? await getSupabase() : null;
  if (user && supabase) {
    const { error } = await supabase.from("quiz_results").insert({
      user_id: user.id,
      quiz_kind: "root",
      score: result.score,
      total: result.total,
      details: { surah: quiz.surah, seed: quiz.seed, results: result.results },
    });
    saved = !error;
  }
  return json({ ...result, saved, signedIn: Boolean(user) });
}
