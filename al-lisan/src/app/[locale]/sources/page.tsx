import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui";
import { SOURCES } from "@/lib/sources/registry";

export async function generateMetadata({ params }: PageProps<"/[locale]/sources">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "sources" });
  return { title: t("title") };
}

const tone = {
  integrated: "bg-emerald-800 text-ivory",
  referenced: "bg-gold-50 text-ink ring-1 ring-gold-soft",
  pending: "bg-parchment text-ink-soft",
} as const;

export default async function SourcesPage({ params }: PageProps<"/[locale]/sources">) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("sources");
  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="mt-2 max-w-3xl text-ink-soft">{t("lead")}</p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {SOURCES.map((s) => (
          <li key={s.id} className="paper p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-display text-lg text-emerald-900">{s.title[locale]}</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-xs ${tone[s.verification]}`}>{t(`verification.${s.verification}`)}</span>
            </div>
            <p className="text-sm text-ink-soft">{s.author[locale]}</p>
            <p className="mt-3 text-sm">{s.notes[locale]}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-ink-soft">
              <dt>{t("license")}</dt>
              <dd dir="ltr" className="text-start">{s.license}</dd>
              {s.retrieved ? (
                <>
                  <dt>{t("retrieved")}</dt>
                  <dd dir="ltr" className="text-start">{s.retrieved}</dd>
                </>
              ) : null}
              {s.url ? (
                <>
                  <dt>URL</dt>
                  <dd dir="ltr" className="text-start">
                    <a href={s.url} className="underline" rel="noopener noreferrer" target="_blank">{s.url}</a>
                  </dd>
                </>
              ) : null}
            </dl>
          </li>
        ))}
      </ul>
    </Container>
  );
}
