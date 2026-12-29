// Fast offline file:// release check for _release/REWORLD-v0.4.5-proto-fix.html
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const ROOT = process.cwd();
const FIX_HTML = path.join(ROOT, "_release", "REWORLD-v0.4.5-proto-fix.html");
const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

const htmlText = fs.readFileSync(FIX_HTML, "utf8");
const forbidden = [
  "REWORLD-mirror-view",
  "REWORLD-v0.4.5-proto-QA",
  "SPEC_v0.4.5-proto",
  "courtyard-concept",
  "media_1798560",
];
const foundForbidden = forbidden.filter((s) => htmlText.includes(s));

const browser = await chromium.launch({
  executablePath: EDGE_PATH,
  headless: true,
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
  ],
});

const consoleErrors = [];
const pageErrors = [];
const externalReqs = [];

try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("request", (req) => {
    const u = req.url();
    if (!u.startsWith("file://") && !u.startsWith("data:") && !u.startsWith("blob:")) {
      externalReqs.push(u);
    }
  });

  await page.goto(pathToFileURL(FIX_HTML).href, { waitUntil: "load" });
  await page.waitForTimeout(800);
  await page.click("[data-title='quicktest']");
  await page.waitForTimeout(800);

  const check = await page.evaluate(() => {
    const d = window.__REWORLD_DEBUG__;
    return {
      mode: d.getMode(),
      keys: d.getActiveKeys(),
      lsKeys: Object.keys(localStorage),
    };
  });

  // Quick mobile landscape layout check (844x390 & 915x412)
  await page.keyboard.press("Escape");
  await page.click("[data-touch-mode='on']");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ROOT, "evidence", "v0.4.5-proto-fix", "13a-mobile-844x390-offline.png") });
  await page.setViewportSize({ width: 915, height: 412 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ROOT, "evidence", "v0.4.5-proto-fix", "13b-mobile-915x412-offline.png") });

  const isolated =
    check.keys.saveKey === "reworld.v045.quicktest" &&
    check.keys.notesKey === "reworld.v045.quicktest.notes" &&
    !check.lsKeys.includes("reworld.v045.save") &&
    !check.lsKeys.includes("reworld.v045.notes");

  console.log(
    JSON.stringify(
      {
        fileUrlOk: check.mode === "explore",
        isolated,
        lsKeys: check.lsKeys,
        foundForbidden,
        consoleErrors,
        pageErrors,
        externalReqs,
      },
      null,
      2,
    ),
  );
  if (
    check.mode !== "explore" ||
    !isolated ||
    foundForbidden.length > 0 ||
    consoleErrors.length > 0 ||
    pageErrors.length > 0 ||
    externalReqs.length > 0
  ) {
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
