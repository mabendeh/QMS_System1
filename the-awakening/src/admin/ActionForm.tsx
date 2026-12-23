"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import type { Outcome } from "./actions";

export type Messages = Record<Exclude<Extract<Outcome, { ok: false }>["why"], "invalid" | "other">, string> & { saved: string; failed: string; invalid: string };

/** Submits without React's automatic reset, so a rejected form keeps everything that was typed. */
export function ActionForm({ action, messages, clears, className, children }: { action: (f: FormData) => Promise<Outcome>; messages: Messages; clears?: boolean; className?: string; children: ReactNode }) {
  const [said, setSaid] = useState<Outcome | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  const text = !said ? "" : said.ok ? messages.saved : messages.failed.replace("{why}", said.why === "invalid" ? messages.invalid.replace("{fields}", (said.fields ?? []).join(", ")) : said.why === "other" ? "" : messages[said.why]);
  return (
    <form className={className} aria-busy={busy} onSubmit={(e) => {
      e.preventDefault();
      if (busy) return;
      const form = e.currentTarget;
      const data = new FormData(form, (e.nativeEvent as SubmitEvent).submitter);
      setSaid(null);
      start(async () => {
        const r = await action(data).catch((): Outcome => ({ ok: false, why: "other" }));
        setSaid(r);
        if (r.ok) {
          if (clears) form.reset();
          router.refresh();
        }
      });
    }}>
      {children}
      <p role="status" className={said && !said.ok ? "err" : "soft"}>{text}</p>
    </form>
  );
}
