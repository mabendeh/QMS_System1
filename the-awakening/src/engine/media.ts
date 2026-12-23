import { z } from "zod";
import type { L } from "@/lib/l10n";

/**
 * Media framework. A cinematic slot always has an in-engine scene; a video may replace it
 * once a real, playable file exists. An asset that is not `ready` is never offered to players,
 * so the app cannot claim a video that was not made.
 */
export const providers = ["file", "youtube", "vimeo"] as const;
export const mediaSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,60}$/),
  slot: z.string().max(60),
  provider: z.enum(providers),
  ref: z.string().min(3).max(500),
  origin: z.enum(["original", "ai-generated", "licensed"]),
  objective_en: z.string().trim().min(10),
  objective_ar: z.string().trim().min(10),
  captions_en: z.string().max(500).nullable().optional(),
  captions_ar: z.string().max(500).nullable().optional(),
  status: z.enum(["draft", "ready"]),
});
export type Media = z.infer<typeof mediaSchema>;

export type Slot = { id: string; world: number; objective: L };
export const slots: Slot[] = [
  { id: "w1-intro", world: 1, objective: { en: "See routine from the outside before being asked about your own.", ar: "أن ترى الروتين من الخارج قبل أن تُسأل عن روتينك." } },
  { id: "w1-finale", world: 1, objective: { en: "Meet the same place again and notice what the viewer, not the place, has changed.", ar: "أن تلتقي المكان نفسه من جديد وتلاحظ أنّ ما تغيّر هو الناظر لا المكان." } },
];

/** Embeds are limited to known hosts and well-formed ids; anything else is refused. */
export function embedUrl(m: Pick<Media, "provider" | "ref">): string | null {
  if (m.provider === "youtube") return /^[\w-]{11}$/.test(m.ref) ? `https://www.youtube-nocookie.com/embed/${m.ref}` : null;
  if (m.provider === "vimeo") return /^\d{5,12}$/.test(m.ref) ? `https://player.vimeo.com/video/${m.ref}?dnt=1` : null;
  try {
    const u = new URL(m.ref);
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return /^\/media\/[\w./-]+$/.test(m.ref) && !m.ref.includes("..") ? m.ref : null;
  }
}
/** The video for a slot, preferring one captioned in the player's language. */
export function pickMedia(slot: string, list: Media[], locale: "en" | "ar"): Media | null {
  const ok = list.filter((m) => m.slot === slot && m.status === "ready" && embedUrl(m));
  return ok.find((m) => m[`captions_${locale}`]) ?? ok[0] ?? null;
}
