import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { countArgs, formatNumber, particleHref } from "@/lib/format";
import { getParticleIndex } from "@/lib/quran/data";
import { particleLabel } from "@/lib/quran/morphology";

export async function generateMetadata({ params }: PageProps<"/[locale]/particles">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "particles" });
  return { title: t("title") };
}

export default async function ParticlesPage({ params }: PageProps<"/[locale]/particles">) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("particles");

  const groups = new Map<string, { lemma: string; count: number; lemmaFromForm: boolean }[]>();
  for (const e of Object.values(await getParticleIndex())) {
    if (!groups.has(e.pos)) groups.set(e.pos, []);
    groups.get(e.pos)!.push({ lemma: e.lemma, count: e.count, lemmaFromForm: e.lemmaFromForm });
  }
  const sections = [...groups.entries()]
    .map(([pos, items]) => ({ pos, items: items.sort((a, b) => b.count - a.count), total: items.reduce((n, i) => n + i.count, 0) }))
    .sort((a, b) => b.total - a.total);
  const totalParticles = sections.reduce((n, s) => n + s.items.length, 0);

  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="mt-2 max-w-3xl text-ink-soft">{t("lead")}</p>
      <p className="mt-1 text-sm text-ink-soft">{t("particleCount", countArgs(locale, totalParticles))}</p>

      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {sections.map((s) => (
          <Card key={s.pos} data-pos={s.pos}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-lg text-emerald-900">{particleLabel(s.pos)[locale]}</h2>
              <span className="font-mono text-xs text-ink-soft" dir="ltr" title={t("tag")}>{s.pos}</span>
            </div>
            <p className="text-xs text-ink-soft">{t("uses", countArgs(locale, s.total))}</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {s.items.map((i) => (
                <li key={i.lemma}>
                  <Link
                    href={particleHref(s.pos, i.lemma)}
                    className="inline-flex items-baseline gap-1.5 rounded-full border border-line bg-ivory px-3 py-0.5 hover:border-gold-soft"
                  >
                    <span className="quran text-xl leading-normal" lang="ar">{i.lemma}</span>
                    <span className="text-xs text-ink-soft tabular-nums">{formatNumber(locale, i.count)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-xs text-ink-soft">{t("sourceNote")}</p>
    </Container>
  );
}
