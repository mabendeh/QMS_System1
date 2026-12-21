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
