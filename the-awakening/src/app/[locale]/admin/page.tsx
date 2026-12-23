import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ActionForm, type Messages } from "@/admin/ActionForm";
import { addClaim, addSource, removeMedia, review, saveMedia, saveText, saveWorld, setAccess, setRole } from "@/admin/actions";
import { admin as a } from "@/content/admin";
import { categories, claims as ownClaims, sources as ownSources, type Category } from "@/content/evidence";
import { ui } from "@/content/ui";
import { world1 } from "@/content/world1";
import { worlds as ownWorlds } from "@/content/worlds";
import { stages } from "@/engine/journey";
import { slots, type Media } from "@/engine/media";
import { fill, flatten, num, type L, type Locale } from "@/lib/l10n";
import { getMe, getSupabase, type Role } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[locale]/admin">): Promise<Metadata> {
  return { title: a.title[(await params).locale as Locale], robots: { index: false } };
}

type Db = NonNullable<Awaited<ReturnType<typeof getSupabase>>>;
type Ctx = { db: Db; t: (l: L) => string; locale: Locale; role: Role; q: string; only: boolean; messages: Messages };
const TABS = ["overview", "worlds", "texts", "research", "media", "people"] as const;
type Tab = (typeof TABS)[number];
const may: Record<Tab, Role[]> = { overview: ["editor", "reviewer"], worlds: ["editor"], texts: ["editor"], research: ["editor", "reviewer"], media: ["editor"], people: [] };

/** A field asked for in both languages, each written in its own direction. */
function Both({ c, name, label, en = "", ar = "", rows = 2 }: { c: Ctx; name: string; label: string; en?: string; ar?: string; rows?: number }) {
  return (
    <fieldset className="both">
      <legend>{label}</legend>
      <label>{c.t(a.english)}<textarea name={name ? `${name}_en` : "en"} defaultValue={en} rows={rows} dir="ltr" lang="en" required /></label>
      <label>{c.t(a.arabic)}<textarea name={name ? `${name}_ar` : "ar"} defaultValue={ar} rows={rows} dir="rtl" lang="ar" required /></label>
    </fieldset>
  );
}
const Field = ({ label, children }: { label: string; children: ReactNode }) => <label>{label}{children}</label>;
const Pick = ({ name, options, value }: { name: string; options: [string, string][]; value?: string }) => (
  <select name={name} defaultValue={value}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
);

async function Overview({ c }: { c: Ctx }) {
  const { data } = await c.db.rpc("stats");
  const s = data as { players: number; journeys: number; finished: number; stages: Record<string, number> } | null;
  if (!s) return null;
  const top = Math.max(1, ...Object.values(s.stages));
  return (
    <>
      <p className="lead">{c.t(a.overview.lead)}</p>
      <dl className="counts">
        {([["players", s.players], ["journeys", s.journeys], ["finished", s.finished]] as const).map(([k, v]) => <div key={k}><dt>{c.t(a.overview[k])}</dt><dd>{num(v, c.locale)}</dd></div>)}
      </dl>
      <h2>{c.t(a.overview.reached)}</h2>
      <div className="bars">{stages.map((id) => <div key={id}><span>{c.t(world1.places[id])}</span><i style={{ width: `${((s.stages[id] ?? 0) / top) * 100}%` }} /><b>{num(s.stages[id] ?? 0, c.locale)}</b></div>)}</div>
      <p className="soft">{c.t(a.overview.guests)}</p>
    </>
  );
}

async function Worlds({ c }: { c: Ctx }) {
  const { data } = await c.db.from("worlds").select("*").order("n");
  const rows = data ?? [];
  const all = [...ownWorlds.map((w) => {
    const r = rows.find((x) => x.n === w.n);
    return r ?? { n: w.n, title_en: w.title.en, title_ar: w.title.ar, question_en: w.question.en, question_ar: w.question.ar, experience_en: w.experience.en, experience_ar: w.experience.ar, published: w.status === "open" };
  }), ...rows.filter((r) => !ownWorlds.some((w) => w.n === r.n))];
  const form = (w: Record<string, string>, published: boolean) => (
    <>
      <Both c={c} name="title" label={c.t(a.worlds.name)} en={w.title_en} ar={w.title_ar} rows={1} />
      <Both c={c} name="question" label={c.t(a.worlds.question)} en={w.question_en} ar={w.question_ar} />
      <Both c={c} name="experience" label={c.t(a.worlds.experience)} en={w.experience_en} ar={w.experience_ar} />
      <label className="tick"><input type="checkbox" name="published" defaultChecked={published} /> {c.t(a.worlds.published)}</label>
      <button className="btn main">{c.t(a.save)}</button>
    </>
  );
  return (
    <>
      <p className="lead">{c.t(a.worlds.lead)}</p>
      {all.map((w) => (
        <details key={w.n}>
          <summary><b>{num(w.n, c.locale)}</b> {w[`title_${c.locale}`]} <small>{ownWorlds.find((o) => o.n === w.n)?.status === "open" ? (w.published ? c.t(a.worlds.published) : "") : c.t(a.worlds.unbuilt)}</small></summary>
          <ActionForm action={saveWorld} messages={c.messages}><input type="hidden" name="n" value={w.n} />{form(w, w.published)}</ActionForm>
        </details>
      ))}
      <details className="new">
        <summary>{c.t(a.worlds.add)}</summary>
        <ActionForm action={saveWorld} messages={c.messages} clears><Field label={c.t(a.worlds.number)}><input name="n" type="number" min={1} max={99} defaultValue={Math.max(...all.map((w) => w.n)) + 1} required /></Field>{form({}, false)}</ActionForm>
      </details>
    </>
  );
}

async function Texts({ c }: { c: Ctx }) {
  const { data } = await c.db.from("texts").select("key,status,en,ar");
  const edits = new Map((data ?? []).map((r) => [`${r.key}|${r.status}`, r]));
  const every = Object.entries({ ...flatten(world1, "w1"), ...flatten(ui, "ui") });
  const words = c.q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = every.filter(([key, l]) => {
    const d = edits.get(`${key}|draft`), p = edits.get(`${key}|published`);
    if (c.only && !d && !p) return false;
    const hay = [key, l.en, l.ar, d?.en, d?.ar, p?.en, p?.ar].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  const shown = found.slice(0, 30);
  return (
    <>
      <p className="lead">{c.t(a.texts.lead)}</p>
      <form className="find">
        <input type="hidden" name="tab" value="texts" />
        <input type="search" name="q" defaultValue={c.q} aria-label={c.t(a.texts.search)} placeholder={c.t(a.texts.search)} />
        <label className="tick"><input type="checkbox" name="only" defaultChecked={c.only} /> {c.t(a.texts.changedOnly)}</label>
        <button className="btn quiet">{c.t(a.texts.find)}</button>
      </form>
      <p className="soft">{fill(c.t(a.texts.count), { n: shown.length, all: found.length }, c.locale)}</p>
      {shown.map(([key, l]) => {
        const d = edits.get(`${key}|draft`), p = edits.get(`${key}|published`);
        const now = d ?? p ?? l;
        return (
          <ActionForm key={`${key}${now.en}${now.ar}`} action={saveText} messages={c.messages} className="textline">
            <input type="hidden" name="key" value={key} />
            <Both c={c} name="" label={key} en={now.en} ar={now.ar} />
            <div className="row">
              {d || p ? <small>{c.t(d ? a.texts.isDraft : a.texts.isLive)}</small> : null}
              <button className="btn quiet" name="intent" value="draft">{c.t(a.texts.draft)}</button>
              <button className="btn quiet" name="intent" value="publish">{c.t(a.texts.publish)}</button>
              {d || p ? <button className="btn quiet" name="intent" value="revert">{c.t(a.texts.revert)}</button> : null}
            </div>
          </ActionForm>
        );
      })}
    </>
  );
}

async function Research({ c }: { c: Ctx }) {
  const r = a.research;
  const [{ data: rows }, { data: reviews }, { data: extra }] = await Promise.all([
    c.db.from("claims").select("*, claim_sources(source_id)").order("created_at", { ascending: false }),
    c.db.from("reviews").select("id,claim_id,decision,note,created_at").order("id", { ascending: false }),
    c.db.from("sources").select("id,title,authors,year,url,checked_level").order("created_at", { ascending: false }),
  ]);
  const list = [
    ...(rows ?? []).map((x) => ({ id: x.id as string, own: false, category: x.category as Category, statement: { en: x.statement_en, ar: x.statement_ar } as L, limits: { en: x.limits_en, ar: x.limits_ar } as L, sources: (x.claim_sources as { source_id: string }[]).map((s) => s.source_id) })),
    ...ownClaims.map((x) => ({ id: x.id, own: true, category: x.category, statement: x.statement, limits: x.limits, sources: x.sources })),
  ];
  const srcs = [...(extra ?? []).filter((x) => !ownSources.some((s) => s.id === x.id)), ...ownSources.map((s) => ({ id: s.id, title: s.title, authors: s.authors, year: s.year, url: s.url, checked_level: s.checked.level }))];
  const reviewer = c.role === "reviewer" || c.role === "admin";
  return (
    <>
      <p className="lead">{c.t(r.lead)}</p>
      {list.map((x) => {
        const past = (reviews ?? []).filter((v) => v.claim_id === x.id);
        const state = (past[0]?.decision as "approve" | "changes" | "retire" | undefined) ?? (x.own ? "builtin" : "waiting");
        return (
          <details key={x.id}>
            <summary><b className={`cat cat-${x.category}`}><b>{x.category}</b></b> {c.t(x.statement)} <small className={`st-${state}`}>{c.t(r.state[state])}</small></summary>
            <p><b>{c.t(r.limits).replace(/ \(.*/, "")}:</b> {c.t(x.limits)}</p>
            <ul className="sources">{x.sources.map((id) => srcs.find((s) => s.id === id)).filter((s) => s !== undefined).map((s) => <li key={s.id} dir="ltr"><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> {s.authors} ({s.year})</li>)}</ul>
            {past.length ? <><h3>{c.t(r.history)}</h3><ul className="sources">{past.map((v) => <li key={v.id}><time dir="ltr">{String(v.created_at).slice(0, 10)}</time> · {c.t(r.state[v.decision as "approve"])} · <span dir="auto">{v.note}</span></li>)}</ul></> : null}
            {reviewer ? (
              <ActionForm action={review} messages={c.messages} clears>
                <input type="hidden" name="claim_id" value={x.id} />
                <Field label={c.t(r.decision)}><Pick name="decision" options={[["approve", c.t(r.approve)], ["changes", c.t(r.changes)], ["retire", c.t(r.retire)]]} /></Field>
                <Field label={c.t(r.note)}><textarea name="note" rows={2} dir="auto" minLength={10} required /></Field>
                <button className="btn main">{c.t(r.review)}</button>
              </ActionForm>
            ) : null}
          </details>
        );
      })}
      <details className="new">
        <summary>{c.t(r.addSource)}</summary>
        <ActionForm action={addSource} messages={c.messages} clears>
          <Field label={c.t(r.id)}><input name="id" pattern="[a-z0-9\-]{2,60}" dir="ltr" required /></Field>
          {(["sTitle:title", "authors", "year", "venue", "url", "doi"] as const).map((k) => {
            const [label, name = label] = k.split(":") as ["sTitle" | "authors" | "year" | "venue" | "url" | "doi", string?];
            return <Field key={k} label={c.t(r[label])}><input name={name} dir={name === "url" || name === "doi" ? "ltr" : "auto"} type={name === "url" ? "url" : "text"} required={name !== "doi"} /></Field>;
          })}
          <Field label={c.t(r.kind)}><Pick name="kind" options={Object.entries(r.kinds).map(([k, l]) => [k, c.t(l)])} /></Field>
          <Field label={c.t(r.level)}><Pick name="checked_level" options={(["record", "abstract", "secondary"] as const).map((k) => [k, c.t(ui.evidence.level[k])])} /></Field>
          <label className="tick"><input type="checkbox" name="honest" required /> {c.t(r.honest)}</label>
          <button className="btn main">{c.t(a.save)}</button>
        </ActionForm>
      </details>
      <details className="new">
        <summary>{c.t(r.addClaim)}</summary>
        <ActionForm action={addClaim} messages={c.messages} clears>
          <Field label={c.t(r.id)}><input name="id" pattern="[a-z0-9\-]{2,60}" dir="ltr" required /></Field>
          <Field label={c.t(r.world)}><Pick name="world" options={ownWorlds.map((w) => [String(w.n), `${num(w.n, c.locale)}. ${c.t(w.title)}`])} /></Field>
          <Field label={c.t(r.stage)}><Pick name="stage" value="library" options={[["library", c.t(r.library)], ...stages.map((s): [string, string] => [s, c.t(world1.places[s])])]} /></Field>
          <Field label={c.t(r.category)}><Pick name="category" options={(Object.keys(categories) as Category[]).map((k) => [k, `${k}. ${c.t(categories[k].name)}`])} /></Field>
          {(["statement", "summary", "limits", "link"] as const).map((k) => <Both key={k} c={c} name={k} label={c.t(r[k])} />)}
          <Field label={c.t(r.sources)}><select name="sources" multiple required size={8}>{srcs.map((s) => <option key={s.id} value={s.id}>{s.authors} ({s.year}) {s.title}</option>)}</select></Field>
          <button className="btn main">{c.t(a.save)}</button>
        </ActionForm>
      </details>
    </>
  );
}

async function MediaTab({ c }: { c: Ctx }) {
  const m = a.media;
  const { data } = await c.db.from("media").select("*").order("created_at");
  const form = (v?: Media) => (
    <>
      {v ? <input type="hidden" name="id" value={v.id} /> : <Field label={c.t(a.research.id)}><input name="id" pattern="[a-z0-9\-]{2,60}" dir="ltr" required /></Field>}
      <Field label={c.t(m.slot)}><Pick name="slot" value={v?.slot} options={slots.map((s) => [s.id, `${s.id}: ${c.t(s.objective)}`])} /></Field>
      <Field label={c.t(m.provider)}><Pick name="provider" value={v?.provider} options={[["file", c.t(m.file)], ["youtube", "YouTube"], ["vimeo", "Vimeo"]]} /></Field>
      <Field label={c.t(m.ref)}><input name="ref" defaultValue={v?.ref} dir="ltr" required /></Field>
      <Field label={c.t(m.origin)}><Pick name="origin" value={v?.origin} options={Object.entries(m.origins).map(([k, l]) => [k, c.t(l)])} /></Field>
      <Both c={c} name="objective" label={c.t(m.objective)} en={v?.objective_en} ar={v?.objective_ar} />
      <fieldset className="both"><legend>{c.t(m.captions)}</legend>
        <label>{c.t(a.english)}<input name="captions_en" defaultValue={v?.captions_en ?? ""} dir="ltr" /></label>
        <label>{c.t(a.arabic)}<input name="captions_ar" defaultValue={v?.captions_ar ?? ""} dir="ltr" /></label>
      </fieldset>
      <label className="tick"><input type="checkbox" name="ready" defaultChecked={v?.status === "ready"} /> {c.t(m.ready)}</label>
      <button className="btn main">{c.t(a.save)}</button>
    </>
  );
  return (
    <>
      <p className="lead">{c.t(m.lead)}</p>
      {!data?.length ? <p>{c.t(m.none)}</p> : null}
      {((data ?? []) as Media[]).map((v) => (
        <details key={v.id}>
          <summary dir="ltr">{v.id} <small>{v.slot}{v.status === "ready" ? ` · ${c.t(m.ready)}` : ""}</small></summary>
          <ActionForm action={saveMedia} messages={c.messages}>{form(v)}</ActionForm>
          <ActionForm action={removeMedia} messages={c.messages}><input type="hidden" name="id" value={v.id} /><button className="btn quiet">{c.t(m.remove)}</button></ActionForm>
        </details>
      ))}
      <details className="new"><summary>{c.t(m.add)}</summary><ActionForm action={saveMedia} messages={c.messages} clears>{form()}</ActionForm></details>
    </>
  );
}

async function People({ c }: { c: Ctx }) {
  const p = a.people;
  const { data } = await c.db.rpc("list_people", { search: c.q });
  const people = (data ?? []) as { id: string; email: string; role: Role }[];
  const { data: plans } = people.length ? await c.db.from("memberships").select("user_id,period_end").eq("status", "active").in("user_id", people.map((x) => x.id)) : { data: [] };
  return (
    <>
      <p className="lead">{c.t(p.lead)}</p>
      <form className="find"><input type="hidden" name="tab" value="people" /><input type="search" name="q" defaultValue={c.q} aria-label={c.t(p.search)} placeholder={c.t(p.search)} /><button className="btn quiet">{c.t(a.texts.find)}</button></form>
      {!people.length ? <p>{c.t(p.none)}</p> : null}
      <ul className="people">
        {people.map((x) => {
          const plan = plans?.find((m) => m.user_id === x.id);
          return (
            <li key={`${x.id}${x.role}`}>
              <bdi>{x.email}</bdi>
              <ActionForm action={setRole} messages={c.messages}><input type="hidden" name="id" value={x.id} /><label>{c.t(p.role)} <Pick name="role" value={x.role} options={Object.entries(p.roles).map(([k, l]) => [k, c.t(l)])} /></label><button className="btn quiet">{c.t(a.save)}</button></ActionForm>
              <ActionForm action={setAccess} messages={c.messages}><input type="hidden" name="id" value={x.id} /><span>{c.t(p.access)} {plan ? <small>{fill(c.t(p.until), { d: String(plan.period_end).slice(0, 10) }, c.locale)}</small> : null}</span><button className="btn quiet" name="intent" value={plan ? "revoke" : "grant"}>{c.t(plan ? p.revoke : p.grant)}</button></ActionForm>
            </li>
          );
        })}
      </ul>
    </>
  );
}

const views: Record<Tab, (p: { c: Ctx }) => Promise<ReactNode>> = { overview: Overview, worlds: Worlds, texts: Texts, research: Research, media: MediaTab, people: People };

export default async function Page({ params, searchParams }: PageProps<"/[locale]/admin">) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const t = (l: L) => l[locale];
  const db = await getSupabase();
  if (!db) return <div className="page"><h1>{t(a.title)}</h1><p className="lead">{t(a.off)}</p></div>;
  const me = await getMe();
  if (!me || me.role === "player")
    return <div className="page"><h1>{t(a.title)}</h1><p className="lead">{t(a.denied)}</p>{!me ? <Link className="btn main" href={`/${locale}/auth`}>{t(ui.auth.in)}</Link> : null}</div>;
  const allowed = TABS.filter((x) => me.role === "admin" || may[x].includes(me.role));
  const tab = allowed.find((x) => x === sp.tab) ?? "overview";
  const messages: Messages = { saved: t(a.saved), failed: t(a.failed), notAllowed: t(a.notAllowed), taken: t(a.taken), linked: t(a.linked), lastAdmin: t(a.lastAdmin), placeholders: t(a.placeholders), needCaptions: t(a.media.needCaptions), invalid: t(a.invalid) };
  const View = views[tab];
  return (
    <div className="page admin">
      <h1>{t(a.title)}</h1>
      <nav className="filters" aria-label={t(a.title)}>{allowed.map((x) => <Link key={x} href={`/${locale}/admin?tab=${x}`} aria-current={x === tab ? "page" : undefined}>{t(a.tabs[x])}</Link>)}</nav>
      <View c={{ db, t, locale, role: me.role, q: typeof sp.q === "string" ? sp.q : "", only: sp.only === "on", messages }} />
    </div>
  );
}
