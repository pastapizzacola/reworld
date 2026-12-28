// Mobile & Tablet Touch E2E Verification for RE:WORLD v0.2.1
// Captures 6 real mobile/tablet layout screenshots into evidence/v0.2.1/
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { launchBrowser } from "./browser.mjs";

const DIST = resolve("dist");
const OUT = resolve("evidence/v0.2.2");
mkdirSync(OUT, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

function startStaticServer() {
  return new Promise((res) => {
    const server = createServer((req, reply) => {
      const p = (req.url || "/").split("?")[0];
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

async function dispatchPointer(page, selector, type, opts) {
  await page.evaluate(
    ({ sel, t, o }) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`Missing element for pointer event: ${sel}`);
      const ev = new PointerEvent(t, {
        bubbles: true,
        cancelable: true,
        pointerId: o.id ?? 1,
        pointerType: o.pointerType ?? "touch",
        isPrimary: o.isPrimary ?? true,
        button: 0,
        buttons: t === "pointerup" || t === "pointercancel" ? 0 : 1,
        clientX: o.x,
        clientY: o.y,
      });
      el.dispatchEvent(ev);
    },
    { sel: selector, t: type, o: opts },
  );
}

const log = [];
const note = (m) => {
  console.log(m);
  log.push(m);
};

const { server, url } = await startStaticServer();
const { browser, executablePath } = await launchBrowser();
const errors = [];

try {
  note(`Browser: ${executablePath}`);
  note(`URL: ${url}`);

  // ------------------------------------------------------------------
  // 1. Portrait Phone (390x844, hasTouch: true) — Orientation Banner
  // ------------------------------------------------------------------
  const pCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const pPage = await pCtx.newPage();
  pPage.on("pageerror", (e) => errors.push(`PORTRAIT_PAGEERROR: ${e.message}`));
  pPage.on("console", (m) => {
    if (m.type() === "error") errors.push(`PORTRAIT_CONSOLE: ${m.text()}`);
  });
  pPage.on("response", (r) => {
    if (r.status() >= 400) errors.push(`PORTRAIT_HTTP_${r.status()}: ${r.url()}`);
  });
  await pPage.goto(url, { waitUntil: "domcontentloaded" });
  await pPage.waitForTimeout(1000);
  await pPage.click("[data-title='start']");
  await pPage.waitForTimeout(500);
  assert.equal(await pPage.locator(".orient-banner").isVisible(), true, "Portrait hint must show on narrow portrait phone");
  await pPage.screenshot({ path: join(OUT, "02-phone-portrait-hint.png") });
  note("[02] Portrait phone orientation hint captured");
  await pCtx.close();

  // ------------------------------------------------------------------
  // 2. Landscape Phone (844x390, hasTouch: true) — Core Multi-Touch Flow
  // ------------------------------------------------------------------
  const mCtx = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await mCtx.newPage();
  page.on("pageerror", (e) => errors.push(`PHONE_PAGEERROR: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`PHONE_CONSOLE: ${m.text()}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(`PHONE_HTTP_${r.status()}: ${r.url()}`);
  });

  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  await page.click("[data-title='start']");
  await page.waitForTimeout(600);

  // Verify touch auto-enabled & portrait banner hidden
  assert.equal(await page.evaluate(() => window.__REWORLD_DEBUG__.isTouchEnabled()), true, "Touch UI must auto-enable on touch device");
  assert.equal(await page.locator(".orient-banner").count(), 0, "Portrait hint must hide in landscape");

  // Verify minimum touch target dimensions >= 44x44px
  const btnSizes = await page.evaluate(() =>
    Array.from(document.querySelectorAll(".touch-btn"))
      .filter((el) => getComputedStyle(el).display !== "none")
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { label: el.getAttribute("aria-label"), w: r.width, h: r.height };
      }),
  );
  for (const b of btnSizes) {
    assert.ok(b.w >= 44 && b.h >= 44, `Touch button ${b.label} too small: ${b.w}x${b.h}`);
  }
  // Verify inline Web App Manifest exists with standalone + landscape
  const manifestData = await page.evaluate(() => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!link) return null;
    const href = link.getAttribute("href") || "";
    if (!href.startsWith("data:application/manifest+json,")) return { raw: href };
    return JSON.parse(decodeURIComponent(href.slice("data:application/manifest+json,".length)));
  });
  assert.ok(manifestData && manifestData.display === "standalone" && manifestData.orientation === "landscape", "Inline Web App Manifest must specify standalone + landscape");
  const fsTouchBtn = page.locator("[data-touch='fullscreen']");
  assert.equal(await fsTouchBtn.isVisible(), true, "Fullscreen button must appear in touch HUD");
  await page.screenshot({ path: join(OUT, "01-phone-landscape-hud.png") });
  note(`PASS: Touch HUD auto-active, all ${btnSizes.length} buttons >=44x44px, manifest & fullscreen button ok [01 captured]`);

  // Verify Left Virtual Joystick movement + auto-sprint past 85% radius
  const pose0 = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  await dispatchPointer(page, "#touch-pad", "pointerdown", { id: 10, x: 120, y: 290 });
  await dispatchPointer(page, "#touch-pad", "pointermove", { id: 10, x: 120, y: 230 }); // -60px up -> sprint!
  await page.waitForTimeout(650);
  const sprintOn = await page.evaluate(() => document.querySelector("#joy-base")?.classList.contains("is-sprint"));
  await dispatchPointer(page, "#touch-pad", "pointerup", { id: 10, x: 120, y: 230 });
  const pose1 = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  const movedDist = Math.hypot(pose1.x - pose0.x, pose1.z - pose0.z);
  assert.ok(movedDist > 1.2, `Joystick walk distance too small: ${movedDist.toFixed(2)}`);
  assert.equal(sprintOn, true, "Joystick pushed past 85% must activate auto-sprint");
  note(`PASS: Virtual joystick moved ${movedDist.toFixed(2)}m with auto-sprint active`);

  // Verify Right-Half Drag Look
  const yaw0 = pose1.yaw;
  await dispatchPointer(page, "#touch-pad", "pointerdown", { id: 20, x: 640, y: 210 });
  await dispatchPointer(page, "#touch-pad", "pointermove", { id: 20, x: 560, y: 210 });
  await page.waitForTimeout(160);
  await dispatchPointer(page, "#touch-pad", "pointerup", { id: 20, x: 560, y: 210 });
  const pose2 = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  assert.ok(Math.abs(pose2.yaw - yaw0) > 0.12, `Right-half look drag did not rotate yaw: ${yaw0} -> ${pose2.yaw}`);
  note(`PASS: Right-half drag look rotated yaw (${yaw0.toFixed(2)} -> ${pose2.yaw.toFixed(2)})`);

  // Verify Simultaneous Multi-Touch (Left Joystick + Right Look Drag at once!)
  const mPose0 = pose2;
  await dispatchPointer(page, "#touch-pad", "pointerdown", { id: 30, isPrimary: true, x: 120, y: 290 });
  await dispatchPointer(page, "#touch-pad", "pointerdown", { id: 31, isPrimary: false, x: 640, y: 210 });
  await dispatchPointer(page, "#touch-pad", "pointermove", { id: 30, isPrimary: true, x: 120, y: 245 });
  await dispatchPointer(page, "#touch-pad", "pointermove", { id: 31, isPrimary: false, x: 700, y: 210 });
  await page.waitForTimeout(450);
  await dispatchPointer(page, "#touch-pad", "pointerup", { id: 30, isPrimary: true, x: 120, y: 245 });
  await dispatchPointer(page, "#touch-pad", "pointerup", { id: 31, isPrimary: false, x: 700, y: 210 });
  const mPose1 = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  const multiDist = Math.hypot(mPose1.x - mPose0.x, mPose1.z - mPose0.z);
  const multiYaw = Math.abs(mPose1.yaw - mPose0.yaw);
  assert.ok(multiDist > 0.5 && multiYaw > 0.08, `Multi-touch failed: dist=${multiDist.toFixed(2)}, dyaw=${multiYaw.toFixed(2)}`);
  note(`PASS: Simultaneous multi-touch moved ${multiDist.toFixed(2)}m & turned ${multiYaw.toFixed(2)}rad`);

  // Aim & walk to Sundial via joystick/arrows to tap Interact button -> test touch drag on Sundial
  for (let i = 0; i < 30; i++) {
    const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
    const dYaw = Math.atan2(-p.x, -(8.0 - p.z)) - p.yaw;
    const norm = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
    if (Math.abs(norm) < 0.08) break;
    const k = norm > 0 ? "ArrowLeft" : "ArrowRight";
    await page.keyboard.down(k);
    await page.waitForTimeout(Math.min(180, Math.max(25, Math.abs(norm) * 480)));
    await page.keyboard.up(k);
  }
  await page.waitForTimeout(200);
  let hov = await page.evaluate(() => window.__REWORLD_DEBUG__.getHoveredId());
  if (hov !== "sundial") {
    // Take one small joystick nudge forward toward sundial
    await dispatchPointer(page, "#touch-pad", "pointerdown", { id: 40, x: 120, y: 290 });
    await dispatchPointer(page, "#touch-pad", "pointermove", { id: 40, x: 120, y: 250 });
    await page.waitForTimeout(350);
    await dispatchPointer(page, "#touch-pad", "pointerup", { id: 40, x: 120, y: 250 });
    await page.waitForTimeout(200);
    hov = await page.evaluate(() => window.__REWORLD_DEBUG__.getHoveredId());
  }
  assert.equal(hov, "sundial", `Expected sundial hover, got ${hov}`);

  await page.tap("[data-touch='interact']");
  await page.waitForTimeout(550);
  const yawBeforeInspectDrag = (await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose())).yaw;
  // Single-finger drag right by 45px to rotate Sundial (0 -> 1)
  await dispatchPointer(page, "#world-canvas", "pointerdown", { id: 50, x: 400, y: 180 });
  await dispatchPointer(page, "#world-canvas", "pointermove", { id: 50, x: 445, y: 180 });
  await page.waitForTimeout(160);
  await dispatchPointer(page, "#world-canvas", "pointerup", { id: 50, x: 445, y: 180 });
  await page.waitForTimeout(250);
  let st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  const yawAfterInspectDrag = (await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose())).yaw;
  assert.equal(st.world.sundialAngle, 1, "Single-finger canvas drag must rotate Sundial");
  assert.equal(yawAfterInspectDrag, yawBeforeInspectDrag, "Inspection drag must NOT rotate player camera");
  await page.screenshot({ path: join(OUT, "03-phone-inspect-mechanism.png") });
  note("PASS: Single-finger touch rotated Sundial without moving camera [03 captured]");

  // Solve Sundial (1 -> 2) to unlock Silver Sight + Node 1, then open World Tree
  await dispatchPointer(page, "#world-canvas", "pointerdown", { id: 51, x: 400, y: 180 });
  await dispatchPointer(page, "#world-canvas", "pointermove", { id: 51, x: 445, y: 180 });
  await dispatchPointer(page, "#world-canvas", "pointerup", { id: 51, x: 445, y: 180 });
  await page.waitForTimeout(450);
  await page.tap("[data-ins='close']");
  await page.waitForTimeout(350);

  // Tap World Tree button -> swipe pan -> tap Node 0 to preview
  await page.tap("[data-touch='tree']");
  await page.waitForTimeout(450);
  const trBefore = await page.evaluate(() => document.querySelector("#wt-transform")?.getAttribute("transform"));
  await dispatchPointer(page, "#wt-viewport", "pointerdown", { id: 60, x: 500, y: 180 });
  await dispatchPointer(page, "#wt-viewport", "pointermove", { id: 60, x: 410, y: 180 });
  await dispatchPointer(page, "#wt-viewport", "pointerup", { id: 60, x: 410, y: 180 });
  await page.waitForTimeout(200);
  const trAfter = await page.evaluate(() => document.querySelector("#wt-transform")?.getAttribute("transform"));
  assert.notEqual(trAfter, trBefore, "World Tree swipe pan must translate SVG transform");
  await page.screenshot({ path: join(OUT, "04-phone-world-tree.png") });
  note("PASS: World Tree touch swipe pan works [04 captured]");
  await page.tap("[data-wt-action='close']");
  await page.waitForTimeout(300);

  // Tap Journal button -> Glyphs tab -> input field hotkey isolation
  await page.tap("[data-touch='journal']");
  await page.waitForTimeout(350);
  await page.tap("[data-tab='glyphs']");
  await page.waitForTimeout(250);
  const guessInput = page.locator("[data-glyph-guess='sol']");
  await guessInput.fill("太陽");
  await page.keyboard.type("wtj");
  assert.equal(await page.evaluate(() => window.__REWORLD_DEBUG__.getMode()), "journal", "Typing must not close Journal");
  await page.screenshot({ path: join(OUT, "05-phone-journal.png") });
  note("PASS: Mobile Journal layout & input hotkey isolation verified [05 captured]");
  await page.tap("[data-jn-close='1']");
  await mCtx.close();

  // ------------------------------------------------------------------
  // 3. Tablet Landscape (1024x768, hasTouch: true) — Settings Toggles
  // ------------------------------------------------------------------
  const tCtx = await browser.newContext({
    viewport: { width: 1024, height: 768 },
    hasTouch: true,
    isMobile: true,
  });
  const tPage = await tCtx.newPage();
  tPage.on("pageerror", (e) => errors.push(`TABLET_PAGEERROR: ${e.message}`));
  tPage.on("console", (m) => {
    if (m.type() === "error") errors.push(`TABLET_CONSOLE: ${m.text()}`);
  });
  tPage.on("response", (r) => {
    if (r.status() >= 400) errors.push(`TABLET_HTTP_${r.status()}: ${r.url()}`);
  });
  await tPage.goto(url, { waitUntil: "domcontentloaded" });
  await tPage.waitForTimeout(1000);
  await tPage.click("[data-title='start']");
  await tPage.waitForTimeout(500);

  // Open Menu -> toggle Touch Mode OFF -> verify hidden -> toggle AUTO -> toggle Quality Smooth
  await tPage.tap("[data-touch='menu']");
  await tPage.waitForTimeout(300);
  await tPage.tap("[data-touch-mode='off']");
  assert.equal(await tPage.evaluate(() => window.__REWORLD_DEBUG__.isTouchEnabled()), false);
  await tPage.tap("[data-touch-mode='auto']");
  assert.equal(await tPage.evaluate(() => window.__REWORLD_DEBUG__.isTouchEnabled()), true);
  await tPage.tap("[data-quality='smooth']");
  st = await tPage.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.settings.quality, "smooth", "Quality toggle must persist in settings");
  assert.equal(await tPage.locator("[data-menu='fullscreen']").isVisible(), true, "Menu must include fullscreen button");
  await tPage.screenshot({ path: join(OUT, "06-tablet-landscape-hud.png") });
  note("PASS: Tablet 1024x768 menu touchMode, quality & fullscreen button verified [06 captured]");
  await tCtx.close();

  // ------------------------------------------------------------------
  // 4. Simulated iOS Safari (no Fullscreen API) + Desktop FS Button + Resize
  // ------------------------------------------------------------------
  const iosCtx = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const iosPage = await iosCtx.newPage();
  await iosPage.addInitScript(() => {
    Object.defineProperty(document, "fullscreenEnabled", { get: () => false, configurable: true });
    Object.defineProperty(document, "webkitFullscreenEnabled", { get: () => false, configurable: true });
    document.addEventListener("DOMContentLoaded", () => {
      Object.defineProperty(document.documentElement, "requestFullscreen", { value: undefined, configurable: true });
      Object.defineProperty(document.documentElement, "webkitRequestFullscreen", { value: undefined, configurable: true });
    });
  });
  iosPage.on("pageerror", (e) => errors.push(`IOS_PAGEERROR: ${e.message}`));
  iosPage.on("console", (m) => {
    if (m.type() === "error") errors.push(`IOS_CONSOLE: ${m.text()}`);
  });
  await iosPage.goto(url, { waitUntil: "domcontentloaded" });
  await iosPage.waitForTimeout(900);
  await iosPage.click("[data-title='start']");
  await iosPage.waitForTimeout(450);
  await iosPage.tap("[data-touch='fullscreen']");
  await iosPage.waitForTimeout(250);
  const iosBanner = iosPage.locator(".ios-fs-banner");
  assert.equal(await iosBanner.isVisible(), true, "iOS fallback banner must appear when Fullscreen API is unavailable");
  const bannerTxt = await iosBanner.innerText();
  assert.ok(bannerTxt.includes("iOS 請點瀏覽器分享 → 加入主畫面，即可全螢幕遊玩"), `Unexpected iOS banner text: ${bannerTxt}`);
  await iosPage.screenshot({ path: join(OUT, "07-ios-fullscreen-hint.png") });
  await iosPage.tap("[data-ios-hint-close='1']");
  assert.equal(await iosBanner.count(), 0, "iOS fallback banner must close cleanly");
  // Verify canvas resizes proportionally on viewport change
  await iosPage.setViewportSize({ width: 932, height: 430 });
  await iosPage.waitForTimeout(200);
  const cDims = await iosPage.evaluate(() => {
    const c = document.getElementById("world-canvas");
    return { w: c.width, h: c.height };
  });
  assert.ok(cDims.w > cDims.h && Math.abs(cDims.w / cDims.h - 932 / 430) < 0.05, `Canvas aspect mismatch: ${cDims.w}x${cDims.h}`);
  note("PASS: iOS Safari fallback banner & resize aspect verified [07 captured]");
  await iosCtx.close();

  // Quick desktop fullscreen button presence check (1366x768, no touch)
  const dCtx = await browser.newContext({ viewport: { width: 1366, height: 768 }, hasTouch: false });
  const dPage = await dCtx.newPage();
  dPage.on("pageerror", (e) => errors.push(`DESK_PAGEERROR: ${e.message}`));
  dPage.on("console", (m) => {
    if (m.type() === "error") errors.push(`DESK_CONSOLE: ${m.text()}`);
  });
  await dPage.goto(url, { waitUntil: "domcontentloaded" });
  await dPage.waitForTimeout(800);
  await dPage.click("[data-title='start']");
  await dPage.waitForTimeout(400);
  assert.equal(await dPage.locator("[data-action='fullscreen']").isVisible(), true, "Desktop HUD must show top-right fullscreen button");
  note("PASS: Desktop HUD top-right fullscreen button verified");
  await dCtx.close();

  assert.equal(errors.length, 0, `Errors detected:\n${errors.join("\n")}`);
  note("PASS: Zero console errors, zero pageerrors, zero HTTP 404s!");
  writeFileSync(join(OUT, "touch-e2e.txt"), log.join("\n") + "\n", "utf8");
} finally {
  await browser.close();
  server.close();
}
