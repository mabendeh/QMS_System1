import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";

function keys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}
function leaves(obj: unknown, prefix = ""): [string, string][] {
  if (typeof obj === "string") return [[prefix, obj]];
  return Object.entries(obj as object).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
}
const placeholders = (s: string) =>
  [...s.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]).filter((p) => p !== "count" || true).sort();

describe("translations", () => {
  it("Arabic and English have exactly the same keys", () => {
    expect(keys(ar).sort()).toEqual(keys(en).sort());
  });

  it("no empty strings", () => {
    for (const [k, v] of [...leaves(ar), ...leaves(en)]) expect(v.trim(), k).not.toBe("");
  });

  it("placeholders match between languages", () => {
    const enMap = new Map(leaves(en));
    for (const [k, v] of leaves(ar)) {
      expect([...new Set(placeholders(v))], k).toEqual([...new Set(placeholders(enMap.get(k)!))]);
    }
  });
});
