/** 114 cells, one per surah in mushaf order, shaded by count. Pure markup, no client code. */
export function SurahStrip({ counts, names, label }: { counts: number[]; names: string[]; label: (s: number, n: number) => string }) {
  const max = Math.max(1, ...counts);
  return (
    <div className="grid grid-cols-[repeat(19,minmax(0,1fr))] gap-[3px] sm:grid-cols-[repeat(38,minmax(0,1fr))]" role="img" aria-label={names.length ? label(0, counts.reduce((a, b) => a + b, 0)) : ""}>
      {counts.map((n, i) => (
        <span
          key={i}
          title={`${names[i]} — ${label(i + 1, n)}`}
          className="aspect-square rounded-[3px] ring-1 ring-line/60"
          style={{ background: n ? `rgba(6, 78, 59, ${0.15 + 0.85 * Math.sqrt(n / max)})` : "transparent" }}
        />
      ))}
    </div>
  );
}
