/**
 * Plan definitions. The `plans` table in the database is authoritative and editable from
 * the admin dashboard; these defaults are used only to seed it and as a fallback when the
 * database is not configured (local development). Prices are suggestions, not hard-coded
 * business rules: checkout always uses the Stripe Price IDs stored on the plan.
 */
export type PlanId = "explorer" | "researcher" | "scholar";

export type Entitlements = {
  /** Max Quranic occurrences listed per root (null = unlimited). */
  rootOccurrences: number | null;
  relatedVerses: boolean;
  passageContext: boolean;
  tafsirLibrary: boolean;
  thinkerComparison: boolean;
  conceptMaps: boolean;
  pdfReports: boolean;
  aiMessagesPerDay: number;
  notesLimit: number | null;
};

export type Plan = {
  id: PlanId;
  name: { ar: string; en: string };
  priceMonthlyUsd: number;
  priceYearlyUsd: number;
  stripePriceMonthly?: string | null;
  stripePriceYearly?: string | null;
  entitlements: Entitlements;
};

export const DEFAULT_PLANS: Plan[] = [
  {
    id: "explorer",
    name: { ar: "المستكشف", en: "Explorer" },
    priceMonthlyUsd: 0,
    priceYearlyUsd: 0,
    entitlements: {
      rootOccurrences: 10,
      relatedVerses: false,
      passageContext: true,
      tafsirLibrary: false,
      thinkerComparison: false,
      conceptMaps: false,
      pdfReports: false,
      aiMessagesPerDay: 5,
      notesLimit: 25,
    },
  },
  {
    id: "researcher",
    name: { ar: "الباحث", en: "Researcher" },
    priceMonthlyUsd: 9.99,
    priceYearlyUsd: 89,
    stripePriceMonthly: process.env.STRIPE_PRICE_RESEARCHER_MONTHLY ?? null,
    stripePriceYearly: process.env.STRIPE_PRICE_RESEARCHER_YEARLY ?? null,
    entitlements: {
      rootOccurrences: null,
      relatedVerses: true,
      passageContext: true,
      tafsirLibrary: true,
      thinkerComparison: true,
      conceptMaps: true,
      pdfReports: false,
      aiMessagesPerDay: 50,
      notesLimit: 1000,
    },
  },
  {
    id: "scholar",
    name: { ar: "العالِم", en: "Scholar" },
    priceMonthlyUsd: 19.99,
    priceYearlyUsd: 179,
    stripePriceMonthly: process.env.STRIPE_PRICE_SCHOLAR_MONTHLY ?? null,
    stripePriceYearly: process.env.STRIPE_PRICE_SCHOLAR_YEARLY ?? null,
    entitlements: {
      rootOccurrences: null,
      relatedVerses: true,
      passageContext: true,
      tafsirLibrary: true,
      thinkerComparison: true,
      conceptMaps: true,
      pdfReports: true,
      aiMessagesPerDay: 200,
      notesLimit: null,
    },
  },
];

export const FREE_PLAN = DEFAULT_PLANS[0];
