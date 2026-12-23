import type { Metadata } from "next";
import { ui } from "@/content/ui";
import { JournalPage } from "@/game/pages";
import type { Locale } from "@/lib/l10n";

export async function generateMetadata({ params }: PageProps<"/[locale]/journal">): Promise<Metadata> {
  return { title: ui.journal.title[(await params).locale as Locale] };
}
export default function Page() {
  return <JournalPage />;
}
