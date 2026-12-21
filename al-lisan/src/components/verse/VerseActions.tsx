"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { buttonClass, buttonGhostClass, inputClass } from "../ui";

type Props = {
  surah: number;
  ayah: number;
  signedIn: boolean;
  initiallyBookmarked: boolean;
};

/** Bookmark + personal note for a verse. Persisted through /api/bookmarks and /api/notes (RLS-protected). */
export function VerseActions({ surah, ayah, signedIn, initiallyBookmarked }: Props) {
  const t = useTranslations("verse");
  const tc = useTranslations("common");
  const [bookmarked, setBookmarked] = useState(initiallyBookmarked);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <p className="text-sm text-ink-soft">
        <Link href="/auth/login" className="text-emerald-700 underline underline-offset-4">
          {t("signInToSave")}
        </Link>
      </p>
    );
  }

  async function toggleBookmark() {
    const res = await fetch("/api/bookmarks", {
      method: bookmarked ? "DELETE" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ surah, ayah }),
    });
    if (res.ok) setBookmarked(!bookmarked);
    else setError((await res.json().catch(() => ({}))).error ?? tc("tryAgain"));
  }

  async function saveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    setStatus("saving");
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ surah, ayah, body: note, kind: "reflection" }),
    });
    if (res.ok) {
      setStatus("saved");
      setNote("");
    } else {
      setStatus("error");
      setError((await res.json().catch(() => ({}))).error ?? tc("tryAgain"));
    }
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={toggleBookmark} aria-pressed={bookmarked} className={bookmarked ? buttonClass : buttonGhostClass}>
        {bookmarked ? `★ ${t("bookmarked")}` : `☆ ${t("bookmark")}`}
      </button>
      <form onSubmit={saveNote} className="space-y-2">
        <label htmlFor="note" className="block text-sm text-ink-soft">{t("note")}</label>
        <textarea id="note" rows={3} maxLength={20000} className={inputClass} placeholder={t("notePlaceholder")}
          value={note} onChange={(e) => { setNote(e.target.value); setStatus("idle"); }} />
        <div className="flex items-center gap-3">
          <button type="submit" className={buttonClass} disabled={status === "saving" || !note.trim()}>
            {status === "saving" ? tc("loading") : tc("save")}
          </button>
          {status === "saved" ? <span role="status" className="text-sm text-emerald-700">{tc("saved")}</span> : null}
          {error ? <span role="alert" className="text-sm text-danger">{error}</span> : null}
        </div>
      </form>
    </div>
  );
}
