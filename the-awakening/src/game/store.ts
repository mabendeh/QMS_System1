"use client";
import { emptyJourney, mergeEntries, mergeProgress, parseJourney, type Entry, type Journey, type Progress } from "@/engine/journey";

/**
 * The journey as one small external store, saved in this browser. Each account has its own
 * record, so two people sharing a device never see or overwrite each other's writing. A guest's
 * journey is moved into the account they sign in to, once.
 */
const KEY = "awakening.journey.v1";
const keyFor = (owner: string | null) => (owner ? `${KEY}:${owner}` : KEY);
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* Private mode or full storage: the journey lives in memory for this visit. */
  }
};

const blank = emptyJourney();
let owner: string | null = null;
let state: Journey = blank;
let ready = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export function openStore(nextOwner: string | null) {
  if (ready && nextOwner === owner) return;
  owner = nextOwner;
  state = parseJourney(read(keyFor(owner)));
  if (owner) {
    const guestRaw = read(KEY);
    if (guestRaw) {
      const guest = parseJourney(guestRaw);
      state = { ...state, progress: mergeProgress(state.progress, guest.progress), entries: mergeEntries(state.entries, guest.entries) };
      write(keyFor(owner), JSON.stringify(state));
      write(KEY, null);
    }
  }
  ready = true;
  emit();
}

export const store = {
  subscribe(f: () => void) {
    listeners.add(f);
    const other = (e: StorageEvent) => {
      if (e.key !== keyFor(owner)) return;
      state = parseJourney(e.newValue);
      emit();
    };
    addEventListener("storage", other);
    return () => {
      listeners.delete(f);
      removeEventListener("storage", other);
    };
  },
  get: () => state,
  isReady: () => ready,
  server: () => blank,
  set(next: Journey) {
    state = next;
    write(keyFor(owner), JSON.stringify(state));
    emit();
  },
  progress(change: Partial<Progress> | ((p: Progress) => Partial<Progress>)) {
    const patch = typeof change === "function" ? change(state.progress) : change;
    store.set({ ...state, progress: { ...state.progress, ...patch, updatedAt: new Date().toISOString() } });
  },
  put(id: string, kind: Entry["kind"], body: unknown) {
    store.set({ ...state, entries: { ...state.entries, [id]: { id, kind, body, updatedAt: new Date().toISOString() } } });
  },
  /** Leaves an empty tombstone so that the deletion reaches other devices too. */
  remove(id: string) {
    const e = state.entries[id];
    if (e) store.set({ ...state, entries: { ...state.entries, [id]: { ...e, body: null, deleted: true, updatedAt: new Date().toISOString() } } });
  },
  erase() {
    state = emptyJourney();
    write(keyFor(owner), null);
    emit();
  },
};
