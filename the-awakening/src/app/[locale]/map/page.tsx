import type { Metadata } from "next";
import { ui } from "@/content/ui";
import { MapPage } from "@/game/pages";
import type { Locale } from "@/lib/l10n";

export async function generateMetadata({ params }: PageProps<"/[locale]/map">): Promise<Metadata> {
  return { title: ui.nav.map[(await params).locale as Locale] };
}
export default function Page() {
  return <MapPage />;
}
