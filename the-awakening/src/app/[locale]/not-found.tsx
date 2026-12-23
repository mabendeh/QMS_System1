"use client";
import { useGame } from "@/game/context";

export default function NotFound() {
  const { t, ui, platform } = useGame();
  return <div className="page"><h1>{t(ui.notFound)}</h1><div className="row">{platform.Link({ href: "/map", className: "btn main", children: t(ui.nav.map) })}</div></div>;
}
