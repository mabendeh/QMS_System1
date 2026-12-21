import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonClass, buttonGhostClass, Card, Container, EvidenceBadge } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import type { EvidenceCategory } from "@/lib/analysis/curated";
import { formatNumber } from "@/lib/format";
import { getVerse } from "@/lib/quran/data";

const CATEGORIES: EvidenceCategory[] = [
  "quran",
  "linguistic",
  "grammar",
  "classical-tafsir",
  "contemporary",
  "reflection",
  "psychology",
  "science",
  "hypothesis",
];

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const sample = await getVerse(96, 1);

  const pillars = ["reader", "word", "context", "assistant"] as const;

  return (
    <>
      <section className="ornament border-b border-line">
        <Container className="grid gap-10 py-16 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:py-24">
          <div>
            <p className="text-sm font-medium tracking-wide text-gold">{t("eyebrow")}</p>
            <h1 className="font-display mt-4 text-4xl leading-tight text-emerald-950 sm:text-5xl">{t("title")}</h1>
            <p className="mt-5 max-w-xl text-lg text-ink-soft">{t("lead")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/quran" className={buttonClass}>
                {t("ctaRead")}
              </Link>
              <Link href="/quran/96/1?w=1" className={buttonGhostClass}>
                {t("ctaExample")}
              </Link>
            </div>
          </div>

          {sample ? (
            <Card className="relative overflow-hidden bg-emerald-950 text-ivory">
              <p className="text-xs tracking-wide text-gold-soft">{t("sampleLabel")}</p>
              <p className="quran mt-4 text-center text-4xl sm:text-5xl" lang="ar">
                {sample.words.map((w, i) => (
                  <span key={w.location}>
                    <Link
                      href={`/quran/96/1?w=${i + 1}`}
                      className="rounded-lg px-1 transition hover:bg-emerald-800 hover:text-gold-soft"
                    >
                      {sample.tanzilWords?.[i] ?? w.text}
                    </Link>{" "}
                  </span>
                ))}
                <span className="ayah-mark">﴿{formatNumber("ar", 1)}﴾</span>
              </p>
              <p className="mt-6 text-center text-xs text-emerald-100/70">
                {locale === "ar" ? "سورة العلق" : "Surah Al-ʿAlaq"} · 96:1
              </p>
            </Card>
          ) : null}
        </Container>
      </section>

      <Container className="py-16">
        <h2 className="font-display text-2xl text-emerald-900 sm:text-3xl">{t("pillarsTitle")}</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map((p) => (
            <Card key={p}>
              <h3 className="font-display text-lg text-emerald-900">{t(`pillars.${p}.title`)}</h3>
              <p className="mt-2 text-sm text-ink-soft">{t(`pillars.${p}.body`)}</p>
            </Card>
          ))}
        </div>
      </Container>

      <section className="border-y border-line bg-paper">
        <Container className="grid gap-8 py-16 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl text-emerald-900 sm:text-3xl">{t("principlesTitle")}</h2>
            <p className="mt-3 text-ink-soft">{t("principlesLead")}</p>
          </div>
          <ol className="flex flex-wrap content-start gap-2">
            {CATEGORIES.map((c, i) => (
              <li key={c} className="flex items-center gap-1.5">
                <span className="text-xs text-ink-soft">{formatNumber(locale, i + 1)}.</span>
                <EvidenceBadge category={c} />
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <Container className="py-16">
        <h2 className="font-display text-2xl text-emerald-900">{t("roadmapTitle")}</h2>
        <p className="mt-3 max-w-3xl text-ink-soft">{t("roadmapLead")}</p>
      </Container>
    </>
  );
}
