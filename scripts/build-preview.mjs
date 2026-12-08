// Builds dist/openly-preview.html: one self-contained file (JS + CSS inlined).
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

mkdirSync("dist", { recursive: true });
execFileSync("npx", ["tailwindcss", "-i", "src/app/globals.css", "-o", "dist/app.css", "--minify"], { stdio: "inherit" });
await build({
  entryPoints: ["preview/entry.tsx"],
  bundle: true,
  minify: true,
  format: "iife",
  outfile: "dist/app.js",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  alias: { "@": "./src" },
  target: "es2020",
});
const css = readFileSync("dist/app.css", "utf8");
const js = readFileSync("dist/app.js", "utf8").replace(/<\/script/gi, "<\\/script");
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>openly · Think in public.</title>
<meta name="claude:search" content="An interactive prototype of Openly, a social notebook that looks like Apple Notes. Three columns: folders, a notes list and a rich text editor. Write notes, make folders public or private, visit other people's notebooks, follow people, folders and single notes, and browse a Following list and Explore page. Sample people and sign-in are mock.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>`;
writeFileSync("dist/openly-preview.html", html);
console.log("dist/openly-preview.html", (html.length / 1024).toFixed(0) + " KB");
