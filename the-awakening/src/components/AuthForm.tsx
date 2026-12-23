"use client";
import { useState } from "react";
import { useGame } from "@/game/context";
import { browserDb } from "@/lib/remote";

export type Mode = "in" | "up" | "reset" | "new";
export function AuthForm({ mode, linkFailed }: { mode: Mode; linkFailed: boolean }) {
  const { t, ui, live, locale, platform } = useGame();
  const a = ui.auth;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const [error, setError] = useState(linkFailed ? t(a.linkFailed) : "");
  if (!live.accounts) return <div className="page auth"><h1>{t(a.in)}</h1><p className="lead">{t(a.off)}</p></div>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    if ((mode === "up" || mode === "new") && password.length < 8) return setError(t(a.weak));
    setBusy(true);
    const { auth } = browserDb();
    const back = (next: string) => `${location.origin}/api/auth/callback?next=${encodeURIComponent(next)}`;
    // A full load, so the server renders the page again as this person.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    const go = () => location.assign(`/${locale}/journal`);
    try {
      if (mode === "in") {
        const r = await auth.signInWithPassword({ email, password });
        if (r.error) setError(t(r.error.status === 400 ? a.bad : a.failed));
        else go();
      } else if (mode === "up") {
        const r = await auth.signUp({ email, password, options: { emailRedirectTo: back(`/${locale}/journal`) } });
        if (r.error) setError(t(a.failed));
        else if (r.data.session) go();
        else setInfo(t(a.checkEmail));
      } else if (mode === "reset") {
        await auth.resetPasswordForEmail(email, { redirectTo: back(`/${locale}/auth?mode=new`) });
        setInfo(t(a.sent)); // The same answer whether or not the address is known.
      } else {
        const r = await auth.updateUser({ password });
        if (r.error) setError(t(a.failed));
        else go();
      }
    } catch {
      setError(t(a.failed));
    } finally {
      setBusy(false);
    }
  }
  const { Link } = platform;
  return (
    <div className="page auth">
      <h1>{t({ in: a.in, up: a.up, reset: a.reset, new: a.newPass }[mode])}</h1>
      <p className="soft">{t(a.why)}</p>
      <form onSubmit={submit}>
        {mode !== "new" ? <label>{t(a.email)}<input id="email" type="email" required dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label> : null}
        {mode !== "reset" ? <label>{t(a.password)}<input id="password" type="password" required dir="ltr" autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />{mode !== "in" ? t(a.passwordHint) : null}</label> : null}
        {error ? <p role="alert" className="err">{error}</p> : null}
        {info ? <p role="status">{info}</p> : null}
        <button className="btn main" disabled={busy}>{t({ in: a.in, up: a.up, reset: a.send, new: a.save }[mode])}</button>
      </form>
      <div className="row">
        {mode === "in" ? <><Link href="/auth?mode=up">{t(a.toUp)}</Link><Link href="/auth?mode=reset">{t(a.forgot)}</Link></> : <Link href="/auth">{t(a.toIn)}</Link>}
      </div>
    </div>
  );
}
