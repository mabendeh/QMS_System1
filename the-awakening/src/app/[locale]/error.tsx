"use client";
import { useGame } from "@/game/context";
import { Button } from "@/game/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t, ui } = useGame();
  return <div className="page"><h1>{t(ui.crashed)}</h1><div className="row"><Button onClick={reset}>{t(ui.retry)}</Button></div></div>;
}
