import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, IBM_Plex_Sans_Arabic, Markazi_Text, Newsreader } from "next/font/google";
import { notFound } from "next/navigation";
import { GameRoot } from "@/components/GameRoot";
import { ui } from "@/content/ui";
import { dirOf, isLocale } from "@/lib/l10n";
import { getLive } from "@/lib/live-data";
import "@/game/awakening.css";

const display = Newsreader({ subsets: ["latin"], variable: "--f-display", style: ["normal", "italic"], display: "swap" });
const body = Hanken_Grotesk({ subsets: ["latin"], variable: "--f-body", display: "swap" });
const displayAr = Markazi_Text({ subsets: ["arabic"], variable: "--f-display-ar", display: "swap" });
const bodyAr = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500"], variable: "--f-body-ar", display: "swap" });

export const viewport: Viewport = { themeColor: "#0b1418" };
export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    title: { default: ui.name[locale], template: `%s · ${ui.name[locale]}` },
    description: ui.tagline[locale],
    alternates: { languages: { ar: "/ar", en: "/en" } },
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} dir={dirOf(locale)} className={[display, body, displayAr, bodyAr].map((f) => f.variable).join(" ")}>
      <body><GameRoot locale={locale} data={await getLive()}>{children}</GameRoot></body>
    </html>
  );
}
