/** Builds dist-preview/index.html: the whole of World 1 in one file that needs no server. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const { outputFiles } = await build({
  entryPoints: ["preview/main.tsx"], bundle: true, write: false, minify: true, format: "iife", target: "es2022",
  jsx: "automatic", alias: { "@": "./src" }, define: { "process.env.NODE_ENV": '"production"' }, legalComments: "none",
});
const js = outputFiles[0].text.replaceAll("</script", "<\\/script");
const css = readFileSync("src/game/awakening.css", "utf8");
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>The Awakening</title>
<meta name="claude:search" content="A playable 3D game in English and Arabic about habit, choice and inherited belief. The player walks a sleeping city, takes part in short psychology demonstrations, reads the evidence and its limits, and keeps a private journal. Night-blue city that turns to dawn. Also: World 1, The Sleeping Human, interactive documentary.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b1418">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500&family=IBM+Plex+Sans+Arabic:wght@400;500&family=Markazi+Text:wght@400;500&family=Newsreader:ital,opsz,wght@0,6..72,300;0,6..72,400;1,6..72,400&display=swap">
<style>${css}</style>
</head>
<body><div id="root"></div><script>${js}</script></body>
</html>`;
mkdirSync("dist-preview", { recursive: true });
writeFileSync("dist-preview/index.html", html);
console.log(`dist-preview/index.html ${(html.length / 1024).toFixed(0)} KB`);
