import { getTranslations, setRequestLocale } from "next-intl/server";
import { Chat } from "@/components/assistant/Chat";
import { Container } from "@/components/ui";
import { isAIConfigured } from "@/lib/ai";
import { getVerse } from "@/lib/quran/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[locale]/assistant">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "assistant" });
  return { title: t("title") };
}

export default async function AssistantPage({ params, searchParams }: PageProps<"/[locale]/assistant">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("assistant");
  const sp = await searchParams;
  const key = typeof sp.verse === "string" && /^\d{1,3}:\d{1,3}$/.test(sp.verse) ? sp.verse : null;
  const verse = key ? await getVerse(...(key.split(":").map(Number) as [number, number])) : undefined;
  const user = await getCurrentUser();
  const signedInRequired =
    !user && (isSupabaseConfigured() || process.env.AI_ALLOW_ANONYMOUS !== "true");

  return (
    <Container className="max-w-3xl py-10">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="text-sm text-gold">{t("subtitle")}</p>
      <p className="mt-3 text-ink-soft">{t("lead")}</p>
      <div className="mt-8">
        <Chat
          verseKey={verse ? verse.key : null}
          verseText={verse?.text ?? null}
          configured={isAIConfigured()}
          signedInRequired={signedInRequired}
        />
      </div>
    </Container>
  );
}
