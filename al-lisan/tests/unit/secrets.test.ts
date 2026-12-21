import { describe, expect, it } from "vitest";
import { checkAllClaims, CLAIMS, getBaseRate, getInitials, getUnique, letterCounts } from "@/lib/quran/secrets";
import { getVerses } from "@/lib/quran/data";

describe("Quran secrets lab", () => {
  it("counts each claim under every rule, from the corpus", async () => {
    const r = Object.fromEntries((await checkAllClaims()).map((x) => [x.claim.id, x]));
    // «يوم»: no rule reaches 365.
    expect(r.yawm.terms[0].counts).toEqual({ bare: 435, singular: 445, lemma: 475, root: 475 });
    expect(r.yawm.verdict).toBe("none");
    // «شهر»: 12 in the singular.
    expect(r.shahr.consistent).toContain("singular");
    // Angels and devils: 88 each when every form of the word is counted.
    expect(r["malaika-shayatin"].consistent).toEqual(["lemma"]);
    // This world / the Hereafter: 115 each.
    expect(r["dunya-akhira"].verdict).toBe("consistent");
    // Life / death: 76 and 50 as words; no shared rule gives 145.
    expect(r["hayat-mawt"].terms.map((t) => t.counts.lemma)).toEqual([76, 50]);
    expect(r["hayat-mawt"].verdict).toBe("none");
  });

  it("only calls a claim consistent when one rule fits every word", async () => {
    for (const r of await checkAllClaims()) {
      for (const m of r.consistent) for (const t of r.terms) expect(t.counts[m]).toBe(r.claim.number);
      if (r.verdict === "mixed") expect(r.consistent).toEqual([]);
    }
  });

  it("reports how often equal counts happen anyway", async () => {
    const b = await getBaseRate(CLAIMS.map((c) => c.number));
    expect(b.lemmas).toBeGreaterThan(500);
    expect(b.equalPairs).toBeGreaterThan(1000);
    expect(b.atNumber[365]).toBe(0);
  });

  it("finds roots that occur once, each really in its verse", async () => {
    const u = await getUnique();
    expect(u.roots.length).toBeGreaterThan(300);
    for (const r of u.roots.slice(0, 25)) {
      const [s, a] = r.key.split(":").map(Number);
      expect((await getVerses(s))[a - 1].words.some((w) => w.root === r.root)).toBe(true);
    }
  });

  it("finds the 29 surahs that open with disjointed letters", async () => {
    const i = await getInitials();
    expect(i.surahs).toBe(29);
    const qaf = i.cases.find((c) => c.surah === 50)!;
    expect(qaf.letter).toBe("ق");
    expect(qaf.ratio).toBeGreaterThan(1);
  });

  it("counts letters by the stated rule", () => {
    const c = letterCounts("ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ ة ى أ");
    expect(c.get("ا")).toBe(3);
    expect(c.get("ة")).toBe(1);
    expect(c.get("ى")).toBe(1);
    expect(c.get("ه")).toBe(1);
  });
});
