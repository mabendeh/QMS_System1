import { getTranslations, setRequestLocale } from "next-intl/server";
import { SubscribeButton } from "@/components/billing/BillingButtons";
import { buttonGhostClass, Card, Container, Notice } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { getPlans, getUserPlan } from "@/lib/billing/entitlements";
import { isStripeConfigured } from "@/lib/billing/stripe";
import { formatMoney, formatNumber } from "@/lib/format";
import { getCurrentUser } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[locale]/pricing">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pricing" });
  return { title: t("title") };
}

export default async function PricingPage({ params, searchParams }: PageProps<"/[locale]/pricing">) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const sp = await searchParams;
  const interval = sp.interval === "year" ? "year" : "month";
  const t = await getTranslations("pricing");
  const plans = await getPlans();
  const user = await getCurrentUser();
  const current = await getUserPlan(user?.id);
  const stripeReady = isStripeConfigured();

  return (
    <Container className="py-12">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">{t("lead")}</p>
      {sp.checkout === "success" ? <div className="mt-4"><Notice>{t("checkoutSuccess")}</Notice></div> : null}
      {sp.checkout === "cancelled" ? <div className="mt-4"><Notice tone="warn">{t("checkoutCancelled")}</Notice></div> : null}
      {!stripeReady ? <div className="mt-4"><Notice tone="warn">{t("notConfigured")}</Notice></div> : null}

      <div className="mt-6 inline-flex rounded-full border border-line p-0.5 text-sm">
        {(["month", "year"] as const).map((i) => (
          <Link key={i} href={{ pathname: "/pricing", query: { interval: i } }}
            className={`rounded-full px-4 py-1.5 ${interval === i ? "bg-emerald-800 text-ivory" : "text-ink-soft"}`}>
            {i === "month" ? t("monthly") : t("yearly")}
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-5 md:grid-cols-3">
        {plans.map((p) => {
          const price = interval === "month" ? p.priceMonthlyUsd : p.priceYearlyUsd;
          const e = p.entitlements;
          const features = [
            t("features.reader"),
            t("features.word"),
            e.rootOccurrences === null ? t("features.occurrencesAll") : t("features.occurrences", { n: formatNumber(locale, e.rootOccurrences) }),
            ...(e.relatedVerses ? [t("features.related")] : []),
            t("features.ai", { n: formatNumber(locale, e.aiMessagesPerDay) }),
            e.notesLimit === null ? t("features.notesUnlimited") : t("features.notes", { n: formatNumber(locale, e.notesLimit) }),
            ...(e.tafsirLibrary ? [t("features.tafsir")] : []),
            ...(e.thinkerComparison ? [t("features.thinkers")] : []),
            ...(e.conceptMaps ? [t("features.maps")] : []),
            ...(e.pdfReports ? [t("features.pdf")] : []),
          ];
          const isCurrent = current.id === p.id && (p.id !== "explorer" || Boolean(user));
          return (
            <Card key={p.id} data-plan={p.id} className={p.id === "researcher" ? "ring-2 ring-gold-soft" : ""}>
              <h2 className="font-display text-2xl text-emerald-900">{p.name[locale]}</h2>
              <p className="mt-3 text-3xl font-semibold text-ink">
                {price === 0 ? t("free") : formatMoney(locale, price)}
                {price > 0 ? <span className="text-base font-normal text-ink-soft">{interval === "month" ? t("perMonth") : t("perYear")}</span> : null}
              </p>
              <ul className="mt-5 space-y-2 text-sm">
                {features.map((f) => (
                  <li key={f} className="flex gap-2"><span className="text-gold">✓</span><span>{f}</span></li>
                ))}
              </ul>
              <div className="mt-6">
                {isCurrent ? (
                  <p className="rounded-full bg-emerald-50 py-2 text-center text-sm text-emerald-800">{t("current")}</p>
                ) : p.id === "explorer" ? null : !user ? (
                  <Link href="/auth/login" className={`${buttonGhostClass} w-full`}>{t("signInToSubscribe")}</Link>
                ) : stripeReady ? (
                  <SubscribeButton plan={p.id} interval={interval} />
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>
    </Container>
  );
}
