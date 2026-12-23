import type { Metadata } from "next";
import { AuthForm, type Mode } from "@/components/AuthForm";
import { ui } from "@/content/ui";
import type { Locale } from "@/lib/l10n";

export async function generateMetadata({ params }: PageProps<"/[locale]/auth">): Promise<Metadata> {
  return { title: ui.auth.in[(await params).locale as Locale] };
}
export default async function Page({ searchParams }: PageProps<"/[locale]/auth">) {
  const { mode, error } = await searchParams;
  const m = (["in", "up", "reset", "new"] as const).find((x) => x === mode) ?? "in";
  return <AuthForm key={m} mode={m satisfies Mode} linkFailed={error === "link"} />;
}
