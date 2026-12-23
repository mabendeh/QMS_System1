"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ui as baseUi, type Ui } from "@/content/ui";
import { world1, type World1Content } from "@/content/world1";
import { dawn, type Journey } from "@/engine/journey";
import { applyOverrides, fill, num, type L, type Locale } from "@/lib/l10n";
import { createAudio, type Audio } from "./audio";
import { mergeLive, type Live, type LiveData } from "./live";
import { openStore, store } from "./store";


export type Remote = {
  sync: (userId: string, local: Journey) => Promise<Journey>;
  erase: (userId: string) => Promise<void>;
  eraseEntries: (userId: string) => Promise<void>;
  signOut: () => Promise<void>;
};
type LinkProps = { href: string; className?: string; children: ReactNode; "aria-current"?: "page" };
export type Platform = {
  Link: (p: LinkProps) => ReactNode;
  localeHref: (l: Locale) => string;
  path: string;
  /** Sandboxed preview: file downloads are blocked, so copying is offered instead. */
  sandbox?: boolean;
};

type Game = {
  locale: Locale;
  t: (l: L) => string;
  f: (l: L, vars: Record<string, string | number>) => string;
  n: (v: number) => string;
  ui: Ui;
  w1: World1Content;
  live: Live;
  platform: Platform;
  journey: Journey;
  ready: boolean;
  dawn: number;
  sound: boolean;
  setSound: (on: boolean) => void;
  voice: boolean;
  setVoice: (on: boolean) => void;
  say: (text: string) => void;
  cue: (k: Parameters<Audio["cue"]>[0]) => void;
  audio: () => Audio | null;
  remote: Remote | null;
  syncState: "off" | "saving" | "saved" | "error";
};
const Ctx = createContext<Game | null>(null);
export const useGame = () => {
  const g = useContext(Ctx);
  if (!g) throw new Error("useGame outside GameProvider");
  return g;
};

export function GameProvider({ locale, data, platform, remote = null, children }: { locale: Locale; data: LiveData; platform: Platform; remote?: Remote | null; children: ReactNode }) {
  const journey = useSyncExternalStore(store.subscribe, store.get, store.server);
  const ready = useSyncExternalStore(store.subscribe, store.isReady, () => false);
  const live = useMemo(() => mergeLive(data), [data]);
  const userId = live.user?.id ?? null;
  useEffect(() => openStore(userId), [userId]);

  const [sound, setSoundState] = useState(false);
  const [voice, setVoiceState] = useState(false);
  const audio = useRef<Audio | null>(null);
  const level = dawn(journey.progress);
  useEffect(() => audio.current?.setDawn(level), [level]);
  useEffect(() => audio.current?.setBell(journey.progress.arrival?.chosen[3] !== 1), [journey.progress.arrival]);
  useEffect(() => () => { audio.current?.dispose(); audio.current = null; }, []);

  const setSound = useCallback((on: boolean) => {
    if (on && !audio.current) {
      try {
        audio.current = createAudio();
        audio.current.setDawn(dawn(store.get().progress));
        audio.current.setBell(store.get().progress.arrival?.chosen[3] !== 1);
      } catch {
        return; // No audio on this device.
      }
    }
    audio.current?.setOn(on);
    setSoundState(on);
  }, []);
  const setVoice = useCallback((on: boolean) => {
    if (!on) window.speechSynthesis?.cancel();
    setVoiceState(on);
  }, []);
  const say = useCallback((text: string) => {
    if (!voice || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = locale === "ar" ? "ar-SA" : "en-US";
    u.rate = 0.88;
    const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith(locale));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }, [voice, locale]);
  const cue = useCallback((k: Parameters<Audio["cue"]>[0]) => audio.current?.cue(k), []);

  /* Account sync: pull, merge, push; two seconds after the last change. */
  const [syncState, setSyncState] = useState<Game["syncState"]>("off");
  const syncing = useRef(false);
  useEffect(() => {
    if (!userId || !remote || !ready) return;
    const id = setTimeout(async () => {
      if (syncing.current) return;
      syncing.current = true;
      setSyncState("saving");
      try {
        // Repeat if the player changed something while the request was in flight.
        for (;;) {
          const before = store.get();
          const merged = await remote.sync(userId, before);
          if (store.get() === before) {
            if (JSON.stringify(merged) !== JSON.stringify(before)) store.set(merged);
            break;
          }
        }
        setSyncState("saved");
      } catch {
        setSyncState("error");
      } finally {
        syncing.current = false;
      }
    }, 2000);
    return () => clearTimeout(id);
  }, [userId, remote, ready, journey]);

  const value = useMemo<Game>(() => {
    const o = live.overrides;
    return {
      locale, live, platform, journey, ready, sound, setSound, voice, setVoice, say, cue, remote, syncState,
      dawn: level,
      audio: () => audio.current,
      t: (l) => l[locale],
      f: (l, vars) => fill(l[locale], vars, locale),
      n: (v) => num(v, locale),
      ui: applyOverrides(baseUi, "ui", o),
      w1: applyOverrides(world1, "w1", o),
    };
  }, [locale, live, platform, journey, ready, sound, setSound, voice, setVoice, say, cue, remote, syncState, level]);
  return <Ctx value={value}>{children}</Ctx>;
}
