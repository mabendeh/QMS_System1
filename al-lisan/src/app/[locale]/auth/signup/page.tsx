import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthForm } from "@/components/auth/AuthForm";
import { Container, Notice } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default async function Page({ params }: PageProps<"/[locale]/auth/signup">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("common");
  return (
    <Container className="pb-16">
      {isSupabaseConfigured() ? (
        <AuthForm mode="signup" />
      ) : (
        <div className="mx-auto mt-12 max-w-md">
          <Notice tone="warn">{t("notConfigured", { what: "Supabase (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY)" })}</Notice>
        </div>
      )}
    </Container>
  );
}
