// Verify v0.4.5-proto dist/ HTTP, _release/REWORLD-v0.4.5-proto.html HTTP, _release/v045.html SHA-256 identity,
// file:// execution, zero external requests, zero errors, and zero internal/spoiler data leaks.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launchBrowser } from "./browser.mjs";

const DIST = resolve("dist");
const BUNDLE_MAIN = resolve("_release/REWORLD-v0.4.5-proto.html");
const BUNDLE_SHORT = resolve("_release/v045.html");
const OUT = resolve("evidence/v0.4.5-proto");
mkdirSync(OUT, { recursive: true });

assert.ok(existsSync(BUNDLE_MAIN), "_release/REWORLD-v0.4.5-proto.html missing");
assert.ok(existsSync(BUNDLE_SHORT), "_release/v045.html missing");

const bufMain = readFileSync(BUNDLE_MAIN);
const bufShort = readFileSync(BUNDLE_SHORT);
const shaMain = createHash("sha256").update(bufMain).digest("hex");
const shaShort = createHash("sha256").update(bufShort).digest("hex");
assert.equal(shaMain, shaShort, "REWORLD-v0.4.5-proto.html and v045.html must be byte-for-byte identical");

// Security & spoiler leak audit
const textBundle = bufMain.toString("utf8");
const FORBIDDEN_SUBSTRINGS = [
  "courtyard-concept",
  "SPEC_v0.4.5",
  "SOLUTION.md",
  "我的試玩",
  "d:\\REWORLD",
  "C:\\Users",
  "狀態 C",
  "影＋印＝留影",
  "已學會留影",
  "合字成功",
];
for (const token of FORBIDDEN_SUBSTRINGS) {
  assert.ok(!textBundle.includes(token), `Bundle leaked forbidden string: ${token}`);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

function startServer(fileMode) {
  return new Promise((res) => {
    const server = createServer((req, reply) => {
      const p = (req.url || "/").split("?")[0];
      if (fileMode) {
        reply.writeHead(200, { "Content-Type": MIME[".html"] });
        reply.end(bufMain);
        return;
      }
      const fp = join(DIST, p === "/" ? "index.html" : p.replace(/^\/+/, ""));
      if (!existsSync(fp)) {
        reply.writeHead(404);
        reply.end("404");
        return;
      }
      reply.writeHead(200, { "Content-Type": MIME[extname(fp)] || "application/octet-stream" });
      reply.end(readFileSync(fp));
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      res({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function smoke(browser, label, url, testQuickTest = false) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
  const errors = [];
  const externalReqs = [];
  page.on("pageerror", (e) => errors.push(`PAGEERROR: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`CONSOLE: ${m.text()}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) errors.push(`HTTP_${res.status()}: ${res.url()}`);
  });
  page.on("request", (req) => {
    const u = req.url();
    if (/^https?:\/\//i.test(u) && !u.startsWith("http://127.0.0.1:")) {
      externalReqs.push(u);
    }
  });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1100);
  const titleVisible = await page.locator(".title-logo").isVisible();
  assert.equal(titleVisible, true, `${label}: title logo not visible`);

  if (testQuickTest) {
    await page.click("[data-title='quicktest']");
    await page.waitForTimeout(450);
    const keys = await page.evaluate(() => window.__REWORLD_DEBUG__.getActiveKeys());
    assert.equal(keys.saveKey, "reworld.v045.quicktest");
    await page.keyboard.press("KeyT");
    await page.waitForTimeout(300);
    const wtVisible = await page.locator(".wt-overlay").isVisible();
    assert.equal(wtVisible, true, `${label}: World Tree T overlay failed`);
  } else {
    await page.click("[data-title='start']");
    await page.waitForTimeout(450);
    const mode = await page.evaluate(() => window.__REWORLD_DEBUG__.getMode());
    assert.equal(mode, "explore", `${label}: failed to enter explore mode`);
  }

  await page.close();
  assert.equal(errors.length, 0, `${label} errors: ${errors.join("; ")}`);
  assert.equal(externalReqs.length, 0, `${label} external requests: ${externalReqs.join("; ")}`);
  return `PASS: ${label} (0 errors, 0 external requests)`;
}

const { browser } = await launchBrowser();
const lines = [
  `PASS: SHA-256 identical (${shaMain})`,
  `PASS: Bundle size ${Math.round(bufMain.length / 1024)} KB`,
  `PASS: Leak audit clean (${FORBIDDEN_SUBSTRINGS.length} forbidden patterns checked)`,
];
try {
  const sDist = await startServer(false);
  lines.push(await smoke(browser, "dist/ HTTP (prologue)", sDist.url, false));
  sDist.server.close();

  const sSingle = await startServer(true);
  lines.push(await smoke(browser, "_release/REWORLD-v0.4.5-proto.html HTTP (quicktest+T)", sSingle.url, true));
  sSingle.server.close();

  lines.push(await smoke(browser, "_release/v045.html file:// (prologue)", pathToFileURL(BUNDLE_SHORT).href, false));
  console.log(lines.join("\n"));
  writeFileSync(join(OUT, "release-check.txt"), lines.join("\n") + "\n", "utf8");
} finally {
  await browser.close();
}
