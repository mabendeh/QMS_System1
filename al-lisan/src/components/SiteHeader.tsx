import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentUser, getSupabase } from "@/lib/supabase/server";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Container } from "./ui";

async function isAdmin(userId: string) {
  const supabase = await getSupabase();
  if (!supabase) return false;
  const { data } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle();
  return data?.role === "admin";
}

export async function SiteHeader() {
  const t = await getTranslations("common");
  const user = await getCurrentUser();
  const admin = user ? await isAdmin(user.id) : false;

  // The main journeys stay in view; the rest of the research tools sit under «More».
  const primary = [
    { href: "/study", label: t("nav.study") },
    { href: "/quran", label: t("nav.quran") },
    { href: "/atlas", label: t("nav.atlas") },
    { href: "/promises", label: t("nav.promises") },
    { href: "/concordance", label: t("nav.concordance") },
  ] as const;
  const more = [
    { href: "/topics", label: t("nav.topics") },
    { href: "/analysis", label: t("nav.analysis") },
    { href: "/compare", label: t("nav.compare") },
    { href: "/secrets", label: t("nav.secrets") },
    { href: "/library", label: t("nav.library") },
    { href: "/particles", label: t("nav.particles") },
    { href: "/patterns", label: t("nav.patterns") },
    { href: "/search", label: t("nav.search") },
    { href: "/learn", label: t("nav.learn") },
    { href: "/pricing", label: t("nav.pricing") },
    { href: "/sources", label: t("nav.sources") },
  ] as const;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ivory/90 backdrop-blur">
      <Container className="flex h-16 items-center gap-4">
        <Link href="/" className="flex items-center gap-2 text-emerald-900">
          <span aria-hidden className="grid size-9 place-items-center rounded-full bg-emerald-900 font-quran text-lg text-gold-soft">
            ل
          </span>
          <span className="font-display text-lg leading-none">{t("appName")}</span>
        </Link>
        <nav aria-label="main" className="ms-4 hidden items-center gap-1 lg:flex">
          {primary.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-sm text-ink-soft transition hover:bg-emerald-50 hover:text-emerald-900"
            >
              {l.label}
            </Link>
          ))}
          <details className="relative">
            <summary className="cursor-pointer list-none whitespace-nowrap rounded-full px-3 py-1.5 text-sm text-ink-soft hover:bg-emerald-50 hover:text-emerald-900">
              {t("nav.more")} ▾
            </summary>
            <div className="absolute end-0 z-40 mt-2 grid w-56 gap-0.5 rounded-2xl border border-line bg-paper p-2 shadow-lg">
              {more.map((l) => (
                <Link key={l.href} href={l.href} className="rounded-xl px-3 py-2 text-sm text-ink-soft hover:bg-emerald-50 hover:text-emerald-900">
                  {l.label}
                </Link>
              ))}
            </div>
          </details>
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <LanguageSwitcher signedIn={Boolean(user)} />
          {user ? (
            <>
              {admin ? (
                <Link href="/admin" className="hidden rounded-full px-3 py-1.5 text-sm text-ink-soft hover:bg-emerald-50 sm:inline">
                  {t("nav.admin")}
                </Link>
              ) : null}
              <Link href="/dashboard" className="rounded-full bg-emerald-800 px-4 py-1.5 text-sm text-ivory hover:bg-emerald-700">
                {t("nav.dashboard")}
              </Link>
            </>
          ) : (
            <Link href="/auth/login" className="rounded-full bg-emerald-800 px-4 py-1.5 text-sm text-ivory hover:bg-emerald-700">
              {t("nav.signIn")}
            </Link>
          )}
        </div>
      </Container>
      <nav aria-label="mobile" className="flex gap-1 overflow-x-auto border-t border-line px-4 py-2 lg:hidden">
        {[...primary, ...more].map((l) => (
          <Link key={l.href} href={l.href} className="whitespace-nowrap rounded-full px-3 py-1 text-sm text-ink-soft hover:bg-emerald-50">
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
