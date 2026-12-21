import { describe, expect, it } from "vitest";
import { extractMaqsad } from "@/lib/tafsir/maqsad";

describe("al-Biqa'i's aim of a surah", () => {
  it("extracts the «مقصودها» passage verbatim, without page markers", () => {
    const t = "(p-٦٩)سُورَةُ الشَّمْسِ مَقْصُودُها\n\nإثْباتُ تَصَرُّفِهِ سُبْحانَهُ وتَعالى في النُّفُوسِ الَّتِي هي سَرْجُ الأبْدانِ\n\nتَصَرُّفُهُ سُبْحانَهُ في الشَّمْسِ";
    expect(extractMaqsad(t)).toBe("مَقْصُودُها إثْباتُ تَصَرُّفِهِ سُبْحانَهُ وتَعالى في النُّفُوسِ الَّتِي هي سَرْجُ الأبْدانِ");
  });
  it("keeps a paragraph that starts with the word, and returns null when there is none", () => {
    const t = "[سُورَةُ الكَهْفِ]\n\nمَقْصُودُها وصْفُ الكِتابِ بِأنَّهُ قَيِّمٌ، لِكَوْنِهِ زاجِرًا عَنِ الشَّرِيكِ (p-٢)وكانَ أمْرُهم\n\nبِسْمِ اللَّهِ";
    expect(extractMaqsad(t)).toBe("مَقْصُودُها وصْفُ الكِتابِ بِأنَّهُ قَيِّمٌ، لِكَوْنِهِ زاجِرًا عَنِ الشَّرِيكِ وكانَ أمْرُهم");
    expect(extractMaqsad("لا شيء هنا")).toBeNull();
  });
});

describe("aim stated in a sentence", () => {
  it("takes the sentence that names the aim when there is no «مقصودها» heading", () => {
    const t = "وغير ذلك. ومدار ذلك كله مراقبة العباد لربهم، لإفراده بالعبادة، فهو مقصود الفاتحة بالذات وغيره وسائل إليه، فإنه لا بد";
    expect(extractMaqsad(t)).toBe("ومدار ذلك كله مراقبة العباد لربهم، لإفراده بالعبادة، فهو مقصود الفاتحة بالذات وغيره وسائل إليه");
  });
});
