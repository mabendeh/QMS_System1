import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { world1 } from "@/content/world1";
import { canEnter } from "@/engine/access";
import { mergeWorlds } from "@/game/live";
import { World1 } from "@/game/World1";
import type { Locale } from "@/lib/l10n";
import { getLive } from "@/lib/live-data";

export async function generateMetadata({ params }: PageProps<"/[locale]/world/[n]">): Promise<Metadata> {
  const { locale, n } = await params;
  return n === "1" ? { title: world1.title[locale as Locale] } : {};
}
export default async function Page({ params }: PageProps<"/[locale]/world/[n]">) {
  const { locale, n } = await params;
  const live = await getLive();
  const world = mergeWorlds(live.worlds).find((w) => String(w.n) === n);
  if (!world) notFound();
  // Decided here, on the server. A sealed world leads back to the map, which says why.
  if (canEnter(world, live.memberships) !== "yes" || world.n !== 1) redirect(`/${locale}/map`);
  return <World1 />;
}
