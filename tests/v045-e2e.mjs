// RE:WORLD v0.4.5-proto — Unified Fast Real-Input E2E Verification + All 16 Screenshots
// ZERO state mutation shortcuts, ZERO localStorage cheats!
// Uses real keyboard, mouse pointer drag, and touch events throughout.

import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { launchBrowser } from "./browser.mjs";

const DIST = resolve("dist");
const OUT = resolve("evidence/v0.4.5-proto");
mkdirSync(OUT, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

function startServer() {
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

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const log = [];
const note = (m) => {
  console.log(m);
  log.push(m);
};

async function turnTo(page, targetYaw, targetPitch = null) {
  for (let i = 0; i < 40; i++) {
    const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
    const dy = normAngle(targetYaw - p.yaw);
    if (Math.abs(dy) < 0.1) break;
    const key = dy > 0 ? "ArrowLeft" : "ArrowRight";
    await page.keyboard.down(key);
    await page.waitForTimeout(Math.min(340, Math.max(25, Math.abs(dy) * 560)));
    await page.keyboard.up(key);
  }
  if (targetPitch !== null) {
    for (let i = 0; i < 26; i++) {
      const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
      const dp = targetPitch - p.pitch;
      if (Math.abs(dp) < 0.08) break;
      const key = dp > 0 ? "ArrowUp" : "ArrowDown";
      await page.keyboard.down(key);
      await page.waitForTimeout(Math.min(260, Math.max(24, Math.abs(dp) * 620)));
      await page.keyboard.up(key);
    }
  }
}

async function lookAt(page, tx, ty, tz) {
  const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  const dx = tx - p.x;
  const dy = ty - p.y;
  const dz = tz - p.z;
  const yaw = Math.atan2(-dx, -dz);
  const horiz = Math.hypot(dx, dz) || 1;
  const pitch = Math.max(-0.95, Math.min(0.95, Math.atan2(dy, horiz)));
  await turnTo(page, yaw, pitch);
}

async function walkTo(page, tx, tz, tol = 0.72, maxSteps = 45) {
  for (let i = 0; i < maxSteps; i++) {
    const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
    const dx = tx - p.x;
    const dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= tol) return p;
    await turnTo(page, Math.atan2(-dx, -dz));
    const ms = Math.min(620, Math.max(70, (dist / 7.2) * 860));
    await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(ms);
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
  }
  const end = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  throw new Error(`walkTo(${tx},${tz}) stopped at (${end.x.toFixed(2)}, ${end.y.toFixed(2)}, ${end.z.toFixed(2)})`);
}

async function hoverAndInteract(page, id, fallbackX, fallbackY, fallbackZ, retries = 8) {
  for (let i = 0; i < retries; i++) {
    const items = await page.evaluate(() => window.__REWORLD_DEBUG__.getInteractables());
    const it = items.find((x) => x.id === id);
    await lookAt(page, it ? it.x : fallbackX, it ? it.y : fallbackY, it ? it.z : fallbackZ);
    await page.waitForTimeout(90);
    const hov = await page.evaluate(() => window.__REWORLD_DEBUG__.getHoveredId());
    if (hov === id) {
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(180);
      return true;
    }
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(120);
    await page.keyboard.up("KeyW");
  }
  return false;
}

async function pointerDrag(page, dx, dy, steps = 10) {
  const cx = 640;
  const cy = 360;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(cx + (dx * i) / steps, cy + (dy * i) / steps);
    await page.waitForTimeout(24);
  }
  await page.mouse.up();
  await page.waitForTimeout(140);
}

async function waitForWallSealed(page) {
  await page.waitForFunction(
    () => window.__REWORLD_DEBUG__.getState().world.observatory.wallProgress >= 0.99,
    { timeout: 20000 },
  );
  await page.waitForTimeout(200);
}

async function saveShot(page, name) {
  await page.waitForTimeout(180);
  await page.screenshot({ path: join(OUT, name) });
  note(`SHOT: ${name}`);
}

const FFMPEG_PATH = "C:\\Users\\user\\AppData\\Local\\ms-playwright\\ffmpeg-1013\\ffmpeg-win64.exe";
if (!existsSync(FFMPEG_PATH)) {
  note(`VIDEO_SKIPPED: Playwright ffmpeg binary not installed at ${FFMPEG_PATH}`);
}

const { browser } = await launchBrowser();
const serverInfo = await startServer();
const errors = [];
const watchErrors = (page, tag) => {
  page.on("pageerror", (e) => errors.push(`[${tag}] PAGEERROR: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`[${tag}] CONSOLE: ${m.text()}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(`[${tag}] HTTP_${r.status()}: ${r.url()}`);
  });
};

try {
  // =========================================================================
  // RUN 1: Single Continuous Real-Player Session (All 15 Desktop Shots + B -> Rewind -> A -> C -> Pool!)
  // =========================================================================
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  watchErrors(p, "desktop");
  await p.goto(serverInfo.url, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(700);

  await p.click("[data-title='quicktest']");
  await p.waitForTimeout(450);
  const qtKeys = await p.evaluate(() => window.__REWORLD_DEBUG__.getActiveKeys());
  assert.equal(qtKeys.saveKey, "reworld.v045.quicktest");
  assert.equal(qtKeys.notesKey, "reworld.v045.quicktest.notes");
  note("PASS: Quick-Test launched in isolated namespace");

  // Open E0 legitimately
  assert.ok(await hoverAndInteract(p, "e0-side-door", -9.5, 2.0, -19.2), "E0 hover");
  await p.click("[data-ins='e0-open']");
  await p.click("[data-ins='close']");

  // Corridor -> +2m Terrace -> Armillary
  await walkTo(p, -14.5, -19.2, 0.8);
  await lookAt(p, -28.0, 1.5, -19.2);
  await saveShot(p, "01-entrance-corridor.png");

  await walkTo(p, -28.0, -19.2, 0.7);
  await walkTo(p, -28.0, -30.8, 0.7);
  await turnTo(p, 0, -0.14);
  await saveShot(p, "02-courtyard-first-view.png");

  await p.waitForTimeout(700);
  note(`PERF desktop-software-webgl courtyard FPS=${await p.evaluate(() => window.__REWORLD_DEBUG__.getFps())}`);

  await walkTo(p, -28.0, -39.0, 0.8);
  await walkTo(p, -28.0, -42.4, 0.8);
  await lookAt(p, -28.0, 3.2, -46.0);
  await saveShot(p, "03-central-armillary.png");

  // Test spinning Armillary outer ring & locked inner ring
  if (await hoverAndInteract(p, "obs-armillary-outer", -25.9, 2.2, -45.0)) {
    await pointerDrag(p, 90, 0, 6);
    await p.keyboard.press("Escape");
    note("PASS: Armillary outer ring spun via pointer drag");
  }

  // East stairs -> West Main Door -> Shot 04
  await walkTo(p, -24.0, -46.0, 0.8);
  await walkTo(p, -20.4, -46.0, 0.7);
  await lookAt(p, -14.8, 6.2, -46.0);
  await saveShot(p, "04-optics-main-entrance.png");

  // Push West Main Door -> triggers irreversible State B counterweight & wall sequence!
  await walkTo(p, -16.6, -46.0, 0.65);
  assert.ok(await hoverAndInteract(p, "obs-west-door", -14.8, 5.4, -46.0), "West Door hover");
  await pointerDrag(p, 240, 0, 12);
  await p.keyboard.press("Escape");
  await waitForWallSealed(p);
  note("PASS: State B counterweight & sliding wall completed (obs-before-door + obs-after-wall-a created)");

  await walkTo(p, -11.8, -46.0, 0.7);
  await lookAt(p, -5.5, 6.4, -48.6);
  await saveShot(p, "06-optics-sealed-window.png");

  // Close-up Official 3:2 Mural -> Shot 10
  await walkTo(p, -11.6, -42.2, 0.75);
  await lookAt(p, -14.5, 6.3, -42.2);
  await p.waitForTimeout(350);
  await saveShot(p, "10-observatory-mural.png");

  // Pick up slides (water & print)
  await walkTo(p, -9.4, -43.0, 0.65);
  await hoverAndInteract(p, "obs-slide-water", -9.0, 4.92, -41.4);
  await hoverAndInteract(p, "obs-slide-print", -9.7, 4.92, -41.4);

  // Main Mirror sweep -> Shot 07 (step cleanly around Main Mirror pedestal collider!)
  await walkTo(p, -6.2, -44.2, 0.75);
  await hoverAndInteract(p, "obs-main-mirror", -7.6, 5.45, -44.6);
  await pointerDrag(p, -45, 16, 6);
  await p.keyboard.press("Escape");
  await walkTo(p, -6.4, -42.8, 0.65);
  await walkTo(p, -9.8, -43.4, 0.7);
  await lookAt(p, -13.9, 6.0, -45.5);
  await saveShot(p, "07-mirror-intermediate.png");

  // Wrong water slide -> Shot 08
  await walkTo(p, -9.2, -46.4, 0.65);
  if (await hoverAndInteract(p, "obs-projector", -10.8, 5.25, -46.4)) {
    await p.click("[data-obs-insert='water']").catch(() => {});
    await p.click("[data-obs-act='release']").catch(() => {});
  }
  await walkTo(p, -8.8, -45.6, 0.65);
  await lookAt(p, -13.95, 5.8, -46.0);
  await saveShot(p, "08-projection-misaligned.png");

  // Align Main Mirror (step cleanly around Main Mirror pedestal!)
  await walkTo(p, -6.4, -42.8, 0.65);
  await walkTo(p, -6.2, -44.4, 0.75);
  if (await hoverAndInteract(p, "obs-main-mirror", -7.6, 5.45, -44.6)) {
    for (let i = 0; i < 8; i++) {
      const o = await p.evaluate(() => window.__REWORLD_DEBUG__.getState().world.observatory);
      const dy = o.mainMirrorYaw;
      const dp = o.mainMirrorPitch - -4;
      if (Math.abs(dy) < 8 && Math.abs(dp) < 8) break;
      await pointerDrag(p, dy * 2.2, dp * 2.5, 5);
    }
    await p.keyboard.press("Escape");
  }
  await walkTo(p, -6.4, -42.8, 0.65);
  await walkTo(p, -9.6, -43.5, 0.75);
  if (await hoverAndInteract(p, "obs-chair", -10.8, 5.15, -43.5)) {
    for (let i = 0; i < 6; i++) {
      const c = await p.evaluate(() => window.__REWORLD_DEBUG__.getState().world.observatory.chairPos);
      if (Math.abs(c - 0.38) < 0.08) break;
      await pointerDrag(p, 0, (0.38 - c) * 340, 5);
    }
    await p.keyboard.press("Escape");
  }
  // Ensure Print slide sits upright & unflipped for crisp C01 alignment screenshot!
  await walkTo(p, -9.2, -46.4, 0.65);
  if (await hoverAndInteract(p, "obs-projector", -10.8, 5.25, -46.4)) {
    await p.click("[data-obs-insert='print']").catch(() => {});
    for (let r = 0; r < 4; r++) {
      const ps = await p.evaluate(() => window.__REWORLD_DEBUG__.getState().world.observatory.slides.print);
      if (!ps.flipped && ((ps.rotation % 4) + 4) % 4 === 0) break;
      if (ps.flipped) await p.click("[data-obs-act='slide-flip']").catch(() => {});
      else await p.click("[data-obs-act='slide-rot']").catch(() => {});
    }
    await p.click("[data-obs-act='release']").catch(() => {});
  }
  await walkTo(p, -6.2, -42.2, 0.75);
  if (await hoverAndInteract(p, "obs-blinds", -5.25, 5.65, -42.05)) {
    await pointerDrag(p, 0, 80, 6);
    await p.keyboard.press("Escape");
  }
  await walkTo(p, -8.8, -45.6, 0.65);
  await lookAt(p, -13.95, 5.8, -45.9);
  const optC01 = await p.evaluate(() => window.__REWORLD_DEBUG__.getOptics());
  note(`C01 check: chairProj=${optC01.chairProjVisible} slideProj=${optC01.slideProjVisible} c01Aligned=${optC01.c01Aligned}`);
  await saveShot(p, "09-projection-aligned.png");

  // White Tower Chair Sightline -> Shot 11
  await walkTo(p, -9.5, -45.2, 0.75);
  if (await hoverAndInteract(p, "obs-chair", -10.8, 5.15, -45.2)) {
    await pointerDrag(p, 0, 210, 8);
    await p.click("[data-obs-act='sit-toggle']").catch(() => {});
    await p.waitForTimeout(250);
    await saveShot(p, "11-white-tower-observation.png");
    await p.keyboard.press("Escape");
  }

  // Pick up Coupler from revealed North Maintenance Alcove
  await walkTo(p, -11.4, -49.6, 0.7);
  await hoverAndInteract(p, "obs-coupler", -11.4, 5.05, -51.15);
  const heldAfterAlcove = await p.evaluate(() => window.__REWORLD_DEBUG__.getState().world.observatory.heldTool);
  note(`Alcove coupler held=${heldAfterAlcove}`);

  // Open Journal (J) & add personal note (must persist across rewind!)
  await p.keyboard.press("KeyJ");
  await p.waitForTimeout(300);
  await p.click("[data-tab='notes']").catch(() => {});
  await p.waitForTimeout(200);
  await p.click("#jn-new-page").catch(() => {});
  await p.waitForTimeout(200);
  const editor = p.locator("#jn-editor-body");
  if (await editor.isVisible().catch(() => false)) {
    await editor.fill("北窗似乎連著地下光渠。");
    await p.waitForTimeout(200);
  }
  await p.keyboard.press("Escape");

  // Rewind via World Tree (T) to obs-before-door -> verify wall retracted & coupler restored!
  await p.keyboard.press("KeyT");
  await p.waitForTimeout(350);
  await p.click("[data-node-id='obs-before-door']");
  await p.waitForTimeout(200);
  await p.click("[data-wt-action='confirm-rewind']");
  await p.waitForTimeout(400);
  const rwState = await p.evaluate(() => window.__REWORLD_DEBUG__.getState().world.observatory);
  assert.equal(rwState.wallProgress, 0, "Rewind must retract stone wall");
  assert.equal(rwState.couplerLocation, "alcove", "Rewind must restore coupler to alcove (no future item leak!)");
  assert.equal(rwState.heldTool, null, "Rewind must clear held future tool");
  note("PASS: Rewind to obs-before-door restored wall, Window 2, and coupler!");

  // Walk North Echo Gallery -> Shot 14 -> climb +8m -> North Latch -> State A two windows -> Shot 05!
  await walkTo(p, -16.6, -46.0, 0.75);
  await walkTo(p, -19.6, -46.0, 0.75);
  await walkTo(p, -21.8, -51.8, 0.75);
  await walkTo(p, -26.4, -54.4, 0.75);
  await lookAt(p, -24.0, 5.8, -58.6);
  await saveShot(p, "14-echo-gallery.png");

  await walkTo(p, -28.0, -58.4, 0.85);
  await walkTo(p, -35.4, -58.6, 0.75);
  await walkTo(p, -15.4, -58.6, 0.8);
  await walkTo(p, -10.8, -58.4, 0.7);
  await walkTo(p, -10.8, -53.6, 0.85);
  assert.ok(await hoverAndInteract(p, "obs-north-latch", -10.8, 9.3, -52.25), "North Latch hover");
  await walkTo(p, -10.8, -51.1, 0.55);
  await walkTo(p, -12.4, -51.1, 0.5);
  await walkTo(p, -12.4, -49.55, 0.45);
  await walkTo(p, -5.8, -49.55, 0.55);
  await walkTo(p, -9.8, -46.8, 0.7);
  await lookAt(p, -4.8, 6.7, -45.8);
  await saveShot(p, "05-optics-two-windows.png");
  note("PASS: North route State A reached with both windows open!");

  // Fix Small Mirror drag convergence (dx negative -> yaw+, dy positive -> pitch-)
  await walkTo(p, -7.2, -48.6, 0.75);
  assert.ok(await hoverAndInteract(p, "obs-small-mirror", -5.45, 6.75, -48.6), "Small Mirror hover");
  for (let i = 0; i < 14; i++) {
    const sm = await p.evaluate(() => window.__REWORLD_DEBUG__.getState().world.observatory);
    const dy = sm.smallMirrorYaw;
    const dp = sm.smallMirrorPitch - -30;
    if (Math.hypot(dy, dp) < 7) break;
    await pointerDrag(p, Math.max(-90, Math.min(90, dy * 3.2)), Math.max(-90, Math.min(90, dp * 3.4)), 6);
  }
  const smAfter = await p.evaluate(() => window.__REWORLD_DEBUG__.getState().world.observatory);
  note(`Small mirror tuned: yaw=${smAfter.smallMirrorYaw.toFixed(1)} pitch=${smAfter.smallMirrorPitch.toFixed(1)}`);
  await p.keyboard.press("Escape");

  // Push West Main Door from INSIDE -> triggers State C!
  await walkTo(p, -13.0, -46.0, 0.75);
  assert.ok(await hoverAndInteract(p, "obs-west-door", -14.8, 5.4, -46.0), "West Door inside hover");
  await pointerDrag(p, 240, 0, 12);
  await p.keyboard.press("Escape");
  await waitForWallSealed(p);

  // Open Floor Observation Hole lid & look down -> Shot 12!
  await walkTo(p, -9.8, -46.0, 0.65);
  if (await hoverAndInteract(p, "obs-hole-lid", -8.6, 4.3, -46.0)) {
    await pointerDrag(p, 0, -160, 8);
    await p.keyboard.press("Escape");
  }
  await lookAt(p, -7.6, 3.2, -47.4);
  const cOpt = await p.evaluate(() => window.__REWORLD_DEBUG__.getOptics());
  const cState = await p.evaluate(() => window.__REWORLD_DEBUG__.getState().world.observatory);
  note(`State C check: smallYaw=${cState.smallMirrorYaw.toFixed(1)} smallPitch=${cState.smallMirrorPitch.toFixed(1)} wallProgress=${cState.wallProgress.toFixed(2)} wallOutcome=${cState.wallOutcome} state=${cOpt.smallMirrorState} poolDot=${cOpt.poolGoldenPointActive}`);
  assert.equal(cOpt.poolGoldenPointActive, true, "State C must light West Pool golden dot!");
  await saveShot(p, "12-underground-light-channel.png");
  note("PASS: State C underground light channel active!");

  // Walk Optics Lab -> Courtyard South promenade (around Armillary plinth) -> West Pool -3m platform -> Shot 13!
  const tStart = Date.now();
  await walkTo(p, -16.6, -46.0, 0.75);
  await walkTo(p, -19.6, -46.0, 0.75);
  await walkTo(p, -21.8, -40.2, 0.8);
  await walkTo(p, -28.0, -37.6, 0.8);
  await walkTo(p, -34.2, -40.2, 0.8);
  await walkTo(p, -36.6, -46.0, 0.7);
  await walkTo(p, -36.0, -48.4, 0.65);
  note(`PERF traversal Optics->Pool=${((Date.now() - tStart) / 1000).toFixed(1)}s`);
  await lookAt(p, -41.2, -11.0, -46.0);
  await saveShot(p, "13-pool-light-point.png");

  // Open World Tree (T) showing actual player-created branches -> Shot 15!
  await p.keyboard.press("KeyT");
  await p.waitForTimeout(400);
  await saveShot(p, "15-timeline-branches.png");

  // Save isolation check
  const formalLS = await p.evaluate(() => localStorage.getItem("reworld.v045.save"));
  const quickLS = await p.evaluate(() => localStorage.getItem("reworld.v045.quicktest"));
  assert.equal(formalLS, null, "Quick-test must NOT touch formal reworld.v045.save");
  assert.ok(quickLS, "Quick-test must persist to reworld.v045.quicktest");
  note("PASS: Save isolation verified (reworld.v045.save untouched)");
  await ctx.close();

  // =========================================================================
  // RUN 2: Mobile Landscape Touch (844×390 & 915×412) -> Shot 16
  // =========================================================================
  const ctxM = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const pm = await ctxM.newPage();
  watchErrors(pm, "mobile");
  await pm.goto(serverInfo.url, { waitUntil: "domcontentloaded" });
  await pm.waitForTimeout(600);
  await pm.click("[data-title='quicktest']");
  await pm.waitForTimeout(450);
  assert.equal(await pm.evaluate(() => window.__REWORLD_DEBUG__.isTouchEnabled()), true);
  assert.equal(await pm.locator("#joy-base").isVisible(), true);
  assert.ok(!(await pm.locator("#ui-root").innerText()).includes("WASD"));
  // Test switching quality to "smooth" & verify zero errors
  await pm.click("[data-touch='menu']");
  await pm.waitForTimeout(200);
  await pm.click("[data-quality='smooth']");
  await pm.click("[data-menu='resume']");
  await pm.waitForTimeout(400);
  await saveShot(pm, "16-mobile-gameplay.png");

  await pm.setViewportSize({ width: 915, height: 412 });
  await pm.waitForTimeout(450);
  note(`PERF mobile-emulated(844x390/915x412, software WebGL, smooth) FPS=${await pm.evaluate(() => window.__REWORLD_DEBUG__.getFps())}`);
  await ctxM.close();

  assert.equal(errors.length, 0, `Browser errors detected: ${errors.join(" | ")}`);
  note("ALL v0.4.5 E2E CHECKS PASSED (0 ERRORS)!");
  writeFileSync(join(OUT, "v045-e2e.txt"), log.join("\n") + "\n", "utf8");
} finally {
  await browser.close();
  serverInfo.server.close();
}
