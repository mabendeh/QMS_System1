"use client";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";

/**
 * Switches between العربية and English on the same page, keeping the query string.
 * The choice persists via the NEXT_LOCALE cookie (all visitors) and, for signed-in
 * users, in their profile (POST /api/preferences) so it follows them across devices.
 */
export function LanguageSwitcher({ signedIn }: { signedIn: boolean }) {
  const locale = useLocale();
  const t = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const target = locale === "ar" ? "en" : "ar";

  function switchLocale() {
    const query = Object.fromEntries(new URLSearchParams(window.location.search).entries());
    if (signedIn) {
      void fetch("/api/preferences", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ locale: target }),
      }).catch(() => undefined);
    }
    startTransition(() => router.replace({ pathname, query }, { locale: target }));
  }

  return (
    <button
      type="button"
      onClick={switchLocale}
      disabled={pending}
      lang={target}
      aria-label={`${t("language")}: ${t("switchTo")}`}
      data-testid="language-switcher"
      className="rounded-full border border-gold/50 px-3 py-1 text-sm font-medium text-emerald-900 transition hover:bg-gold-50 disabled:opacity-60"
    >
      {t("switchTo")}
    </button>
  );
}
