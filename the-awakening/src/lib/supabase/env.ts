/**
 * App-specific names on purpose: a hosting add-on that injects generic NEXT_PUBLIC_SUPABASE_*
 * variables for another project must not silently redirect this app to the wrong database.
 */
export const supabaseUrl = process.env.NEXT_PUBLIC_AWAKENING_SUPABASE_URL ?? "";
export const supabaseKey = process.env.NEXT_PUBLIC_AWAKENING_SUPABASE_KEY ?? "";
export const accountsOn = () => Boolean(supabaseUrl && supabaseKey);
export const SCHEMA = "awakening" as const;
