import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui";
import { SecretsLab, type LabData } from "@/components/secrets/SecretsLab";
import { getSurahs } from "@/lib/quran/data";
import { checkAllClaims, CLAIMS, getBaseRate, getInitials, getUnique, METHOD_LABEL, METHODS } from "@/lib/quran/secrets";

type Props = PageProps<"/[locale]/secrets">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "secrets" });
  return { title: t("title"), description: t("lead") };
}

export default async function SecretsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("secrets");
  const [results, base, initials, unique, surahs] = await Promise.all([
    checkAllClaims(),
    getBaseRate(CLAIMS.map((c) => c.number)),
    getInitials(),
    getUnique(),
    getSurahs(),
  ]);

  const data: LabData = {
    claims: results.map((r) => ({
      id: r.claim.id,
      claim: r.claim.claim,
      number: r.claim.number,
      note: r.claim.note,
      verdict: r.verdict,
      consistent: r.consistent,
      terms: r.terms.map((x) => ({ label: x.term.label, root: x.term.root, counts: x.counts })),
      atNumber: base.atNumber[r.claim.number] ?? 0,
    })),
    methods: METHODS.map((id) => ({ id, label: METHOD_LABEL[id] })),
    base: { lemmas: base.lemmas, equalPairs: base.equalPairs },
    letters: initials.cases,
    unique,
    surahNames: surahs.map((s) => ({ ar: s.nameAr, en: s.transliteration })),
  };

  return (
    <Container className="py-10">
      <p className="text-sm font-semibold tracking-wide text-gold">{t("eyebrow")}</p>
      <h1 className="mt-2 font-display text-4xl text-emerald-950 sm:text-5xl">{t("title")}</h1>
      <p className="mt-3 max-w-3xl text-lg leading-8 text-ink-soft">{t("lead")}</p>
      <SecretsLab data={data} />
    </Container>
  );
}
