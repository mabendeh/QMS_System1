"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import { GameProvider, type Platform } from "@/game/context";
import type { LiveData } from "@/game/live";
import { Shell } from "@/game/pages";
import type { Locale } from "@/lib/l10n";
import { remote } from "@/lib/remote";

/** Connects the platform-independent game to Next.js routing and to Supabase. */
export function GameRoot({ locale, data, children }: { locale: Locale; data: LiveData; children: ReactNode }) {
  const pathname = usePathname();
  const path = pathname.replace(/^\/(ar|en)/, "") || "/";
  const platform = useMemo<Platform>(() => ({
    path,
    localeHref: (l) => `/${l}${path === "/" ? "" : path}`,
    Link: ({ href, children: c, ...rest }) => <Link href={`/${locale}${href === "/" ? "" : href}`} {...rest}>{c}</Link>,
  }), [locale, path]);
  return <GameProvider locale={locale} data={data} platform={platform} remote={data.accounts ? remote : null}><Shell>{children}</Shell></GameProvider>;
}
