"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { categories, claimsFor, type Claim, type StageId } from "@/content/evidence";
import type { L } from "@/lib/l10n";
import { useGame } from "./context";
import { store } from "./store";

/** A heading that takes focus when a new step appears, so keyboard and screen-reader users follow the story. */
export function Heading({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return <h2 ref={ref} tabIndex={-1} className={className}>{children}</h2>;
}

/** Narration: shown as text always, spoken when the player asked for a voice. */
export function Tell({ line, className = "tell" }: { line: L; className?: string }) {
  const { t, say } = useGame();
  const text = t(line);
  useEffect(() => say(text), [say, text]);
  return <p className={className}>{text}</p>;
}

export function Button({ children, onClick, kind = "main", disabled, id }: { children: ReactNode; onClick: () => void; kind?: "main" | "quiet"; disabled?: boolean; id?: string }) {
  return <button type="button" id={id} className={`btn ${kind}`} onClick={onClick} disabled={disabled}>{children}</button>;
}

/** Written text finds its own direction; an empty field follows the page, so its hint reads correctly. */
export const typed = (v: string) => (v ? "auto" : undefined);

/** Large single-choice list. */
export function Choices<T extends string>({ label, options, value, onPick, inline }: { label: string; options: { id: T; text: string }[]; value?: T; onPick: (id: T) => void; inline?: boolean }) {
  return (
    <div role="group" aria-label={label} className={inline ? "choices inline" : "choices"}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onPick(o.id)}>{o.text}</button>
      ))}
    </div>
  );
}

/** THE MOMENT OF REALIZATION: the world goes quiet, one question, no required answer. */
export function Moment({ stage, onDone }: { stage: StageId; onDone: () => void }) {
  const { w1, t, ui, cue, journey } = useGame();
  const questions = w1.moments[stage] ?? [];
  const [i, setI] = useState(0);
  const id = `w1.${stage}.${i}`;
  const saved = journey.entries[id];
  const initial = saved && !saved.deleted ? ((saved.body as { text?: string } | null)?.text ?? "") : "";
  const [text, setText] = useState(initial);
  useEffect(() => cue("realise"), [cue]);
  const advance = (keep: boolean) => {
    if (keep && text.trim()) store.put(id, "reflection", { text: text.trim().slice(0, 4000), stage, q: i });
    if (i + 1 < questions.length) {
      const nx = store.get().entries[`w1.${stage}.${i + 1}`];
      setText(nx && !nx.deleted ? ((nx.body as { text?: string } | null)?.text ?? "") : "");
      setI(i + 1);
    } else onDone();
  };
  return (
    <section className="moment" key={i}>
      <p className="soft">{t(ui.moment.title)}</p>
      <Heading>{t(questions[i])}</Heading>
      <textarea id="reflection" aria-label={t(questions[i])} value={text} onChange={(e) => setText(e.target.value)} placeholder={t(ui.moment.placeholder)} rows={3} maxLength={4000} dir={typed(text)} />
      <div className="row">
        <Button onClick={() => advance(true)} disabled={!text.trim()}>{t(ui.moment.keep)}</Button>
        <Button kind="quiet" onClick={() => advance(false)}>{t(ui.moment.pass)}</Button>
      </div>
    </section>
  );
}

export function CategoryMark({ c }: { c: Claim["category"] }) {
  const { t } = useGame();
  return <span className={`cat cat-${c}`} title={t(categories[c].meaning)}><b>{c}</b> {t(categories[c].name)}</span>;
}

export function ClaimCard({ claim, context }: { claim: Claim; context?: boolean }) {
  const { t, ui, live } = useGame();
  return (
    <article className="claim">
      <CategoryMark c={claim.category} />
      <h3>{t(claim.statement)}</h3>
      <p>{t(claim.summary)}</p>
      {context ? <p className="soft">{t(ui.evidence.inGame)}: {t(claim.link)}</p> : null}
      <details onToggle={(e) => {
        if (e.currentTarget.open && !store.get().progress.limitsRead.includes(claim.id)) store.progress((p) => ({ limitsRead: [...p.limitsRead, claim.id] }));
      }}>
        <summary>{t(ui.why.limits)}</summary>
        <p>{t(claim.limits)}</p>
      </details>
      <details>
        <summary>{t(ui.why.sources)}</summary>
        <ul className="sources">
          {claim.sources.map((id) => live.sources.find((s) => s.id === id)).filter((s) => s !== undefined).map((s) => (
            <li key={s.id}>
              <span dir="ltr"><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> {s.authors} ({s.year}). {s.venue}.</span>
              <small>{t(ui.evidence.level[s.checked.level])}. {t(ui.evidence.checked)}: <span dir="ltr">{s.checked.on}</span></small>
            </li>
          ))}
        </ul>
      </details>
    </article>
  );
}

/** UNDERSTAND: only after the player has lived it. */
export function Why({ stage, onDone }: { stage: StageId; onDone: () => void }) {
  const { t, ui, live } = useGame();
  return (
    <section>
      <Heading>{t(ui.why.title)}</Heading>
      {claimsFor(stage, live.claims).map((c) => <ClaimCard key={c.id} claim={c} />)}
      <div className="row"><Button onClick={onDone}>{t(ui.why.finish)}</Button></div>
    </section>
  );
}
