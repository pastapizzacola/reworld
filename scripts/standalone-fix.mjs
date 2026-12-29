// Single-chunk offline HTML packager for RE:WORLD v0.4.5-proto-fix
// Outputs separate fixed offline bundles inside _release/ while preserving original REWORLD-v0.4.5-proto.html untouched.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const distDir = resolve("dist");
const releaseDir = resolve("_release");
mkdirSync(releaseDir, { recursive: true });
const htmlPath = resolve(distDir, "index.html");
if (!existsSync(htmlPath)) {
  throw new Error("dist/index.html not found. Run build first.");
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

const payload = Buffer.from(licenseNote + out, "utf8");
const targets = [
  resolve(releaseDir, "REWORLD-v0.4.5-proto-fix.html"),
  resolve(releaseDir, "v045-fix.html"),
];
for (const fp of targets) {
  writeFileSync(fp, payload);
}
const digest = createHash("sha256").update(payload).digest("hex");
console.log(
  `Packaged _release/REWORLD-v0.4.5-proto-fix.html & _release/v045-fix.html (${Math.round(payload.length / 1024)} KB, sha256=${digest})`,
);
