import { describe, expect, it } from "vitest";
import { retrieve, verifyCitations } from "@/lib/ai/retrieval";

describe("RAG citations", () => {
  const docs = [
    { id: "verse:96:1", sourceId: "qac-morphology-0.4", title: "", content: "" },
    { id: "root:قرأ", sourceId: "qac-morphology-0.4", title: "", content: "" },
  ];
  it("marks citations to retrieved documents as verified and others as not", () => {
    const out = verifyCitations("The root is ق ر أ [[root:قرأ]] in [[verse:96:1]], see [[made-up:1]] and [[root:قرأ]].", docs);
    expect(out).toEqual([
      { id: "root:قرأ", verified: true, sourceId: "qac-morphology-0.4" },
      { id: "verse:96:1", verified: true, sourceId: "qac-morphology-0.4" },
      { id: "made-up:1", verified: false, sourceId: null },
    ]);
  });
  it("retrieves the verse, its morphology and curated analysis for 96:1", async () => {
    const r = await retrieve({ question: "ما جذر اقرأ؟", verseKey: "96:1" });
    const ids = r.map((d: { id: string }) => d.id);
    expect(ids).toContain("verse:96:1");
    expect(ids.some((id: string) => id.startsWith("morph:96:1"))).toBe(true);
    expect(ids).toContain("root:قرأ");
    expect(ids.some((id: string) => id.startsWith("curated:96:1"))).toBe(true);
  });
});
