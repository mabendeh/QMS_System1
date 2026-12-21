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

  const links = [
    { href: "/study", label: t("nav.study") },
    { href: "/quran", label: t("nav.quran") },
    { href: "/analysis", label: t("nav.analysis") },
    { href: "/promises", label: t("nav.promises") },
    { href: "/topics", label: t("nav.topics") },
    { href: "/secrets", label: t("nav.secrets") },
    { href: "/compare", label: t("nav.compare") },
    { href: "/library", label: t("nav.library") },
    { href: "/particles", label: t("nav.particles") },
    { href: "/patterns", label: t("nav.patterns") },
    { href: "/search", label: t("nav.search") },
    { href: "/learn", label: t("nav.learn") },
    { href: "/assistant", label: t("nav.assistant") },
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
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-full px-3 py-1.5 text-sm text-ink-soft transition hover:bg-emerald-50 hover:text-emerald-900"
            >
              {l.label}
            </Link>
          ))}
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
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="whitespace-nowrap rounded-full px-3 py-1 text-sm text-ink-soft hover:bg-emerald-50">
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
