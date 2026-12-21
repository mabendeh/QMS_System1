import { TYPE_COLOR, TYPE_LABEL, VERSE_TYPES, type VerseType } from "@/lib/quran/verse-type-meta";

/** A stacked bar of the kinds of discourse in a surah: one segment per kind, width = its share of verses. */
export function MixBar({ mix, locale, height = 8, legend = false }: { mix: Record<VerseType, number>; locale: "ar" | "en"; height?: number; legend?: boolean }) {
  const total = VERSE_TYPES.reduce((a, t) => a + mix[t], 0) || 1;
  const parts = VERSE_TYPES.filter((t) => mix[t] > 0);
  const pct = (n: number) => `${Math.round((n / total) * 100)}%`;
  return (
    <div>
      <div className="flex w-full overflow-hidden rounded-full bg-parchment" style={{ height }} role="img" aria-label={parts.map((t) => `${TYPE_LABEL[t][locale]} ${pct(mix[t])}`).join("، ")}>
        {parts.map((t) => <span key={t} style={{ width: pct(mix[t]), background: TYPE_COLOR[t] }} />)}
      </div>
      {legend ? (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-soft">
          {parts.map((t) => (
            <li key={t} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: TYPE_COLOR[t] }} />
              {TYPE_LABEL[t][locale]} <span className="tabular-nums">{pct(mix[t])}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
