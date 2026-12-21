import type { ComponentProps, ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { EvidenceCategory } from "@/lib/analysis/curated";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-4 sm:px-6 ${className}`}>{children}</div>;
}

export function Card({ children, className = "", ...rest }: ComponentProps<"section">) {
  return (
    <section className={`paper p-5 sm:p-6 ${className}`} {...rest}>
      {children}
    </section>
  );
}

export function SectionTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="font-display text-xl text-emerald-900 sm:text-2xl">{children}</h2>
      {sub ? <p className="mt-1 text-sm text-ink-soft">{sub}</p> : null}
    </div>
  );
}

export function Notice({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "warn" | "lock";
}) {
  const styles = {
    info: "border-emerald-100 bg-emerald-50 text-emerald-900",
    warn: "border-gold-soft bg-gold-50 text-ink",
    lock: "border-line bg-parchment text-ink-soft",
  }[tone];
  return (
    <div role="note" className={`rounded-xl border px-4 py-3 text-sm ${styles}`}>
      {children}
    </div>
  );
}

const evidenceColors: Record<EvidenceCategory, string> = {
  quran: "bg-emerald-900 text-ivory",
  linguistic: "bg-emerald-100 text-emerald-900",
  grammar: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100",
  "classical-tafsir": "bg-gold-50 text-ink ring-1 ring-gold-soft",
  contemporary: "bg-parchment text-ink",
  reflection: "bg-paper text-emerald-700 ring-1 ring-emerald-100",
  psychology: "bg-paper text-ink-soft ring-1 ring-line",
  science: "bg-paper text-ink-soft ring-1 ring-line",
  hypothesis: "bg-paper text-danger ring-1 ring-danger/30",
};

export function EvidenceBadge({ category }: { category: EvidenceCategory }) {
  const t = useTranslations("evidence");
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${evidenceColors[category]}`}
    >
      {t(category)}
    </span>
  );
}

export function LockedNotice({ plan }: { plan: string }) {
  const t = useTranslations("common");
  return (
    <Notice tone="lock">
      <span>{t("locked", { plan })}</span>{" "}
      <Link href="/pricing" className="font-medium text-emerald-700 underline underline-offset-4">
        {t("upgrade")}
      </Link>
    </Notice>
  );
}

export const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-full bg-emerald-800 px-5 py-2.5 text-sm font-medium text-ivory transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50";
export const buttonGhostClass =
  "inline-flex items-center justify-center gap-2 rounded-full border border-emerald-800/20 px-5 py-2.5 text-sm font-medium text-emerald-900 transition hover:bg-emerald-50 disabled:opacity-50";
export const inputClass =
  "w-full rounded-xl border border-line bg-paper px-4 py-2.5 text-ink placeholder:text-ink-soft/60 focus:border-emerald-600 focus:outline-none";
