import { Link } from "@/i18n/navigation";
import type { Facts } from "@/lib/analysis/report";
import { verseHref } from "@/lib/format";

/**
 * Concept map for thematic tartil: the range in the centre, its rarer roots around it, and
 * the tartil verses that share each root on the outer ring. Edges are shared roots only:
 * the map shows where wording connects, not what the connection means.
 */
export function ConceptMap({ facts, label, highlighted }: { facts: Facts; label: string; highlighted: Set<string> }) {
  const used = new Map<string, Facts["crossRefs"]>();
  for (const c of facts.crossRefs.slice(0, 14)) {
    const r = c.sharedRoots.find((x) => used.has(x)) ?? c.sharedRoots[0];
    used.set(r, [...(used.get(r) ?? []), c]);
  }
  const roots = [...used.keys()].slice(0, 7);
  if (!roots.length) return null;
  const C = 260;
  const polar = (radius: number, angle: number) => [C + radius * Math.cos(angle), C + radius * Math.sin(angle)] as const;
  const step = (2 * Math.PI) / roots.length;
  const verses = roots.flatMap((r, i) => {
    const list = used.get(r)!;
    const span = Math.min(step * 0.8, 0.32 * list.length);
    return list.map((c, j) => ({ c, root: r, angle: -Math.PI / 2 + i * step - span / 2 + (list.length === 1 ? span / 2 : (span * j) / (list.length - 1)) }));
  });

  return (
    <figure className="mx-auto max-w-xl" data-testid="concept-map">
      <svg viewBox="0 0 520 520" className="h-auto w-full" role="img" aria-label={label}>
        {roots.map((r, i) => {
          const [x, y] = polar(115, -Math.PI / 2 + i * step);
          return <line key={`c-${r}`} x1={C} y1={C} x2={x} y2={y} className="stroke-emerald-800/40" strokeWidth={1.5} />;
        })}
        {verses.map(({ c, root, angle }) => {
          const i = roots.indexOf(root);
          const [x1, y1] = polar(115, -Math.PI / 2 + i * step);
          const [x2, y2] = polar(215, angle);
          return <line key={`e-${c.key}`} x1={x1} y1={y1} x2={x2} y2={y2} className={highlighted.has(c.key) ? "stroke-gold-soft" : "stroke-line"} strokeWidth={highlighted.has(c.key) ? 2.5 : 1} />;
        })}
        <circle cx={C} cy={C} r={42} className="fill-emerald-900" />
        <text x={C} y={C + 5} textAnchor="middle" className="fill-ivory text-[15px]" direction="ltr">{label}</text>
        {roots.map((r, i) => {
          const [x, y] = polar(115, -Math.PI / 2 + i * step);
          return (
            <g key={`r-${r}`}>
              <circle cx={x} cy={y} r={27} className="fill-emerald-50 stroke-emerald-800/50" />
              <text x={x} y={y + 6} textAnchor="middle" className="fill-emerald-900 text-[17px]">{[...r].join(" ")}</text>
            </g>
          );
        })}
        {verses.map(({ c, angle }) => {
          const [x, y] = polar(215, angle);
          return (
            <Link key={`v-${c.key}`} href={verseHref(c.surah, c.ayah, c.positions[c.sharedRoots[0]])}>
              <circle cx={x} cy={y} r={22} className={highlighted.has(c.key) ? "fill-gold-50 stroke-gold-soft" : "fill-paper stroke-line"} strokeWidth={1.5} />
              <text x={x} y={y + 4} textAnchor="middle" className="fill-ink text-[11px]" direction="ltr">{c.key}</text>
            </Link>
          );
        })}
      </svg>
    </figure>
  );
}
