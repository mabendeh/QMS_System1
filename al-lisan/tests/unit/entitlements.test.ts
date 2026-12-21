import { describe, expect, it } from "vitest";
import { effectivePlanId, GRACE_PERIOD_DAYS } from "@/lib/billing/entitlements";

const now = new Date("2026-06-15T00:00:00Z");
const day = 864e5;
const sub = (status: string, endOffsetDays: number | null) => ({
  id: "sub_1",
  user_id: "u",
  plan_id: "scholar" as const,
  status,
  billing_interval: "month" as const,
  cancel_at_period_end: false,
  current_period_end: endOffsetDays === null ? null : new Date(now.getTime() + endOffsetDays * day).toISOString(),
});

describe("effectivePlanId (server-side entitlement)", () => {
  it("no subscription -> free Explorer", () => expect(effectivePlanId(null, now)).toBe("explorer"));
  it("active and trialing grant the plan", () => {
    expect(effectivePlanId(sub("active", 10), now)).toBe("scholar");
    expect(effectivePlanId(sub("trialing", 10), now)).toBe("scholar");
  });
  it("past_due keeps access only within the grace period", () => {
    expect(effectivePlanId(sub("past_due", -(GRACE_PERIOD_DAYS - 1)), now)).toBe("scholar");
    expect(effectivePlanId(sub("past_due", -(GRACE_PERIOD_DAYS + 1)), now)).toBe("explorer");
    expect(effectivePlanId(sub("past_due", null), now)).toBe("explorer");
  });
  it("canceled keeps access until the paid period ends", () => {
    expect(effectivePlanId(sub("canceled", 3), now)).toBe("scholar");
    expect(effectivePlanId(sub("canceled", -1), now)).toBe("explorer");
  });
  it("incomplete / unpaid never grant access", () => {
    expect(effectivePlanId(sub("incomplete", 10), now)).toBe("explorer");
    expect(effectivePlanId(sub("unpaid", 10), now)).toBe("explorer");
  });
});
