import { getTranslations } from "next-intl/server";
import { LockedNotice } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { formatNumber, verseHref } from "@/lib/format";
import { getSurahs, getVerse } from "@/lib/quran/data";

/** Verses for a pattern, with their text. `limit` comes from the viewer's plan (checked on the server). */
export async function PatternVerseList({
  keys,
  locale,
  limit,
  upgradePlan,
}: {
  keys: string[];
  locale: "ar" | "en";
  limit: number | null;
  upgradePlan: string;
}) {
  const tv = await getTranslations("verse.analysis");
  const surahs = await getSurahs();
  const shown = limit === null ? keys : keys.slice(0, limit);
  const verses = await Promise.all(
    shown.map(async (k) => {
      const [s, a] = k.split(":").map(Number);
      return { k, s, a, text: (await getVerse(s, a))?.text ?? "" };
    }),
  );
  return (
    <>
      <ul className="mt-3 divide-y divide-line/70" data-testid="pattern-verses">
        {verses.map((v) => (
          <li key={v.k} className="py-3">
            <Link href={verseHref(v.s, v.a)} className="text-sm text-emerald-700 underline underline-offset-4">
              {locale === "ar" ? surahs[v.s - 1].nameAr : surahs[v.s - 1].transliteration} <span dir="ltr">{v.k}</span>
            </Link>
            <p className="quran mt-1 text-xl" lang="ar">{v.text}</p>
          </li>
        ))}
      </ul>
      {limit !== null && keys.length > limit ? (
        <div className="mt-4 space-y-2">
          <p className="text-xs text-ink-soft">{tv("showingFirst", { shown: formatNumber(locale, limit), total: formatNumber(locale, keys.length) })}</p>
          <LockedNotice plan={upgradePlan} />
        </div>
      ) : null}
    </>
  );
}

export async function BackToPatterns() {
  const t = await getTranslations("patterns");
  return (
    <Link href="/patterns" className="text-sm text-emerald-700 underline underline-offset-4">
      {t("back")}
    </Link>
  );
}
