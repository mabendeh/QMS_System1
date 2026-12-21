"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, getSupabase } from "@/lib/supabase/server";

const PlanUpdate = z.object({
  id: z.enum(["explorer", "researcher", "scholar"]),
  price_monthly_usd: z.coerce.number().min(0).max(10000),
  price_yearly_usd: z.coerce.number().min(0).max(100000),
  ai_per_day: z.coerce.number().int().min(0).max(100000),
  stripe_price_monthly: z.string().trim().max(200).optional(),
  stripe_price_yearly: z.string().trim().max(200).optional(),
});

/**
 * Updates a plan. Authorization is enforced twice: here (role check) and by RLS
 * (plans_admin policy uses is_admin()). Every change is written to admin_activity.
 */
export async function updatePlan(formData: FormData) {
  const user = await getCurrentUser();
  const supabase = await getSupabase();
  if (!user || !supabase) throw new Error("unauthorized");
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "admin") throw new Error("forbidden");

  const input = PlanUpdate.parse(Object.fromEntries(formData));
  const { data: current } = await supabase.from("plans").select("entitlements").eq("id", input.id).single();
  const entitlements = { ...((current?.entitlements as object) ?? {}), aiMessagesPerDay: input.ai_per_day };
  const changes = {
    price_monthly_usd: input.price_monthly_usd,
    price_yearly_usd: input.price_yearly_usd,
    stripe_price_monthly: input.stripe_price_monthly || null,
    stripe_price_yearly: input.stripe_price_yearly || null,
    entitlements,
  };
  const { error } = await supabase.from("plans").update(changes).eq("id", input.id);
  if (error) throw new Error(error.message);
  await supabase.from("admin_activity").insert({
    actor_id: user.id,
    action: "plan.update",
    target: input.id,
    details: changes,
  });
  revalidatePath("/[locale]/admin", "page");
  revalidatePath("/[locale]/pricing", "page");
}

const CATEGORIES = ["method", "non-synonymy", "book-quran", "prophethood-message", "umm-al-kitab", "muhkam-mutashabih", "tartil", "limits", "contemporary-reading"] as const;
const PassageInput = z.object({
  work_id: z.string().trim().min(1).max(60),
  edition: z.string().trim().max(200).optional(),
  publisher: z.string().trim().max(200).optional(),
  publication_year: z.string().trim().max(20).optional(),
  chapter: z.string().trim().max(200).optional(),
  page: z.string().trim().min(1).max(40),
  quotation: z.string().trim().max(1200).optional(),
  summary: z.string().trim().min(10).max(4000),
  verses: z.string().trim().max(400),
  concept_id: z.string().trim().max(60).optional(),
  category: z.enum(CATEGORIES),
});

async function requireAdmin() {
  const user = await getCurrentUser();
  const supabase = await getSupabase();
  if (!user || !supabase) throw new Error("unauthorized");
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "admin" && me?.role !== "editor") throw new Error("forbidden");
  return { user, supabase };
}

/** Adds a passage of Shahrour's books as unverified; it reaches readers only once someone verifies it against the printed page. */
export async function addPassage(formData: FormData) {
  const { user, supabase } = await requireAdmin();
  const input = PassageInput.parse(Object.fromEntries(formData));
  const verses = input.verses.split(/[\s,،]+/).filter((v) => /^\d{1,3}:\d{1,3}$/.test(v));
  const row = {
    work_id: input.work_id,
    edition: input.edition || null,
    publisher: input.publisher || null,
    publication_year: input.publication_year || null,
    chapter: input.chapter || null,
    page: input.page,
    quotation: input.quotation || null,
    summary: input.summary,
    verses,
    concept_id: input.concept_id || null,
    category: input.category,
  };
  const { data, error } = await supabase.from("library_passages").insert(row).select("id").single();
  if (error) throw new Error(error.message);
  await supabase.from("admin_activity").insert({ actor_id: user.id, action: "passage.add", target: data.id, details: { work: row.work_id, page: row.page, verses } });
  revalidatePath("/[locale]/admin", "page");
}

/** Verifies or rejects a passage after checking it against a printed copy. */
export async function setPassageStatus(formData: FormData) {
  const { user, supabase } = await requireAdmin();
  const { id, status } = z.object({ id: z.string().uuid(), status: z.enum(["verified", "rejected"]) }).parse(Object.fromEntries(formData));
  const { error } = await supabase
    .from("library_passages")
    .update({ verification: status, verified_by: user.id, verified_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
  await supabase.from("admin_activity").insert({ actor_id: user.id, action: `passage.${status}`, target: id, details: {} });
  revalidatePath("/[locale]", "layout");
}

const KINDS = ["story", "law", "theology", "argument", "guidance", "ethics", "creation", "hereafter", "parable", "self", "general"] as const;
const Kind = z.enum(KINDS);

/**
 * Saves a reviewed division of a surah: the rows sent replace the current approved division,
 * which is kept as superseded with its version, and the change is logged.
 */
export async function saveSections(formData: FormData) {
  const { user, supabase } = await requireAdmin();
  const surah = z.coerce.number().int().min(1).max(114).parse(formData.get("surah"));
  const verses = z.coerce.number().int().min(1).max(286).parse(formData.get("verses"));
  const col = (k: string) => formData.getAll(k).map(String);
  const [froms, tos, kinds, titlesAr, titlesEn] = [col("from"), col("to"), col("kind"), col("title_ar"), col("title_en")];
  const rows = froms
    .map((f, i) => ({ from_ayah: Number(f), to_ayah: Number(tos[i]), kind: Kind.parse(kinds[i]), title_ar: titlesAr[i]?.trim() || null, title_en: titlesEn[i]?.trim() || null }))
    .filter((r) => r.from_ayah >= 1 && r.to_ayah >= r.from_ayah && r.to_ayah <= verses)
    .sort((a, b) => a.from_ayah - b.from_ayah);
  // The division must cover the surah once, in order, without gaps or overlaps.
  let next = 1;
  for (const r of rows) {
    if (r.from_ayah !== next) throw new Error(`sections must be contiguous: expected verse ${next}, got ${r.from_ayah}`);
    next = r.to_ayah + 1;
  }
  if (next !== verses + 1) throw new Error(`sections must end at verse ${verses}`);

  const { data: current } = await supabase.from("surah_sections").select("id,from_ayah,to_ayah,kind,title_ar,title_en,version").eq("surah", surah).eq("status", "approved");
  const version = Math.max(0, ...(current ?? []).map((r) => r.version)) + 1;
  if (current?.length) {
    const { error } = await supabase.from("surah_sections").update({ status: "superseded" }).in("id", current.map((r) => r.id));
    if (error) throw new Error(error.message);
  }
  const { error } = await supabase.from("surah_sections").insert(rows.map((r) => ({ ...r, surah, version, status: "approved", reviewed_by: user.id })));
  if (error) throw new Error(error.message);
  await supabase.from("research_review_log").insert({ entity: "sections", surah, action: `sections.v${version}`, before: current ?? null, after: rows, actor: user.id });
  revalidatePath("/[locale]/admin/research", "page");
  revalidatePath("/[locale]/study", "page");
}

/** Approves, corrects or rejects the computed kind of one verse; the previous decision is logged. */
export async function decideVerse(formData: FormData) {
  const { user, supabase } = await requireAdmin();
  const input = z
    .object({
      surah: z.coerce.number().int().min(1).max(114),
      ayah: z.coerce.number().int().min(1).max(286),
      status: z.enum(["approved", "rejected", "clear"]),
      primary_kind: Kind.optional(),
      note: z.string().trim().max(2000).optional(),
    })
    .parse(Object.fromEntries([...formData.entries()].filter(([k]) => k !== "secondary")));
  const secondary = formData.getAll("secondary").map(String).filter((k) => (KINDS as readonly string[]).includes(k) && k !== "general" && k !== input.primary_kind);
  const { data: before } = await supabase.from("verse_classifications").select("*").eq("surah", input.surah).eq("ayah", input.ayah).maybeSingle();
  if (input.status === "clear") {
    const { error } = await supabase.from("verse_classifications").delete().eq("surah", input.surah).eq("ayah", input.ayah);
    if (error) throw new Error(error.message);
  } else {
    const row = {
      surah: input.surah,
      ayah: input.ayah,
      status: input.status,
      primary_kind: input.status === "approved" ? (input.primary_kind ?? null) : null,
      secondary_kinds: input.status === "approved" ? secondary : [],
      note: input.note || null,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    };
    if (row.status === "approved" && !row.primary_kind) throw new Error("primary kind required");
    const { error } = await supabase.from("verse_classifications").upsert(row);
    if (error) throw new Error(error.message);
  }
  await supabase.from("research_review_log").insert({ entity: "verse", surah: input.surah, ayah: input.ayah, action: `verse.${input.status}`, before: before ?? null, after: input.status === "clear" ? null : { ...input, secondary }, actor: user.id });
  revalidatePath("/[locale]/admin/research", "page");
  revalidatePath("/[locale]/study", "page");
}
