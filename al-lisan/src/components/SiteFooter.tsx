import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Container } from "./ui";

export function SiteFooter() {
  const t = useTranslations("common");
  return (
    <footer className="mt-20 border-t border-line bg-parchment/60">
      <Container className="flex flex-col gap-3 py-8 text-sm text-ink-soft sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl">{t("footer.integrity")}</p>
        <div className="flex items-center gap-4">
          {/* Required by the Tanzil terms of use: link so readers can track text updates. */}
          <a href="https://tanzil.net" rel="noopener" className="underline underline-offset-4 hover:text-emerald-800" dir="ltr">
            tanzil.net
          </a>
          <Link href="/sources" className="underline underline-offset-4 hover:text-emerald-800">
            {t("footer.sources")}
          </Link>
          <span>{t("footer.rights")}</span>
        </div>
      </Container>
    </footer>
  );
}
