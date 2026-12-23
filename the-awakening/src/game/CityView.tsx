"use client";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { City } from "./city";
import { useGame } from "./context";

/**
 * Hosts the 3D city. three.js is loaded only here, on demand. If WebGL is missing the page keeps a
 * painted skyline and every function of the game still works from ordinary buttons.
 * Children carrying data-anchor="<id>" are kept glued to that point in the city.
 */
export function CityView({ onReady, children, markers }: { onReady: (c: City) => void; children?: ReactNode; markers?: RefObject<HTMLDivElement | null> }) {
  const { t, ui, dawn, journey } = useGame();
  const canvas = useRef<HTMLCanvasElement>(null);
  const city = useRef<City | null>(null);
  const cb = useRef(onReady);
  const level = useRef(dawn);
  const [state, setState] = useState<"loading" | "on" | "flat">("loading");
  useEffect(() => {
    cb.current = onReady;
    level.current = dawn;
  });
  useEffect(() => {
    let gone = false;
    void import("./city").then(({ createCity }) => {
      if (gone || !canvas.current) return;
      try {
        const c = createCity(canvas.current, {
          reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
          onFrame: (project) => {
            const box = markers?.current;
            if (!box) return;
            for (const el of box.querySelectorAll<HTMLElement>("[data-anchor]")) {
              const p = project(el.dataset.anchor!);
              el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
              el.classList.toggle("away", !p.visible);
            }
          },
        });
        city.current = c;
        c.setDawn(level.current, true);
        cb.current(c);
        setState("on");
      } catch {
        setState("flat");
      }
    }, () => setState("flat"));
    return () => {
      gone = true;
      city.current?.dispose();
      city.current = null;
    };
  }, [markers]);
  useEffect(() => city.current?.setDawn(dawn), [dawn, state]);
  const a = journey.progress.arrival;
  useEffect(() => {
    if (a) city.current?.setChoices({ lantern: a.chosen[0], walk: a.chosen[1], weather: a.chosen[2] });
  }, [a, state]);
  return (
    <div className={`city ${state}`} style={{ "--dawn": dawn } as React.CSSProperties}>
      <canvas ref={canvas} aria-hidden="true" />
      {state === "loading" ? <p className="loading" role="status">{t(ui.loading)}</p> : null}
      {children}
    </div>
  );
}
