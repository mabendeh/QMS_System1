"use client";
import { useEffect, useRef, useState } from "react";
import { embedUrl, pickMedia } from "@/engine/media";
import { isOpen, stages } from "@/engine/journey";
import type { StageId } from "@/content/evidence";
import type { L } from "@/lib/l10n";
import type { City, PlaceId, ShotId } from "./city";
import { CityView } from "./CityView";
import { useGame } from "./context";
import { Archive, Arrival, Banners, Crossing, Dial, Gate, Registry, Square, Vow } from "./stages";
import { store } from "./store";
import { Button, Heading, Tell } from "./ui";

const STAGE = { registry: Registry, banners: Banners, crossing: Crossing, square: Square, archive: Archive, gate: Gate, vow: Vow };
const PLACES: PlaceId[] = ["registry", "banners", "crossing", "square", "archive", "gate"];
type Phase = "intro" | "guess" | "arrival" | "hub" | "finale" | "again" | "end" | StageId;

/** Subtitled in-engine cinematic; a real video takes its place when one has been published. */
function Cinematic({ slot, lines, onShot, onEnd }: { slot: string; lines: { shot: string; text: L }[]; onShot: (s: string) => void; onEnd: () => void }) {
  const { t, ui, live, locale } = useGame();
  const video = pickMedia(slot, live.media, locale);
  const [i, setI] = useState(0);
  const shot = useRef(onShot);
  const end = useRef(onEnd);
  useEffect(() => { shot.current = onShot; end.current = onEnd; });
  const last = i >= lines.length - 1;
  useEffect(() => {
    if (video) return;
    shot.current(lines[i].shot);
    const id = setTimeout(() => (last ? end.current() : setI(i + 1)), 4200 + t(lines[i].text).length * 42);
    return () => clearTimeout(id);
  }, [i, last, lines, video, t]);
  if (video) {
    const src = embedUrl(video)!;
    return (
      <div className="film">
        {video.provider === "file" ? (
          <video src={src} controls autoPlay playsInline crossOrigin="anonymous">
            {(["en", "ar"] as const).map((l) => (video[`captions_${l}`] ? <track key={l} kind="subtitles" srcLang={l} src={video[`captions_${l}`]!} default={l === locale} /> : null))}
          </video>
        ) : <iframe src={src} title={video[`objective_${locale}`]} allow="fullscreen; encrypted-media" />}
        <Button onClick={onEnd}>{t(ui.next)}</Button>
      </div>
    );
  }
  return (
    <div className="cinema">
      <div className="subtitle" aria-live="polite" key={i}><Tell line={lines[i].text} /></div>
      <div className="row">
        <Button kind="quiet" onClick={() => (last ? onEnd() : setI(i + 1))}>{t(ui.next)}</Button>
        <Button kind="quiet" onClick={onEnd}>{t(ui.skip)}</Button>
      </div>
    </div>
  );
}

export function World1() {
  const { ready } = useGame();
  // The phase is decided once, from saved progress, so it waits for the browser's storage.
  return ready ? <Play /> : <CityView onReady={() => undefined} />;
}

function Play() {
  const { w1, t, ui, journey, cue, locale, audio } = useGame();
  const p = journey.progress;
  const [phase, setPhase] = useState<Phase>(() => {
    const s = store.get().progress;
    return !s.introSeen ? "intro" : s.guessBefore === undefined ? "guess" : !s.arrival ? "arrival" : "hub";
  });
  const [city, setCity] = useState<City | null>(null);
  const [guess, setGuess] = useState(50);
  const [frag, setFrag] = useState<string | null>(null);
  const markers = useRef<HTMLDivElement>(null);
  const side = locale === "ar" ? -1 : 1;

  /* The camera follows the story. */
  useEffect(() => {
    if (!city) return;
    if (phase === "intro" || phase === "finale") return city.setOffset(0, 0);
    const wide = innerWidth > innerHeight && innerWidth >= 860;
    const shot: Partial<Record<Phase, ShotId>> = { guess: "arrive", arrival: "arrive", hub: "hub", vow: "finale", again: "finale", end: "finale" };
    city.goto(shot[phase] ?? (phase as ShotId));
    if (phase === "hub") city.setOffset(0, 0);
    else if (wide) city.setOffset(0.21 * side, 0);
    else city.setOffset(0, 0.27);
  }, [city, phase, side]);
  useEffect(() => {
    city?.setPlaces(Object.fromEntries(PLACES.map((id) => [id, p.done.includes(id) ? "done" : isOpen(id, p) ? "open" : "locked"])));
  }, [city, p]);

  const enter = (id: StageId) => { audio()?.cue("open"); setFrag(null); setPhase(id); };
  const finish = (id: StageId) => {
    store.progress((x) => ({ done: stages.filter((s) => s === id || x.done.includes(s)) }));
    setPhase(id === "vow" ? "finale" : "hub");
  };
  const found = w1.fragments.find((x) => x.id === frag);
  const hint = p.finishedAt ? w1.hub.awake : p.done.includes("gate") ? w1.hub.vowReady : p.done.includes("archive") ? w1.hub.gateReady : isOpen("archive", p) ? w1.hub.allDone : w1.hub.hint;
  const Stage = phase in STAGE ? STAGE[phase as StageId] : null;
  const cinematic = phase === "intro" || phase === "finale";

  return (
    <div className={`world phase-${Stage ? "stage" : phase} ${cinematic ? "boxed" : ""}`}>
      <CityView onReady={setCity} markers={markers}>
        <div ref={markers} className="markers" hidden={phase !== "hub"}>
          {PLACES.map((id) => {
            const open = isOpen(id, p);
            if (id === "gate" && !open) return null;
            const done = p.done.includes(id);
            return (
              <div key={id} data-anchor={id}>
                <button type="button" className={`marker ${done ? "done" : open ? "open" : "shut"}`} disabled={!open} onClick={() => enter(id)}>
                  <span>{t(w1.places[id])}</span>
                  {done || !open ? <small>{t(done ? ui.done : ui.locked)}</small> : null}
                </button>
              </div>
            );
          })}
          {w1.fragments.map((x) => (
            <div key={x.id} data-anchor={`f-${x.id}`}>
              <button type="button" className={`glint ${p.fragments.includes(x.id) ? "seen" : ""}`} aria-label={t(p.fragments.includes(x.id) ? x.name : ui.unnamed)}
                onClick={() => { cue("realise"); setFrag(x.id); if (!p.fragments.includes(x.id)) store.progress((q) => ({ fragments: [...q.fragments, x.id] })); }} />
            </div>
          ))}
        </div>
      </CityView>

      {phase === "intro" ? (
        <Cinematic slot="w1-intro" lines={w1.intro} onShot={(s) => city?.goto(s as ShotId, true)} key={city ? "live" : "wait"}
          onEnd={() => { store.progress({ introSeen: true }); setPhase(p.guessBefore === undefined ? "guess" : "hub"); }} />
      ) : null}

      {phase === "hub" ? (
        <div className="hub">
          <h1 className="visually-hidden">{t(w1.title)}</h1>
          {found ? (
            <div className="found" role="status">
              <p className="soft">{t(ui.found)}</p>
              <h2>{t(found.name)}</h2>
              <p>{t(found.text)}</p>
              <Button kind="quiet" onClick={() => setFrag(null)}>{t(ui.close)}</Button>
            </div>
          ) : (
            <>
              <Tell line={hint} className="hint" />
              {isOpen("vow", p) && !p.done.includes("vow") ? <Button onClick={() => enter("vow")}>{t(w1.places.vow)}</Button> : null}
            </>
          )}
          <div className="lookers" dir="ltr">
            <button type="button" aria-label={t(ui.turnLeft)} onClick={() => city?.turn(0.3)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
            <span>{t(w1.hub.look)}</span>
            <button type="button" aria-label={t(ui.turnRight)} onClick={() => city?.turn(-0.3)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
          </div>
          <nav className="placelist" aria-label={t(ui.places)}>
            {PLACES.filter((id) => id !== "gate" || isOpen("gate", p)).map((id) => (
              <button key={id} type="button" disabled={!isOpen(id, p)} className={p.done.includes(id) ? "done" : ""} onClick={() => enter(id)}>{t(w1.places[id])}</button>
            ))}
          </nav>
        </div>
      ) : null}

      {phase === "finale" ? <Cinematic slot="w1-finale" lines={FINALE_SHOTS.map((shot, i) => ({ shot, text: w1.finale.lines[i] }))} onShot={(s) => city?.goto(s as ShotId, true)} onEnd={() => setPhase("again")} /> : null}

      {phase === "guess" || phase === "arrival" || phase === "again" || phase === "end" || Stage ? (
        <div className="panel">
          <div className="sheet">
            {Stage ? <button type="button" className="leave" onClick={() => setPhase("hub")}>{t(ui.back)}</button> : null}
            {phase === "guess" ? (
              <section>
                <Heading className="scene">{t(w1.guess.before)}</Heading>
                <GuessDial value={guess} onChange={setGuess} />
                <p className="soft">{t(w1.guess.note)}</p>
                <div className="row"><Button onClick={() => { store.progress({ guessBefore: guess }); setPhase("arrival"); }}>{t(ui.next)}</Button></div>
              </section>
            ) : null}
            {phase === "arrival" ? <Arrival onDone={() => setPhase("hub")} /> : null}
            {Stage ? <Stage onDone={() => finish(phase as StageId)} /> : null}
            {phase === "again" ? (
              <section>
                <Heading className="scene">{t(w1.finale.again)}</Heading>
                <GuessDial value={guess} onChange={setGuess} />
                <div className="row"><Button onClick={() => { store.progress((x) => ({ guessAfter: guess, finishedAt: x.finishedAt ?? new Date().toISOString() })); cue("realise"); setPhase("end"); }}>{t(ui.next)}</Button></div>
              </section>
            ) : null}
            {phase === "end" ? <End onBack={() => setPhase("hub")} /> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function End({ onBack }: { onBack: () => void }) {
  const { w1, t, f, ui, platform, journey } = useGame();
  const p = journey.progress;
  return (
    <section>
      <Heading className="line">{f(w1.finale.compare, { before: p.guessBefore ?? 0, after: p.guessAfter ?? 0 })}</Heading>
      <p>{t(w1.finale.note)}</p>
      <p className="tell">{t(w1.finale.end)}</p>
      <div className="row">
        {platform.Link({ href: "/journal", className: "btn main", children: t(ui.nav.journal) })}
        {platform.Link({ href: "/map", className: "btn quiet", children: t(ui.nav.map) })}
        <Button kind="quiet" onClick={() => onBack()}>{t(ui.back)}</Button>
      </div>
    </section>
  );
}
const FINALE_SHOTS = ["clock", "street", "finale"];

function GuessDial({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { w1, t, locale } = useGame();
  return (
    <>
      <Dial id="guess" label={t(w1.guess.before)} value={value} onChange={onChange} max={100} unit={locale === "ar" ? "٪" : "%"} />
      <div className="ends"><span>{t(w1.guess.low)}</span><span>{t(w1.guess.high)}</span></div>
    </>
  );
}
