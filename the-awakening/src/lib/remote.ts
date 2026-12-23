"use client";
import { createBrowserClient } from "@supabase/ssr";
import { entrySchema, mergeEntries, mergeProgress, progressSchema, type Entry } from "@/engine/journey";
import type { Remote } from "@/game/context";
import { SCHEMA, supabaseKey, supabaseUrl } from "./supabase/env";

export const browserDb = () => createBrowserClient(supabaseUrl, supabaseKey, { db: { schema: SCHEMA } });
const check = (r: { error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
};

/** Account sync. Written words travel only while the player has backup switched on, on whichever device they last decided. */
export const remote: Remote = {
  async sync(userId, local) {
    const db = browserDb();
    const got = await db.from("journeys").select("progress").eq("user_id", userId).maybeSingle();
    check(got);
    const theirs = progressSchema.safeParse(got.data?.progress).data;
    const progress = theirs ? mergeProgress(local.progress, theirs) : local.progress;
    if (progress.updatedAt && JSON.stringify(progress) !== JSON.stringify(theirs))
      check(await db.from("journeys").upsert({ user_id: userId, progress, updated_at: progress.updatedAt }));

    if (!progress.backup.on) {
      // Someone who switched backup off keeps it off: this also clears a copy that another device,
      // or a request already on its way, wrote after the switch.
      if (progress.backup.at) check(await db.from("entries").delete().eq("user_id", userId));
      return { ...local, progress };
    }
    const rows = await db.from("entries").select("id,kind,body,deleted,updated_at").eq("user_id", userId);
    check(rows);
    const far: Record<string, Entry> = {};
    for (const r of rows.data ?? []) {
      const e = entrySchema.safeParse({ id: r.id, kind: r.kind, body: r.body, deleted: r.deleted || undefined, updatedAt: new Date(r.updated_at).toISOString() });
      if (e.success) far[e.data.id] = e.data;
    }
    const entries = mergeEntries(local.entries, far);
    const newer = Object.values(entries).filter((e) => !far[e.id] || far[e.id].updatedAt < e.updatedAt);
    if (newer.length)
      check(await db.from("entries").upsert(newer.map((e) => ({ user_id: userId, id: e.id, kind: e.kind, body: e.deleted ? null : e.body, deleted: Boolean(e.deleted), updated_at: e.updatedAt }))));
    return { ...local, progress, entries };
  },
  async eraseEntries(userId) {
    check(await browserDb().from("entries").delete().eq("user_id", userId));
  },
  async erase(userId) {
    const db = browserDb();
    check(await db.from("entries").delete().eq("user_id", userId));
    check(await db.from("journeys").delete().eq("user_id", userId));
  },
  async signOut() {
    await browserDb().auth.signOut();
    location.reload();
  },
};
