"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AFTER, analyseBeliefs, analyseCrossing, analyseDefaults, analyseSquare, correctSide, crowdNumber, DEADLINE_MS, LEARN,
  planBanners, planCrossing, planSquare, tossDefaults, type BeliefAnswer, type Bit, type Side, type SquareAnswer, type StepResult,
} from "@/engine/experiments";
import type { ExperimentBody } from "@/engine/journey";
import { newSeed, rng, shuffle } from "@/engine/rng";
import { useGame } from "./context";
import { store } from "./store";
import { Button, Choices, Heading, Moment, Tell, typed, Why } from "./ui";

type StageProps = { onDone: () => void };
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const saveResult = (stage: string, r: Record<string, number | string | boolean>) => store.progress((p) => ({ results: { ...p.results, [stage]: r } }));

/* ------------------------------------------------ Arrival */
export function Arrival({ onDone }: StageProps) {
  const { w1, t } = useGame();
  const a = w1.arrival;
  const [defaults] = useState<Bit[]>(() => tossDefaults(a.fields.length, rng(newSeed())));
  const [chosen, setChosen] = useState(defaults);
  return (
    <section>
      <Heading>{t(a.title)}</Heading>
      <Tell line={a.body} />
      <div className="form">
        {a.fields.map((fld, i) => (
          <fieldset key={fld.id}>
            <legend>{t(fld.label)}</legend>
            {fld.options.map((o, v) => (
              <label key={v}>
                <input type="radio" name={fld.id} checked={chosen[i] === v} onChange={() => setChosen(chosen.map((c, j) => (j === i ? (v as Bit) : c)))} />
                <span>{t(o)}</span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div className="row"><Button onClick={() => { store.progress({ arrival: { defaults, chosen } }); onDone(); }}>{t(a.sign)}</Button></div>
    </section>
  );
}

/* ------------------------------------------------ The Registry */
export function Registry({ onDone }: StageProps) {
  const { w1, t, f, ui } = useGame();
  const c = w1.registry;
  const [step, setStep] = useState<"ask" | "reveal" | "moment" | "why">("ask");
  const arrival = store.get().progress.arrival;
  if (!arrival) return null;
  const r = analyseDefaults(arrival.defaults, arrival.chosen);
  if (step === "moment") return <Moment stage="registry" onDone={() => setStep("why")} />;
  if (step === "why") return <Why stage="registry" onDone={onDone} />;
  if (step === "ask")
    return (
      <section>
        <Heading>{t(w1.places.registry)}</Heading>
        <Tell line={c.lead} />
        <p className="quote">{t(c.ask)}</p>
        <Choices label={t(c.ask)} options={[{ id: "yes", text: t(c.yes) }, { id: "some", text: t(c.some) }, { id: "no", text: t(c.no) }]}
          onPick={(id) => { saveResult("registry", { claimed: id, kept: r.kept, total: r.total }); setStep("reveal"); }} />
      </section>
    );
  return (
    <section>
      <Heading>{f(c.kept, { kept: r.kept, total: r.total })}</Heading>
      <Tell line={c.reveal} />
      <ul className="formback">
        {w1.arrival.fields.map((fld, i) => {
          const kept = arrival.chosen[i] === arrival.defaults[i];
          return (
            <li key={fld.id} className={kept ? "kept" : ""}>
              <span>{t(fld.label)}</span>
              <b>{t(fld.options[arrival.chosen[i]])}</b>
              <small>{t(c.was)}: {t(fld.options[arrival.defaults[i]])}. {t(kept ? c.left : c.changed)}.</small>
            </li>
          );
        })}
      </ul>
      <p>{r.level === "all" ? f(c.keptAll, { odds: r.odds }) : t(r.level === "most" ? c.keptMost : c.keptFew)}</p>
      <div className="row"><Button onClick={() => setStep("moment")}>{t(ui.stay)}</Button></div>
    </section>
  );
}

/* ------------------------------------------------ The House of Banners */
const CLOTHS = [
  { ground: "#7d2f35", a: "#eac49a", b: "#2c1216", petals: 8 },
  { ground: "#24565c", a: "#e9ddc4", b: "#0f2a2e", petals: 6 },
  { ground: "#b57c33", a: "#3d1f1b", b: "#f4e4c1", petals: 10 },
  { ground: "#4d4069", a: "#e6bfa8", b: "#1f1930", petals: 7 },
  { ground: "#39503c", a: "#e8cf9e", b: "#16241a", petals: 9 },
];
/** Two banners of a pair share cloth and colour, and differ in how the flower is drawn. */
function Banner({ pair, side }: { pair: number; side: Bit }) {
  const c = CLOTHS[pair];
  const n = c.petals + side * 2;
  const turn = Array.from({ length: n }, (_, i) => (i * 360) / n);
  const petal = side ? "M0,-14 Q13,-32 0,-46 Q-13,-32 0,-14" : "M0,-12 L10,-32 L0,-47 L-10,-32 Z";
  return (
    <svg viewBox="0 0 120 200" className="banner" aria-hidden="true">
      <path d="M0,0H120V200L60,180L0,200Z" fill={c.ground} />
      <path d="M8,8H112V186L60,169L8,186Z" fill="none" stroke={c.a} strokeWidth="1.5" opacity=".6" />
      {[44, 136].map((y, k) => (
        <g key={y} transform={`translate(60 ${y}) scale(${k ? 0.52 : 0.86})`}>
          {turn.map((r) => <path key={r} d={petal} transform={`rotate(${r})`} fill={c.a} />)}
          <circle r="12" fill={c.b} />
          {side ? <circle r="6" fill="none" stroke={c.a} strokeWidth="2" /> : <circle r="4.5" fill={c.a} />}
        </g>
      ))}
      {[26, 43, 60, 77, 94].map((x, i) => (side ? <circle key={x} cx={x} cy={98} r={i % 2 ? 2 : 3.4} fill={c.a} /> : <path key={x} d={`M${x},93l5,5l-5,5l-5,-5z`} fill={c.a} opacity={i % 2 ? 0.55 : 1} />))}
    </svg>
  );
}

export function Banners({ onDone }: StageProps) {
  const { w1, t, f, n, ui, cue } = useGame();
  const c = w1.banners;
  const r = useMemo(() => rng(newSeed()), []);
  const [order] = useState(() => CLOTHS.map(() => (r() < 0.5 ? 1 : 0) as Bit)); // which design hangs first
  const [picks, setPicks] = useState<Bit[]>([]);
  const [trials, setTrials] = useState<ReturnType<typeof planBanners>>([]);
  const [reasons, setReasons] = useState<number[]>([]);
  const [suspected, setSuspected] = useState<boolean | null>(null);
  const [step, setStep] = useState<"pick" | "between" | "explain" | "reveal" | "moment" | "why">("pick");
  const OFF = c.reasons.length - 1;

  if (step === "moment") return <Moment stage="banners" onDone={() => setStep("why")} />;
  if (step === "why") return <Why stage="banners" onDone={onDone} />;
  if (step === "pick") {
    const i = picks.length;
    const choose = (side: Bit) => {
      cue("tap");
      const next = [...picks, side];
      setPicks(next);
      if (next.length === CLOTHS.length) {
        setTrials(planBanners(next, r));
        setStep("between");
      }
    };
    const sides = order[i] ? ([1, 0] as Bit[]) : ([0, 1] as Bit[]);
    return (
      <section>
        <Heading>{t(w1.places.banners)}</Heading>
        <Tell line={c.lead} />
        <div className="pair" role="group" aria-label={t(c.pick)} key={i}>
          {sides.map((s, k) => (
            <button key={s} type="button" aria-label={`${t(c.pick)} ${n(k + 1)}`} onClick={() => choose(s)}><Banner pair={i} side={s} /></button>
          ))}
        </div>
        <p className="soft count">{n(i + 1)} / {n(CLOTHS.length)}</p>
      </section>
    );
  }
  if (step === "between")
    return (
      <section>
        <Heading className="line">{t(c.explainLead)}</Heading>
        <div className="row"><Button onClick={() => setStep("explain")}>{t(c.lookAt)}</Button></div>
      </section>
    );
  if (step === "explain") {
    const i = reasons.length;
    const trial = trials[i];
    return (
      <section key={i}>
        <Heading>{t(c.why)}</Heading>
        <div className="one"><Banner pair={trial.pair} side={trial.shown} /></div>
        <Choices label={t(c.why)} inline options={c.reasons.map((x, k) => ({ id: String(k), text: t(x) }))}
          onPick={(id) => {
            cue("tap");
            const next = [...reasons, Number(id)];
            setReasons(next);
            if (next.length === trials.length) {
              const s = trials.findIndex((x) => x.swapped);
              saveResult("banners", { noticed: next[s] === OFF });
              setStep("reveal");
            }
          }} />
      </section>
    );
  }
  const s = trials.findIndex((x) => x.swapped);
  const trial = trials[s];
  const caught = reasons[s] === OFF;
  return (
    <section>
      <Heading className="line">{t(caught ? c.revealCaught : c.revealMissed)}</Heading>
      <div className="pair still">
        <figure><Banner pair={trial.pair} side={trial.shown} /><figcaption>{t(c.explained)}</figcaption></figure>
        <figure className="true"><Banner pair={trial.pair} side={trial.picked} /><figcaption>{t(c.chosen)}</figcaption></figure>
      </div>
      {!caught ? (
        <>
          <p>{f(c.yourReason, { reason: t(c.reasons[reasons[s]]) })}</p>
          <p className="quote">{t(c.honest)}</p>
          <Choices label={t(c.honest)} inline value={suspected === null ? undefined : suspected ? "y" : "n"} options={[{ id: "y", text: t(c.suspected) }, { id: "n", text: t(c.noIdea) }]}
            onPick={(id) => { setSuspected(id === "y"); saveResult("banners", { noticed: false, suspected: id === "y" }); }} />
        </>
      ) : null}
      {caught || suspected !== null ? (
        <>
          <p>{t(c.debrief)}</p>
          <div className="row"><Button onClick={() => setStep("moment")}>{t(ui.stay)}</Button></div>
        </>
      ) : null}
    </section>
  );
}

/* ------------------------------------------------ The Crossing */
const Sun = () => (
  <svg viewBox="-50 -50 100 100" className="sig" aria-hidden="true">
    <circle r="22" fill="#ffc06a" />
    {Array.from({ length: 8 }, (_, i) => <path key={i} d="M0,-30V-42" stroke="#ffc06a" strokeWidth="5" strokeLinecap="round" transform={`rotate(${i * 45})`} />)}
  </svg>
);
const Moon = () => <svg viewBox="-50 -50 100 100" className="sig" aria-hidden="true"><path d="M12,-34A35,35 0 1 0 34,14A28,28 0 0 1 12,-34Z" fill="#c4dcea" /></svg>;

export function Crossing({ onDone }: StageProps) {
  const { w1, t, f, ui, cue } = useGame();
  const c = w1.crossing;
  const [step, setStep] = useState<"lead" | "walk" | "changed" | "reveal" | "skipped" | "moment" | "why">("lead");
  const [plan] = useState(() => planCrossing(rng(newSeed())));
  const [i, setI] = useState(0);
  const [show, setShow] = useState(false);
  const [mark, setMark] = useState<"ok" | "no" | "late" | null>(null);
  const results = useRef<StepResult[]>([]);
  const shownAt = useRef(0);
  const answered = useRef(true);
  const [out, setOut] = useState<ReturnType<typeof analyseCrossing> | null>(null);

  const answer = useCallback((side: Side | null) => {
    if (answered.current) return;
    answered.current = true;
    const res: StepResult = { ...plan[i], answer: side, ms: performance.now() - shownAt.current };
    results.current.push(res);
    const ok = side === correctSide(plan[i]);
    setMark(side === null ? "late" : ok ? "ok" : "no");
    cue(ok ? "tap" : "wrong");
    setShow(false);
    setTimeout(() => {
      setMark(null);
      if (i + 1 === LEARN) {
        setI(i + 1);
        setStep("changed");
      } else if (i + 1 === LEARN + AFTER) {
        const a = analyseCrossing(results.current);
        saveResult("crossing", { slips: a.slips, slower: a.slower });
        setOut(a);
        setStep("reveal");
      } else setI(i + 1);
    }, ok ? 180 : 420);
  }, [i, plan, cue]);

  useEffect(() => {
    if (step !== "walk") return;
    let late = 0;
    const id = setTimeout(() => {
      setShow(true);
      answered.current = false;
      shownAt.current = performance.now();
      late = window.setTimeout(() => answer(null), DEADLINE_MS);
    }, 380 + ((i * 137) % 260));
    return () => { clearTimeout(id); clearTimeout(late); };
  }, [step, i, answer]);
  useEffect(() => {
    if (step !== "walk") return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); answer("left"); }
      if (e.key === "ArrowRight") { e.preventDefault(); answer("right"); }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [step, answer]);

  if (step === "moment") return <Moment stage="crossing" onDone={() => setStep("why")} />;
  if (step === "why") return <Why stage="crossing" onDone={onDone} />;
  if (step === "lead")
    return (
      <section>
        <Heading>{t(w1.places.crossing)}</Heading>
        <Tell line={c.lead} />
        <p className="law">{t(c.rule1)}</p>
        <p>{t(c.how)}</p>
        <div className="row">
          <Button onClick={() => setStep("walk")}>{t(c.begin)}</Button>
          <Button kind="quiet" onClick={() => { saveResult("crossing", { skipped: true }); setStep("skipped"); }}>{t(c.skip)}</Button>
        </div>
      </section>
    );
  if (step === "changed")
    return (
      <section>
        <Heading>{t(c.changed)}</Heading>
        <p>{t(c.changedBody)}</p>
        <p className="law">{t(c.rule2)}</p>
        <div className="row"><Button onClick={() => setStep("walk")}>{t(c.go)}</Button></div>
      </section>
    );
  if (step === "walk") {
    const sig = plan[i].signal;
    return (
      <section className={`walk ${mark ?? ""}`}>
        <div className="lamp" aria-live="assertive">{show ? (sig === "sun" ? <Sun /> : <Moon />) : null}<span className="late">{mark === "late" ? t(c.slow) : ""}</span></div>
        <div className="ways" dir="ltr">
          <button type="button" onPointerDown={() => answer("left")} onClick={(e) => e.detail === 0 && answer("left")} aria-label={t(c.left)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8" /></svg></button>
          <button type="button" onPointerDown={() => answer("right")} onClick={(e) => e.detail === 0 && answer("right")} aria-label={t(c.right)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4l8 8-8 8" /></svg></button>
        </div>
        <div className="steps" aria-hidden="true"><i style={{ width: `${(i / (LEARN + AFTER)) * 100}%` }} /></div>
      </section>
    );
  }
  return (
    <section>
      <Heading>{t(w1.places.crossing)}</Heading>
      {step === "skipped" || !out ? <p>{t(c.skipped)}</p> : (
        <>
          <p className="tell">{f(out.showsHabit ? c.slipped : c.clean, { slips: out.slips, n: out.n, errors: out.errors, m: out.m })}</p>
          {out.showsHabit && out.slower >= 40 ? <p>{f(c.slower, { ms: out.slower })}</p> : null}
          {out.msBefore && out.msAfter ? (
            <div className="bars">
              {([[c.fast, out.msBefore], [c.after, out.msAfter]] as const).map(([label, ms]) => (
                <div key={label.en}><span>{t(label)}</span><i style={{ width: `${(ms / Math.max(out.msBefore, out.msAfter)) * 100}%` }} /><b dir="ltr">{ms} ms</b></div>
              ))}
            </div>
          ) : null}
        </>
      )}
      <div className="row"><Button onClick={() => setStep("moment")}>{t(ui.stay)}</Button></div>
    </section>
  );
}

/* ------------------------------------------------ The Square of Windows */
const COLS = 14;
const ROWS = 12;
function Wall({ lit, seed }: { lit: number; seed: number }) {
  const on = useMemo(() => new Set(shuffle(Array.from({ length: COLS * ROWS }, (_, i) => i), rng(seed)).slice(0, lit)), [lit, seed]);
  return (
    <svg viewBox={`0 0 ${COLS * 10} ${ROWS * 10}`} className="wall" aria-hidden="true">
      {Array.from({ length: COLS * ROWS }, (_, i) => <rect key={i} x={(i % COLS) * 10 + 2} y={Math.floor(i / COLS) * 10 + 1.5} width="6" height="7" fill={on.has(i) ? "#ffd59b" : "#1d2b32"} />)}
    </svg>
  );
}
export function Square({ onDone }: StageProps) {
  const { w1, t, f, n, ui, cue } = useGame();
  const c = w1.square;
  const [seed] = useState(newSeed);
  const [rounds] = useState(() => planSquare(rng(seed)));
  const [answers, setAnswers] = useState<SquareAnswer[]>([]);
  const [first, setFirst] = useState(60);
  const [final, setFinal] = useState(60);
  const [step, setStep] = useState<"lead" | "look" | "first" | "crowd" | "reveal" | "moment" | "why">("lead");
  const i = answers.length;
  useEffect(() => {
    if (step !== "look") return;
    const id = setTimeout(() => setStep("first"), 1600);
    return () => clearTimeout(id);
  }, [step]);

  if (step === "moment") return <Moment stage="square" onDone={() => setStep("why")} />;
  if (step === "why") return <Why stage="square" onDone={onDone} />;
  if (step === "lead")
    return (
      <section>
        <Heading>{t(w1.places.square)}</Heading>
        <Tell line={c.lead} />
        <div className="row"><Button onClick={() => setStep("look")}>{t(c.ready)}</Button></div>
      </section>
    );
  if (step === "reveal") {
    const r = analyseSquare(answers);
    const max = Math.max(...answers.flatMap((a) => [a.truth, a.first, a.crowd, a.final]));
    return (
      <section>
        <Heading className="line">{r.pct < 3 ? t(c.still) : f(c.moved, { pct: r.pct })}</Heading>
        <Tell line={c.revealLead} />
        {answers.map((a, k) => (
          <div className="bars" key={k}>
            {([[c.rowTruth, a.truth, "t"], [c.rowFirst, a.first, ""], [c.rowCrowd, a.crowd, "q"], [c.rowFinal, a.final, ""]] as const).map(([l, v, cls]) => (
              <div key={l.en} className={cls}><span>{t(l)}</span><i style={{ width: `${(v / max) * 100}%` }} /><b>{n(v)}</b></div>
            ))}
          </div>
        ))}
        <p>{t(c[r.outcome])}</p>
        <div className="row"><Button onClick={() => setStep("moment")}>{t(ui.stay)}</Button></div>
      </section>
    );
  }
  const round = rounds[i];
  const crowd = crowdNumber(first, round.direction);
  return (
    <section key={`${i}${step}`}>
      <p className="soft">{f(c.round, { i: i + 1, n: rounds.length })}</p>
      {step === "look" ? <Wall lit={round.truth} seed={seed + i} /> : null}
      {step === "first" ? (
        <>
          <Heading>{t(c.first)}</Heading>
          <Dial id="first" label={t(c.first)} value={first} onChange={setFirst} />
          <div className="row"><Button onClick={() => { setFinal(first); setStep("crowd"); cue("open"); }}>{t(c.say)}</Button></div>
        </>
      ) : null}
      {step === "crowd" ? (
        <>
          <Heading>{f(c.crowd, { n: crowd })}</Heading>
          <p>{f(c.final, { n: first })}</p>
          <Dial id="final" label={f(c.final, { n: first })} value={final} onChange={setFinal} />
          <div className="row">
            <Button onClick={() => {
              const next = [...answers, { ...round, first, crowd, final }];
              setAnswers(next);
              if (next.length === rounds.length) {
                saveResult("square", { pct: analyseSquare(next).pct });
                setStep("reveal");
              } else { setFirst(60); setStep("look"); }
            }}>{t(c.confirm)}</Button>
          </div>
        </>
      ) : null}
    </section>
  );
}
export function Dial({ id, label, value, onChange, max = 168, unit = "" }: { id: string; label: string; value: number; onChange: (v: number) => void; max?: number; unit?: string }) {
  const { n } = useGame();
  return (
    <div className="dial">
      <output htmlFor={id}>{n(value)}{unit}</output>
      <input id={id} type="range" min={0} max={max} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

/* ------------------------------------------------ The Archive */
export function Archive({ onDone }: StageProps) {
  const { w1, t, f, ui } = useGame();
  const c = w1.archive;
  const [picked, setPicked] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [answers, setAnswers] = useState<BeliefAnswer[]>([]);
  const [i, setI] = useState(0);
  const [step, setStep] = useState<"pick" | "open" | "sum" | "moment" | "why">("pick");
  if (step === "moment") return <Moment stage="archive" onDone={() => setStep("why")} />;
  if (step === "why") return <Why stage="archive" onDone={onDone} />;
  const total = picked.length + (own.trim() ? 1 : 0);
  if (step === "pick")
    return (
      <section>
        <Heading>{t(w1.places.archive)}</Heading>
        <Tell line={c.lead} />
        <p>{t(c.pick)}</p>
        <div className="shelf" role="group" aria-label={t(c.pick)}>
          {c.beliefs.map((b) => {
            const on = picked.includes(b.id);
            return <button key={b.id} type="button" aria-pressed={on} disabled={!on && total >= 5} onClick={() => setPicked(on ? picked.filter((x) => x !== b.id) : [...picked, b.id])}>{t(b.text)}</button>;
          })}
        </div>
        <label className="own">{t(c.own)}<input id="own-belief" value={own} maxLength={160} dir={typed(own)} placeholder={t(c.ownPlaceholder)} disabled={!own && total >= 5} onChange={(e) => setOwn(e.target.value)} /></label>
        <p className="soft">{f(c.count, { n: total })}. {t(c.private)}</p>
        <div className="row">
          <Button disabled={total < 3} onClick={() => { setAnswers([...picked.map((id) => ({ id })), ...(own.trim() ? [{ id: "own", text: own.trim() }] : [])]); setStep("open"); }}>{t(c.open)}</Button>
        </div>
      </section>
    );
  const textOf = (a: BeliefAnswer) => a.text ?? t(c.beliefs.find((b) => b.id === a.id)!.text);
  if (step === "open") {
    const a = answers[i];
    const set = (patch: Partial<BeliefAnswer>) => setAnswers(answers.map((x, k) => (k === i ? { ...x, ...patch } : x)));
    const opts = (o: { id: string; text: { en: string; ar: string } }[]) => o.map((x) => ({ id: x.id, text: t(x.text) }));
    return (
      <section key={i}>
        <Heading className="belief"><span dir="auto">{textOf(a)}</span></Heading>
        <p>{t(c.q1)}</p>
        <Choices inline label={t(c.q1)} value={a.origin} options={opts(c.origins)} onPick={(origin) => set({ origin })} />
        <p>{t(c.q2)}</p>
        <Choices inline label={t(c.q2)} value={a.elsewhere} options={opts(c.elsewhere)} onPick={(elsewhere) => set({ elsewhere })} />
        <p>{t(c.q3)}</p>
        <Choices inline label={t(c.q3)} value={a.verdict} options={opts(c.verdicts)} onPick={(verdict) => set({ verdict })} />
        <div className="row">
          <Button onClick={() => {
            if (i + 1 < answers.length) return setI(i + 1);
            store.put("w1.beliefs", "beliefs", { list: answers });
            setStep("sum");
          }}>{f(c.nextOne, { i: i + 1, n: answers.length })}</Button>
        </div>
      </section>
    );
  }
  const r = analyseBeliefs(answers);
  return (
    <section>
      <Heading className="line">{f(c.summary, r)}</Heading>
      <p className="tell">{t(c.note)}</p>
      <ul className="formback">
        {answers.map((a) => (
          <li key={a.id}>
            <b dir="auto">{textOf(a)}</b>
            <small>{[c.origins.find((o) => o.id === a.origin), c.verdicts.find((o) => o.id === a.verdict)].filter((x) => x !== undefined).map((x) => t(x.text)).join(" · ")}</small>
          </li>
        ))}
      </ul>
      <div className="row"><Button onClick={() => setStep("moment")}>{t(ui.stay)}</Button></div>
    </section>
  );
}

/* ------------------------------------------------ The Gate */
export function Gate({ onDone }: StageProps) {
  const { w1, t, f, n, ui, cue } = useGame();
  const c = w1.gate;
  const [quiz] = useState(() => { const r = rng(newSeed()); return c.quiz.map((q) => shuffle(q.options.map((_, i) => i), r)); });
  const [step, setStep] = useState<"lead" | "dilemma" | "quizlead" | "quiz" | "result" | "why">("lead");
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  if (step === "why") return <Why stage="gate" onDone={onDone} />;
  if (step === "lead" || step === "quizlead")
    return (
      <section key={step}>
        <Heading>{t(w1.places.gate)}</Heading>
        <Tell line={step === "lead" ? c.lead : c.quizLead} />
        <div className="row"><Button onClick={() => { setI(0); setPick(null); setStep(step === "lead" ? "dilemma" : "quiz"); }}>{t(ui.next)}</Button></div>
      </section>
    );
  if (step === "dilemma") {
    const d = c.dilemmas[i];
    return (
      <section key={d.id}>
        <Heading className="scene">{t(d.scene)}</Heading>
        <Choices label={t(d.scene)} value={pick === null ? undefined : String(pick)} options={d.options.map((o, k) => ({ id: String(k), text: t(o.text) }))} onPick={(k) => { cue("tap"); setPick(Number(k)); }} />
        {pick !== null ? (
          <div className="after" aria-live="polite">
            <p><b>{t(c.opensLabel)}</b> {t(d.options[pick].opens)}</p>
            <p><b>{t(c.costsLabel)}</b> {t(d.options[pick].costs)}</p>
            <p className="soft">{t(c.dilemmaNote)}</p>
            <div className="row"><Button onClick={() => { setPick(null); if (i + 1 < c.dilemmas.length) setI(i + 1); else setStep("quizlead"); }}>{t(ui.next)}</Button></div>
          </div>
        ) : null}
      </section>
    );
  }
  if (step === "quiz") {
    const q = c.quiz[i];
    return (
      <section key={i}>
        <p className="soft count">{n(i + 1)} / {n(c.quiz.length)}</p>
        <Heading className="scene">{t(q.q)}</Heading>
        <div className="choices" role="group" aria-label={t(q.q)}>
          {quiz[i].map((k) => {
            const o = q.options[k];
            return (
              <button key={k} type="button" aria-pressed={pick === k} disabled={pick !== null} className={pick !== null ? (o.right ? "right" : pick === k ? "off" : "dim") : ""}
                onClick={() => { cue(o.right ? "open" : "tap"); setPick(k); if (o.right) setRight(right + 1); }}>{t(o.text)}</button>
            );
          })}
        </div>
        {pick !== null ? (
          <div className="after" aria-live="polite">
            <p>{t(q.options[pick].why)}</p>
            {!q.options[pick].right ? <p>{t(q.options.find((o) => o.right)!.why)}</p> : null}
            <div className="row">
              <Button onClick={() => {
                setPick(null);
                if (i + 1 < c.quiz.length) setI(i + 1);
                else { saveResult("gate", { right, n: c.quiz.length }); setStep("result"); }
              }}>{t(ui.next)}</Button>
            </div>
          </div>
        ) : null}
      </section>
    );
  }
  return (
    <section>
      <Heading className="line">{f(c.result, { right, n: c.quiz.length })}</Heading>
      <p>{t(c.resultNote)}</p>
      <div className="row"><Button onClick={() => setStep("why")}>{t(ui.next)}</Button></div>
    </section>
  );
}

/* ------------------------------------------------ Outside: the field experiment */
export function Vow({ onDone }: StageProps) {
  const { w1, t } = useGame();
  const c = w1.vow;
  const [id, setId] = useState<string>();
  const [cueText, setCue] = useState("");
  const [act, setAct] = useState("");
  const [predict, setPredict] = useState("");
  const [why, setWhy] = useState(false);
  if (why) return <Why stage="vow" onDone={onDone} />;
  return (
    <section>
      <Heading>{t(w1.places.vow)}</Heading>
      <Tell line={c.lead} />
      <Choices label={t(c.lead)} inline value={id} options={c.templates.map((x) => ({ id: x.id, text: t(x.name) }))}
        onPick={(v) => { const x = c.templates.find((y) => y.id === v)!; setId(v); setCue(t(x.cue)); setAct(t(x.act)); }} />
      {id ? (
        <div className="vow">
          <label>{t(c.ifLabel)}<input id="cue" value={cueText} maxLength={160} dir={typed(cueText)} onChange={(e) => setCue(e.target.value)} /></label>
          <label>{t(c.thenLabel)}<input id="act" value={act} maxLength={160} dir={typed(act)} onChange={(e) => setAct(e.target.value)} /></label>
          <label>{t(c.predict)}<textarea id="predict" rows={2} value={predict} maxLength={600} dir={typed(predict)} onChange={(e) => setPredict(e.target.value)} /></label>
          <p className="soft">{t(c.journal)}</p>
        </div>
      ) : null}
      <div className="row">
        <Button disabled={!id || !cueText.trim() || !act.trim()} onClick={() => {
          const body: ExperimentBody = { cue: cueText.trim(), act: act.trim(), predict: predict.trim(), startedOn: today(), days: {} };
          store.put("w1.experiment", "experiment", body);
          setWhy(true);
        }}>{t(c.start)}</Button>
        <Button kind="quiet" onClick={() => setWhy(true)}>{t(c.later)}</Button>
      </div>
    </section>
  );
}
