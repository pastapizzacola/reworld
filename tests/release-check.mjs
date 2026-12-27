// Verify dist/ HTTP, standalone REWORLD-v0.2.0.html HTTP, and file:// execution
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launchBrowser } from "./browser.mjs";

const DIST = resolve("dist");
const STANDALONE = resolve("REWORLD-v0.2.1.html");
const OUT = resolve("evidence/v0.2.1");
mkdirSync(OUT, { recursive: true });

assert.ok(existsSync(STANDALONE), "REWORLD-v0.2.1.html missing");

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
        reply.end(readFileSync(STANDALONE));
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

async function smoke(browser, label, url, expectedNoExternal) {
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
    if (expectedNoExternal && /^https?:\/\//i.test(u)) {
      if (!u.startsWith("http://127.0.0.1:")) externalReqs.push(u);
    }
  });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1300);
  const titleVisible = await page.locator(".title-logo").isVisible();
  assert.equal(titleVisible, true, `${label}: title logo not visible`);
  await page.click("[data-title='start']");
  await page.waitForTimeout(500);
  const mode = await page.evaluate(() => window.__REWORLD_DEBUG__.getMode());
  assert.equal(mode, "explore", `${label}: failed to enter explore mode`);
  await page.close();
  assert.equal(errors.length, 0, `${label} errors: ${errors.join("; ")}`);
  assert.equal(externalReqs.length, 0, `${label} external requests: ${externalReqs.join("; ")}`);
  return `PASS: ${label} (0 errors, 0 external requests)`;
}

const { browser } = await launchBrowser();
const lines = [];
try {
  const sDist = await startServer(false);
  lines.push(await smoke(browser, "dist/ HTTP", sDist.url, true));
  sDist.server.close();

  const sSingle = await startServer(true);
  lines.push(await smoke(browser, "REWORLD-v0.2.1.html HTTP", sSingle.url, true));
  sSingle.server.close();

  lines.push(await smoke(browser, "REWORLD-v0.2.1.html file://", pathToFileURL(STANDALONE).href, true));
  console.log(lines.join("\n"));
  writeFileSync(join(OUT, "release-check.txt"), lines.join("\n") + "\n", "utf8");
} finally {
  await browser.close();
}
