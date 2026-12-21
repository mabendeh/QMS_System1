import { useTranslations } from "next-intl";
import { Container } from "@/components/ui";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations();
  return (
    <Container className="py-24 text-center">
      <h1 className="font-display text-3xl text-emerald-900">{t("errors.notFoundTitle")}</h1>
      <p className="mt-3 text-ink-soft">{t("errors.notFoundBody")}</p>
      <Link href="/" className="mt-6 inline-block text-emerald-700 underline underline-offset-4">
        {t("common.nav.home")}
      </Link>
    </Container>
  );
}
