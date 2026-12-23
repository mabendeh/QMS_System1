import type { Metadata } from "next";
import { ui } from "@/content/ui";
import { EvidencePage } from "@/game/pages";
import type { Locale } from "@/lib/l10n";

export async function generateMetadata({ params }: PageProps<"/[locale]/evidence">): Promise<Metadata> {
  return { title: ui.evidence.title[(await params).locale as Locale] };
}
export default function Page() {
  return <EvidencePage />;
}
