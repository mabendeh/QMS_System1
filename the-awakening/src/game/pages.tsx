"use client";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { categories, type Category } from "@/content/evidence";
import { canEnter } from "@/engine/access";
import { discoveries, stages, type ExperimentBody } from "@/engine/journey";
import type { BeliefAnswer } from "@/engine/experiments";
import type { City } from "./city";
import { CityView } from "./CityView";
import { useGame } from "./context";
import { store } from "./store";
import { Button, ClaimCard, typed } from "./ui";

export function Shell({ children }: { children: ReactNode }) {
  const { t, ui, platform, live, locale, sound, setSound, voice, setVoice } = useGame();
  const { Link, path } = platform;
  const items = [["/map", ui.nav.map], ["/evidence", ui.nav.evidence], ["/journal", ui.nav.journal], ["/method", ui.nav.method]] as const;
  return (
    <>
      <a className="skip" href="#main">{t(ui.skipToContent)}</a>
      <header className="bar">
        <Link href="/" className="brand">{t(ui.name)}</Link>
        <nav aria-label={t(ui.nav.label)}>
          {items.map(([href, l]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{t(l)}</Link>)}
          {live.user?.staff ? <Link href="/admin">{t(ui.nav.admin)}</Link> : null}
          {live.accounts && !live.user ? <Link href="/auth">{t(ui.nav.signIn)}</Link> : null}
        </nav>
        <div className="tools">
          <button type="button" aria-pressed={sound} aria-label={t(sound ? ui.nav.soundOff : ui.nav.soundOn)} title={t(sound ? ui.nav.soundOff : ui.nav.soundOn)} onClick={() => setSound(!sound)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />{sound ? <path d="M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}</svg>
          </button>
          <button type="button" aria-pressed={voice} aria-label={t(voice ? ui.nav.voiceOff : ui.nav.voiceOn)} title={t(voice ? ui.nav.voiceOff : ui.nav.voiceOn)} onClick={() => setVoice(!voice)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v10.5h-8.5L7 20v-4H4z" />{voice ? <path d="M8 9.5h8M8 12.5h5" /> : null}</svg>
          </button>
          <a href={platform.localeHref(locale === "ar" ? "en" : "ar")} lang={locale === "ar" ? "en" : "ar"} hrefLang={locale === "ar" ? "en" : "ar"}>{locale === "ar" ? "English" : "العربية"}</a>
        </div>
      </header>
      <main id="main">{children}</main>
    </>
  );
}

export function Opening() {
  const { t, ui, platform, journey, setSound } = useGame();
  const onReady = useCallback((c: City) => { c.goto("opening", true); c.setOffset(0, 0.15); }, []);
  return (
    <div className="opening">
      <CityView onReady={onReady} />
      <div className="title">
        <h1>{t(ui.name)}</h1>
        <p>{t(ui.tagline)}</p>
        {/* Browsers allow sound only after a deliberate press, and this is one. */}
        <div onClickCapture={() => setSound(true)}>{platform.Link({ href: "/world/1", className: "btn main", children: t(journey.progress.introSeen ? ui.resume : ui.begin) })}</div>
        <small>{t(ui.openingNote)}</small>
      </div>
    </div>
  );
}

export function MapPage() {
  const { t, f, n, ui, live, platform, journey } = useGame();
  const done = journey.progress.done.length;
  return (
    <div className="map">
      <div className="maphead"><h1>{t(ui.map.title)}</h1><p>{t(ui.map.lead)}</p></div>
      <ol reversed>
        {[...live.worlds].sort((a, b) => b.n - a.n).map((w) => {
          const access = canEnter(w, live.memberships);
          const body = (
            <>
              <b className="no">{n(w.n)}</b>
              <span className="wt"><strong>{t(w.title)}</strong><em>{t(w.question)}</em><span>{t(w.experience)}</span></span>
              <small>{access === "yes" ? (journey.progress.finishedAt && w.n === 1 ? t(ui.map.finished) : w.n === 1 && done ? f(ui.map.progress, { n: done }) : t(ui.map.open)) : t(access === "plan" ? ui.map.plan : ui.map.building)}</small>
            </>
          );
          return <li key={w.n} value={w.n} className={access}>{access === "yes" ? <platform.Link href={`/world/${w.n}`}>{body}</platform.Link> : <div>{body}</div>}</li>;
        })}
      </ol>
    </div>
  );
}

export function EvidencePage() {
  const { t, ui, live } = useGame();
  const [cat, setCat] = useState<Category | null>(null);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return live.claims.filter((c) => {
      if (cat && c.category !== cat) return false;
      const src = c.sources.map((id) => live.sources.find((s) => s.id === id)).map((s) => (s ? `${s.title} ${s.authors} ${s.year}` : "")).join(" ");
      const hay = [c.statement, c.summary, c.limits].map((l) => `${l.en} ${l.ar}`).join(" ").concat(" ", src).toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [q, cat, live]);
  return (
    <div className="page">
      <h1>{t(ui.evidence.title)}</h1>
      <p className="lead">{t(ui.evidence.lead)}</p>
      <div className="filters">
        <button type="button" aria-pressed={!cat} onClick={() => setCat(null)}>{t(ui.evidence.all)}</button>
        {(Object.keys(categories) as Category[]).map((c) => <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}><b>{c}</b> {t(categories[c].name)}</button>)}
        <input id="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t(ui.evidence.search)} placeholder={t(ui.evidence.search)} dir={typed(q)} />
      </div>
      <p className="soft">{cat ? t(categories[cat].meaning) : t(ui.evidence.fulltext)}</p>
      <div className="claims">{list.map((c) => <ClaimCard key={c.id} claim={c} context />)}</div>
      {list.length === 0 ? <p>{t(ui.evidence.none)}</p> : null}
    </div>
  );
}

export function MethodPage() {
  const { t, ui } = useGame();
  return (
    <div className="page prose">
      <h1>{t(ui.method.title)}</h1>
      <p className="lead">{t(ui.method.lead)}</p>
      {ui.method.sections.map((s, i) => (
        <section key={i}>
          <h2>{t(s.h)}</h2>
          {i === 0 ? <dl>{(Object.keys(categories) as Category[]).map((c) => <div key={c}><dt className={`cat cat-${c}`}><b>{c}</b> {t(categories[c].name)}</dt><dd>{t(categories[c].meaning)}</dd></div>)}</dl> : null}
          {s.p.map((x, k) => <p key={k}>{t(x)}</p>)}
        </section>
      ))}
    </div>
  );
}

const addDays = (iso: string, d: number) => {
  const [y, m, day] = iso.split("-").map(Number);
  return new Date(y, m - 1, day + d);
};
const startOfToday = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

export function JournalPage() {
  const { t, f, ui, w1, journey, ready, live, remote, syncState, platform, locale } = useGame();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  if (!ready) return <div className="page"><h1>{t(ui.journal.title)}</h1></div>;
  const entries = Object.values(journey.entries).filter((e) => !e.deleted && e.body);
  const reflections = entries.filter((e) => e.kind === "reflection").sort((a, b) => stageOrder(a.id) - stageOrder(b.id));
  const beliefs = (journey.entries["w1.beliefs"]?.body as { list?: BeliefAnswer[] } | null)?.list;
  const exp = entries.find((e) => e.id === "w1.experiment")?.body as ExperimentBody | undefined;
  const found = discoveries(journey);
  const data = () => JSON.stringify({ app: "The Awakening", exportedAt: new Date().toISOString(), ...journey }, null, 2);
  const days = exp ? Object.values(exp.days) : [];

  return (
    <div className="page journal">
      <h1>{t(ui.journal.title)}</h1>
      <p className="lead">{t(ui.journal.lead)}</p>

      {exp ? (
        <section>
          <h2>{t(ui.journal.experiment)}</h2>
          <p className="pledge" dir="auto">{t(w1.vow.ifLabel)} {exp.cue}{locale === "ar" ? "، " : ", "}{t(w1.vow.thenLabel)} {/[.?!؟…]$/.test(exp.act) ? exp.act : `${exp.act}.`}</p>
          {exp.predict ? <p><span className="soft">{t(ui.journal.prediction)}:</span> <span dir="auto">{exp.predict}</span></p> : null}
          <ol className="days">
            {Array.from({ length: 7 }, (_, i) => {
              const date = addDays(exp.startedOn, i);
              const future = date > startOfToday();
              const d = exp.days[i];
              const set = (patch: Partial<{ noticed: boolean; note: string }>) =>
                store.put("w1.experiment", "experiment", { ...exp, days: { ...exp.days, [i]: { noticed: d?.noticed ?? false, note: d?.note ?? "", ...patch } } });
              return (
                <li key={i} className={future ? "future" : ""}>
                  <b>{f(ui.journal.day, { n: i + 1 })}</b>
                  <time>{date.toLocaleDateString(locale === "ar" ? "ar-EG" : "en-US", { weekday: "short", day: "numeric", month: "short" })}</time>
                  {!future ? (
                    <>
                      <div className="choices inline" role="group" aria-label={f(ui.journal.day, { n: i + 1 })}>
                        <button type="button" aria-pressed={d?.noticed === true} onClick={() => set({ noticed: true })}>{t(ui.journal.noticed)}</button>
                        <button type="button" aria-pressed={d?.noticed === false} onClick={() => set({ noticed: false })}>{t(ui.journal.missed)}</button>
                      </div>
                      {d ? <input id={`day-${i}`} value={d.note} maxLength={300} dir={typed(d.note)} aria-label={t(ui.journal.dayNote)} placeholder={t(ui.journal.dayNote)} onChange={(e) => set({ note: e.target.value })} /> : null}
                    </>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {days.length ? <p>{f(ui.journal.tally, { n: days.filter((d) => d.noticed).length, m: days.length })} {days.length >= 7 && exp.predict ? t(ui.journal.compare) : ""}</p> : null}
        </section>
      ) : null}

      <section>
        <h2>{t(ui.journal.reflections)}</h2>
        {reflections.length ? reflections.map((e) => {
          const b = e.body as { text: string; stage: string; q: number };
          const question = w1.moments[b.stage]?.[b.q];
          return (
            <article key={e.id} className="entry">
              {question ? <h3>{t(question)}</h3> : null}
              <p dir="auto">{b.text}</p>
              <button type="button" className="text" onClick={() => store.remove(e.id)}>{t(ui.journal.remove)}</button>
            </article>
          );
        }) : <p className="soft">{t(ui.journal.empty)}</p>}
      </section>

      {beliefs?.length ? (
        <section>
          <h2>{t(ui.journal.beliefs)}</h2>
          <ul className="formback">
            {beliefs.map((a) => (
              <li key={a.id}>
                <b dir="auto">{a.text ?? t(w1.archive.beliefs.find((b) => b.id === a.id)?.text ?? { en: a.id, ar: a.id })}</b>
                <small>{[w1.archive.origins.find((o) => o.id === a.origin), w1.archive.verdicts.find((o) => o.id === a.verdict)].filter((x) => x !== undefined).map((x) => t(x.text)).join(" · ")}</small>
              </li>
            ))}
          </ul>
          <button type="button" className="text" onClick={() => store.remove("w1.beliefs")}>{t(ui.journal.remove)}</button>
        </section>
      ) : null}

      {found.length ? (
        <section>
          <h2>{t(ui.journal.discoveries)}</h2>
          <ul className="found-list">{found.map((d) => <li key={d}><b>{t(ui.discovery[d].name)}</b> {t(ui.discovery[d].how)}</li>)}</ul>
        </section>
      ) : null}

      <section className="control">
        <h2>{t(ui.journal.control)}</h2>
        <p role="status">{t(!live.user ? ui.journal.onDevice : syncState === "error" ? ui.journal.syncError : syncState === "saving" ? ui.journal.syncing : ui.journal.synced)}</p>
        {live.user && remote ? (
          <label className="switch">
            <input id="backup" type="checkbox" checked={journey.progress.backup.on} onChange={async (e) => {
              const on = e.target.checked;
              if (!on) {
                try { await remote.eraseEntries(live.user!.id); } catch { return setNote(t(ui.journal.syncError)); }
              }
              store.progress({ backup: { on, at: new Date().toISOString() } });
            }} />
            <span><b>{t(ui.journal.backup)}</b> {t(ui.journal.backupNote)}</span>
          </label>
        ) : null}
        <div className="row">
          {!platform.sandbox ? (
            <Button kind="quiet" onClick={() => {
              const url = URL.createObjectURL(new Blob([data()], { type: "application/json" }));
              const a = document.createElement("a");
              a.href = url;
              a.download = "the-awakening-journal.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}>{t(ui.journal.download)}</Button>
          ) : null}
          <Button kind="quiet" onClick={() => navigator.clipboard.writeText(data()).then(() => setNote(t(ui.journal.copied)), () => setNote(t(ui.journal.copyFail)))}>{t(ui.journal.copy)}</Button>
          {!asking ? <Button kind="quiet" onClick={() => setAsking(true)}>{t(ui.journal.erase)}</Button> : null}
          {live.user && remote ? <Button kind="quiet" onClick={() => void remote.signOut()}>{t(ui.journal.signOut)}</Button> : null}
        </div>
        {asking ? (
          <div className="ask" role="alertdialog" aria-label={t(ui.journal.erase)}>
            <p>{t(ui.journal.eraseAsk)}</p>
            <div className="row">
              <Button onClick={async () => {
                try {
                  if (live.user && remote) await remote.erase(live.user.id);
                  store.erase();
                  setNote("");
                } catch { setNote(t(ui.journal.eraseError)); }
                setAsking(false);
              }}>{t(ui.journal.eraseYes)}</Button>
              <Button kind="quiet" onClick={() => setAsking(false)}>{t(ui.journal.eraseNo)}</Button>
            </div>
          </div>
        ) : null}
        <p role="status" className="soft">{note}</p>
      </section>
    </div>
  );
}
const stageOrder = (id: string) => stages.findIndex((s) => id.includes(`.${s}.`)) * 10 + Number(id.at(-1));
