"use client";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { buttonClass, buttonGhostClass, inputClass, Notice } from "../ui";

type Msg = { role: "user" | "assistant"; content: string; citations?: { id: string; verified: boolean }[]; docs?: Doc[] };
type Doc = { id: string; title: string; sourceId: string };

const STORE = "allisan.companion";

/** Turn [[doc-id]] markers into small citation chips; unverified ids are flagged. */
function renderAnswer(text: string, docs: Doc[] = []) {
  const ids = new Set(docs.map((d) => d.id));
  const parts = text.split(/(\[\[[^\]\s]+\]\])/g);
  return parts.map((p, i) => {
    const m = p.match(/^\[\[([^\]\s]+)\]\]$/);
    if (!m) return <Fragment key={i}>{p}</Fragment>;
    const ok = ids.has(m[1]);
    return (
      <sup key={i} className={`mx-0.5 rounded px-1 text-[10px] ${ok ? "bg-emerald-100 text-emerald-900" : "bg-danger/10 text-danger"}`} title={ok ? m[1] : `unverified: ${m[1]}`} dir="ltr">
        {m[1]}
      </sup>
    );
  });
}

export function Chat({ verseKey, verseText, configured, signedInRequired }: {
  verseKey: string | null;
  verseText: string | null;
  configured: boolean;
  signedInRequired: boolean;
}) {
  const t = useTranslations("assistant");
  const locale = useLocale() as "ar" | "en";
  const storeKey = `${STORE}:${verseKey ?? "general"}`;
  const [messages, setMessages] = useState<Msg[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // The conversation survives language switches and reloads (sessionStorage).
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storeKey) ?? "null");
      if (saved) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from storage once
        setMessages(saved.messages ?? []);
        setConversationId(saved.conversationId ?? null);
      }
    } catch {}
  }, [storeKey]);
  useEffect(() => {
    try {
      sessionStorage.setItem(storeKey, JSON.stringify({ messages, conversationId }));
    } catch {}
  }, [messages, conversationId, storeKey]);

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    setError(null);
    const history: Msg[] = [...messages, { role: "user", content: question }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          locale,
          verseKey,
          conversationId,
          messages: history.map(({ role, content }) => ({ role, content })),
        }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        if (data.error === "quota_exceeded") setError(t("quotaExceeded"));
        else if (data.error === "unauthorized") setError(t("signInRequired"));
        else if (data.error === "ai_not_configured") setError(t("notConfigured"));
        else setError(t("error"));
        setMessages(history);
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let answer = "";
      let docs: Doc[] = [];
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const l of lines) {
          if (!l.trim()) continue;
          const ev = JSON.parse(l);
          if (ev.type === "meta") {
            docs = ev.docs;
            setUsage(ev.usage);
            if (ev.conversationId) setConversationId(ev.conversationId);
          } else if (ev.type === "text") {
            answer += ev.text;
            setMessages([...history, { role: "assistant", content: answer, docs }]);
          } else if (ev.type === "done") {
            setMessages([...history, { role: "assistant", content: answer, docs, citations: ev.citations }]);
          } else if (ev.type === "error") {
            setError(t("error"));
          }
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(t("error"));
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  if (!configured) return <Notice tone="warn">{t("notConfigured")}</Notice>;

  const examples = [t("examples.one"), t("examples.two"), t("examples.three")];

  return (
    <div className="space-y-4">
      {verseKey ? (
        <div className="paper flex flex-wrap items-center gap-3 px-4 py-3">
          <span className="text-sm text-ink-soft">{t("contextVerse")}:</span>
          <Link href={`/quran/${verseKey.replace(":", "/")}`} className="text-sm text-emerald-700 underline" dir="ltr">{verseKey}</Link>
          <span className="quran text-xl" lang="ar">{verseText}</span>
        </div>
      ) : null}

      {signedInRequired ? (
        <Notice tone="lock">
          <Link href="/auth/login" className="underline underline-offset-4">{t("signInRequired")}</Link>
        </Notice>
      ) : null}

      <ol className="space-y-4" aria-live="polite">
        {messages.map((m, i) => (
          <li key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={m.role === "user" ? "max-w-[85%] rounded-2xl bg-emerald-800 px-4 py-3 text-ivory" : "paper px-5 py-4"}>
              <div className="whitespace-pre-wrap leading-relaxed" dir="auto">
                {m.role === "assistant" ? renderAnswer(m.content, m.docs) || (busy ? "…" : "") : m.content}
              </div>
              {m.role === "assistant" && m.docs?.length && m.content ? (
                <details className="mt-3 text-xs text-ink-soft">
                  <summary className="cursor-pointer">{t("citations")} ({m.docs.length})</summary>
                  <ul className="mt-2 space-y-1" dir="ltr">
                    {m.docs.map((d) => (
                      <li key={d.id}>
                        <code className="text-emerald-800">{d.id}</code> — {d.title}
                        {m.citations?.some((c) => c.id === d.id) ? " ✓" : ""}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              {m.role === "assistant" && m.content && !busy && i === messages.length - 1 ? (
                <button type="button" className="mt-3 text-sm text-emerald-700 underline underline-offset-4" onClick={() => ask(t("howArrivedPrompt"))}>
                  {t("howArrived")}
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ol>

      {!messages.length ? (
        <ul className="flex flex-wrap gap-2">
          {examples.map((q) => (
            <li key={q}>
              <button type="button" className={buttonGhostClass} onClick={() => ask(q)} disabled={busy || signedInRequired}>{q}</button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}

      <form onSubmit={(e) => { e.preventDefault(); void ask(input); }} className="flex gap-2">
        <label htmlFor="q" className="sr-only">{t("placeholder")}</label>
        <textarea id="q" rows={2} dir="auto" maxLength={4000} className={inputClass} placeholder={t("placeholder")} value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(input); } }}
          disabled={signedInRequired} />
        {busy ? (
          <button type="button" className={buttonGhostClass} onClick={() => abortRef.current?.abort()}>{t("stop")}</button>
        ) : (
          <button type="submit" className={buttonClass} disabled={!input.trim() || signedInRequired}>{t("send")}</button>
        )}
      </form>
      <p className="text-xs text-ink-soft">
        {usage ? `${t("quota", { used: usage.used, limit: usage.limit })} · ` : ""}
        {t("disclaimer")}
      </p>
    </div>
  );
}
