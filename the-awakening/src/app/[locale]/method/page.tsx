import type { Metadata } from "next";
import { ui } from "@/content/ui";
import { MethodPage } from "@/game/pages";
import type { Locale } from "@/lib/l10n";

export async function generateMetadata({ params }: PageProps<"/[locale]/method">): Promise<Metadata> {
  return { title: ui.method.title[(await params).locale as Locale] };
}
export default function Page() {
  return <MethodPage />;
}
