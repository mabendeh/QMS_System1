"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { buttonClass, inputClass } from "../ui";

type Mode = "login" | "signup" | "forgot" | "update-password";

export function AuthForm({ mode }: { mode: Mode }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const supabase = getBrowserSupabase();
    if (!supabase) return setError(t("errors.generic"));
    if ((mode === "signup" || mode === "update-password") && password.length < 8) return setError(t("errors.weakPassword"));
    setBusy(true);
    const callback = (next: string) => `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(next)}`;
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) return setError(t("errors.invalid"));
        router.replace("/dashboard");
        router.refresh();
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: name, locale }, emailRedirectTo: callback(`/${locale}/dashboard`) },
        });
        if (error) return setError(error.message.includes("Password") ? t("errors.weakPassword") : t("errors.generic"));
        if (data.session) {
          router.replace("/dashboard");
          router.refresh();
        } else setInfo(t("checkEmail"));
      } else if (mode === "forgot") {
        await supabase.auth.resetPasswordForEmail(email, { redirectTo: callback(`/${locale}/auth/update-password`) });
        setInfo(t("resetSent")); // same message whether or not the account exists
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) return setError(t("errors.generic"));
        setInfo(t("passwordUpdated"));
        router.replace("/dashboard");
      }
    } finally {
      setBusy(false);
    }
  }

  const title = { login: t("signInTitle"), signup: t("signUpTitle"), forgot: t("resetTitle"), "update-password": t("newPasswordTitle") }[mode];
  const submit = { login: t("submitSignIn"), signup: t("submitSignUp"), forgot: t("resetSubmit"), "update-password": t("newPasswordSubmit") }[mode];

  return (
    <form onSubmit={onSubmit} className="paper mx-auto mt-12 max-w-md space-y-4 p-6 sm:p-8" noValidate>
      <h1 className="font-display text-2xl text-emerald-950">{title}</h1>
      {mode === "signup" ? (
        <div>
          <label htmlFor="name" className="mb-1 block text-sm text-ink-soft">{t("displayName")}</label>
          <input id="name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
      ) : null}
      {mode !== "update-password" ? (
        <div>
          <label htmlFor="email" className="mb-1 block text-sm text-ink-soft">{t("email")}</label>
          <input id="email" type="email" dir="ltr" required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </div>
      ) : null}
      {mode !== "forgot" ? (
        <div>
          <label htmlFor="password" className="mb-1 block text-sm text-ink-soft">{t("password")}</label>
          <input id="password" type="password" dir="ltr" required minLength={mode === "login" ? undefined : 8} className={inputClass}
            value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        </div>
      ) : null}
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {info ? <p role="status" className="text-sm text-emerald-700">{info}</p> : null}
      <button type="submit" disabled={busy} className={`${buttonClass} w-full`}>{submit}</button>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        {mode === "login" ? (
          <>
            <Link href="/auth/forgot" className="text-emerald-700 underline underline-offset-4">{t("forgot")}</Link>
            <span>{t("noAccount")} <Link href="/auth/signup" className="text-emerald-700 underline underline-offset-4">{t("submitSignUp")}</Link></span>
          </>
        ) : mode === "signup" ? (
          <span>{t("haveAccount")} <Link href="/auth/login" className="text-emerald-700 underline underline-offset-4">{t("submitSignIn")}</Link></span>
        ) : null}
      </div>
    </form>
  );
}
