"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { buttonClass, buttonGhostClass } from "../ui";

async function go(endpoint: string, body: unknown, setError: (e: string) => void) {
  const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.url) window.location.assign(data.url);
  else setError(data.error ?? "error");
}

export function SubscribeButton({ plan, interval }: { plan: "researcher" | "scholar"; interval: "month" | "year" }) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button type="button" className={`${buttonClass} w-full`} disabled={busy}
        onClick={async () => { setBusy(true); await go("/api/stripe/checkout", { plan, interval, locale }, setError); setBusy(false); }}>
        {t("subscribe")}
      </button>
      {error ? <p role="alert" className="mt-2 text-xs text-danger" dir="ltr">{error}</p> : null}
    </div>
  );
}

export function ManageBillingButton() {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button type="button" className={buttonGhostClass} onClick={() => go("/api/stripe/portal", { locale }, setError)}>
        {t("manageBilling")}
      </button>
      {error ? <p role="alert" className="mt-2 text-xs text-danger" dir="ltr">{error}</p> : null}
    </div>
  );
}
