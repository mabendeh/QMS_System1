import { afterEach, describe, expect, it, vi } from "vitest";
import { getTafsir } from "@/lib/tafsir/fetch";
import { TAFSIR_RELEASE, TAFSIRS, getTafsirSource } from "@/lib/tafsir/sources";

afterEach(() => vi.unstubAllGlobals());

describe("tafsir sources", () => {
  it("lists only classical works, each with a unique id and slug, pinned to one release", () => {
    expect(new Set(TAFSIRS.map((t) => t.id)).size).toBe(TAFSIRS.length);
    expect(new Set(TAFSIRS.map((t) => t.slug)).size).toBe(TAFSIRS.length);
    for (const t of TAFSIRS) expect(t.died.ah).toBeLessThan(1000);
    expect(TAFSIR_RELEASE).toMatch(/^v\d+\.\d+\.\d+$/);
  });

  it("returns the verse's own text, verbatim apart from markup", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify({ text: "<b>قوله</b> تعالى ﴿قَدْ أَفْلَحَ﴾", surah: 91, ayah: 9 }), { status: 200 }) as Response & { url: string });
    vi.stubGlobal("fetch", fetchMock);
    const r = await getTafsir(getTafsirSource("tabari")!, 91, 9);
    expect(r.text).toBe("قوله تعالى ﴿قَدْ أَفْلَحَ﴾");
    expect(r.filedUnder).toBeNull();
    expect(String(fetchMock.mock.calls[0][0])).toContain(`/${TAFSIR_RELEASE}/tafsir/ar-tafsir-al-tabari/91/9.json`);
  });

  it("finds a group comment filed under an earlier verse, and says so", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).endsWith("/91/7.json") ? new Response(JSON.stringify({ text: "تفسير الآيات 7-10" })) : new Response("404: Not Found", { status: 404 }))));
    const r = await getTafsir(getTafsirSource("ibn-kathir")!, 91, 9);
    expect(r.text).toBe("تفسير الآيات 7-10");
    expect(r.filedUnder).toBe(7);
  });

  it("returns no text rather than failing when the source is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    const r = await getTafsir(getTafsirSource("jalalayn")!, 1, 1);
    expect(r.text).toBeNull();
  });
});
