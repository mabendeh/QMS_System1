import { describe, expect, it } from "vitest";
import { checkRoute } from "@/lib/routes";

const data = { verseCounts: [7, 286], roots: new Set(["قرأ", "رحم"]), particles: new Set(["P|ب", "INL|الٓمٓ"]), patterns: new Set(["refrain|55-13", "phrase|من-دون-الله", "pair|شمس-قمر"]) };
const c = (p: string) => checkRoute(p.split("/").filter(Boolean), data);

describe("checkRoute (proxy 404s)", () => {
  it("accepts real pages", () => {
    for (const p of ["", "quran", "quran/1", "quran/1/7", "quran/2/286", "root/قرأ", "search", "sources", "pricing", "assistant", "auth/login", "auth/update-password", "learn", "particles", "particles/P/ب", "particles/INL/الٓمٓ", "patterns", "patterns/refrain/55-13", "patterns/phrase/من-دون-الله", "patterns/pair/شمس-قمر", "atlas", "atlas/human", "atlas/human/nafs", "atlas/stories/joseph"])
      expect(c(p), p).toBe("ok");
  });
  it("rejects unknown surahs, verses, roots and paths", () => {
    for (const p of ["nope", "quran/3", "quran/0", "quran/01", "quran/1/8", "quran/1/x", "quran/1/1/1", "root/xyz", "root", "auth", "auth/bogus", "search/x", "particles/P", "particles/P/x", "particles/NEG/ب", "particles/P/ب/1", "patterns/refrain", "patterns/refrain/1-1", "patterns/pair/قمر-شمس", "patterns/bogus/55-13", "atlas/bogus", "atlas/human/bogus", "atlas/human/nafs/1", "atlas/stories/nafs"])
      expect(c(p), p).toBe("not-found");
  });
  it("marks account pages as protected", () => {
    expect(c("dashboard")).toBe("protected");
    expect(c("admin")).toBe("protected");
  });
});
