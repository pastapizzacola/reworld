// Single-chunk offline HTML packager for RE:WORLD v0.2.0
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const distDir = resolve("dist");
const htmlPath = resolve(distDir, "index.html");
if (!existsSync(htmlPath)) {
  throw new Error("dist/index.html not found. Run npm run build first.");
}

const html = readFileSync(htmlPath, "utf8");
if (html.includes('rel="modulepreload"')) {
  throw new Error("Unexpected rel=modulepreload chunking in dist/index.html");
}

const scriptMatches = [...html.matchAll(/<script[^>]*src="([^"]+\.js)"[^>]*><\/script>/g)];
const cssMatches = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+\.css)"[^>]*>/g)];

if (scriptMatches.length !== 1 || cssMatches.length !== 1) {
  throw new Error(
    `Expected exactly 1 JS and 1 CSS asset, got ${scriptMatches.length} JS and ${cssMatches.length} CSS.`,
  );
}

const jsPath = resolve(distDir, scriptMatches[0][1].replace(/^\.\//, ""));
const cssPath = resolve(distDir, cssMatches[0][1].replace(/^\.\//, ""));
const jsCode = readFileSync(jsPath, "utf8");
const cssCode = readFileSync(cssPath, "utf8");

if (/<\/script/i.test(jsCode) || /<\/style/i.test(cssCode)) {
  throw new Error("Cannot safely inline bundle containing closing script/style tags.");
}

const licenseNote = existsSync("THREE-LICENSE.txt")
  ? `<!--\n${readFileSync("THREE-LICENSE.txt", "utf8").trim()}\n-->\n`
  : "";

const out = html
  .replace(cssMatches[0][0], () => `<style>${cssCode}</style>`)
  .replace(scriptMatches[0][0], () => `<script type="module">${jsCode}</script>`);

writeFileSync("REWORLD-v0.4.0.html", licenseNote + out, "utf8");
console.log(
  `Packaged REWORLD-v0.4.0.html (${Math.round((licenseNote.length + out.length) / 1024)} KB)`,
);
