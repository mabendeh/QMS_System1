import { getLocale, getTranslations } from "next-intl/server";
import type { Claim } from "@/lib/analysis/curated";
import { getSource } from "@/lib/sources/registry";
import { EvidenceBadge } from "../ui";

/**
 * Renders curated claims with their evidence category, sources and uncertainty.
 * `parallel` shows the other language underneath (Arabic ⇄ English).
 */
export async function ClaimList({ claims, parallel }: { claims: Claim[]; parallel: boolean }) {
  const locale = (await getLocale()) as "ar" | "en";
  const other = locale === "ar" ? "en" : "ar";
  const t = await getTranslations("verse");
  if (!claims.length) return null;
  return (
    <ul className="space-y-4">
      {claims.map((c, i) => (
        <li key={i} className="rounded-xl border border-line bg-ivory/60 p-4">
          <EvidenceBadge category={c.category} />
          <p className="mt-2 text-ink">{c.text[locale]}</p>
          {parallel ? (
            <p lang={other} dir={other === "ar" ? "rtl" : "ltr"} className="mt-2 border-s-2 border-gold-soft ps-3 text-sm text-ink-soft">
              {c.text[other]}
            </p>
          ) : null}
          {c.uncertainty ? (
            <p className="mt-2 text-sm text-ink-soft">
              <strong className="font-medium text-gold">{t("uncertainty")}: </strong>
              {c.uncertainty[locale]}
            </p>
          ) : null}
          {c.sources.length ? (
            <p className="mt-2 text-xs text-ink-soft">
              {t("sources")}:{" "}
              {c.sources
                .map((id) => getSource(id))
                .filter(Boolean)
                .map((s) => `${s!.author[locale]} — ${s!.title[locale]}`)
                .join(" · ")}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
