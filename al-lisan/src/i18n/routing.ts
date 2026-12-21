import { defineRouting } from "next-intl/routing";

export const locales = ["ar", "en"] as const;
export type AppLocale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: "ar",
  localePrefix: "always",
  // The chosen language is remembered in the NEXT_LOCALE cookie; signed-in users
  // also have it stored in profiles.preferred_locale (see /api/preferences).
  localeCookie: { name: "NEXT_LOCALE", maxAge: 60 * 60 * 24 * 365 },
});

export const localeDirection = (locale: string): "rtl" | "ltr" =>
  locale === "ar" ? "rtl" : "ltr";
