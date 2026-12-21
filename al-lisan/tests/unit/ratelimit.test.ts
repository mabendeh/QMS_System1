import { describe, expect, it } from "vitest";
import { rateLimit } from "@/lib/ratelimit";

describe("rateLimit", () => {
  it("allows `limit` requests per window, then blocks until reset", () => {
    const key = `t-${Math.random()}`;
    const t0 = 1_000_000;
    expect(rateLimit(key, 2, 1000, t0).ok).toBe(true);
    expect(rateLimit(key, 2, 1000, t0 + 1).ok).toBe(true);
    expect(rateLimit(key, 2, 1000, t0 + 2).ok).toBe(false);
    expect(rateLimit(key, 2, 1000, t0 + 1000).ok).toBe(true);
  });
});
