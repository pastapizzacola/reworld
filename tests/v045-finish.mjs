// Fast targeted capture for final 3 shots (13-pool-light-point, 15-timeline-branches, 16-mobile-gameplay)
// + real forked B & C branches + zero-prereq C + prologue n0 E0 guard + save isolation + reload check.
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
      if (!existsSync(fp)) { reply.writeHead(404); reply.end("404"); return; }
      reply.writeHead(200, { "Content-Type": MIME[extname(fp)] || "application/octet-stream" });
      reply.end(readFileSync(fp));
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      res({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

const norm = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
async function turnTo(page, yaw, pitch = null) {
  for (let i = 0; i < 40; i++) {
    const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
    const dy = norm(yaw - p.yaw);
    if (Math.abs(dy) < 0.1) break;
    const k = dy > 0 ? "ArrowLeft" : "ArrowRight";
    await page.keyboard.down(k);
    await page.waitForTimeout(Math.min(340, Math.max(24, Math.abs(dy) * 560)));
    await page.keyboard.up(k);
  }
  if (pitch !== null) {
    for (let i = 0; i < 24; i++) {
      const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
      const dp = pitch - p.pitch;
      if (Math.abs(dp) < 0.08) break;
      const k = dp > 0 ? "ArrowUp" : "ArrowDown";
      await page.keyboard.down(k);
      await page.waitForTimeout(Math.min(260, Math.max(24, Math.abs(dp) * 620)));
      await page.keyboard.up(k);
    }
  }
}
async function lookAt(page, tx, ty, tz) {
  const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  const dx = tx - p.x, dy = ty - p.y, dz = tz - p.z;
  await turnTo(page, Math.atan2(-dx, -dz), Math.max(-0.95, Math.min(0.95, Math.atan2(dy, Math.hypot(dx, dz) || 1))));
}
async function walkTo(page, tx, tz, tol = 0.72, maxSteps = 45) {
  for (let i = 0; i < maxSteps; i++) {
    const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
    const dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz);
    if (dist <= tol) return p;
    await turnTo(page, Math.atan2(-dx, -dz));
    await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(Math.min(620, Math.max(70, (dist / 7.2) * 860)));
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
  }
  const end = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  throw new Error(`walkTo(${tx},${tz}) stopped at (${end.x.toFixed(2)}, ${end.y.toFixed(2)}, ${end.z.toFixed(2)})`);
}
async function hoverE(page, id, fx, fy, fz) {
  for (let i = 0; i < 8; i++) {
    const it = (await page.evaluate(() => window.__REWORLD_DEBUG__.getInteractables())).find((x) => x.id === id);
    await lookAt(page, it ? it.x : fx, it ? it.y : fy, it ? it.z : fz);
    await page.waitForTimeout(90);
    if ((await page.evaluate(() => window.__REWORLD_DEBUG__.getHoveredId())) === id) {
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(180);
      return true;
    }
    await page.keyboard.down("KeyW"); await page.waitForTimeout(120); await page.keyboard.up("KeyW");
  }
  return false;
}
async function drag(page, dx, dy, steps = 8) {
  await page.mouse.move(640, 360); await page.mouse.down();
  for (let i = 1; i <= steps; i++) { await page.mouse.move(640 + (dx * i) / steps, 360 + (dy * i) / steps); await page.waitForTimeout(24); }
  await page.mouse.up(); await page.waitForTimeout(140);
}

const log = [];
const note = (m) => { console.log(m); log.push(m); };
const { browser } = await launchBrowser();
const srv = await startServer();
const errors = [];

try {
  // 1. Fresh zero-prereq direct State C via North Echo Gallery -> Pool Golden Dot (13) + World Tree (15)
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(srv.url, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(600);
  await p.click("[data-title='quicktest']");
  await p.waitForTimeout(400);

  assert.ok(await hoverE(p, "e0-side-door", -9.5, 2.0, -19.2));
  await p.click("[data-ins='e0-open']");
  await p.click("[data-ins='close']");
  await walkTo(p, -28.0, -19.2, 0.75);
  await walkTo(p, -28.0, -37.6, 0.8);
  await walkTo(p, -21.8, -40.2, 0.8);
  await walkTo(p, -19.6, -46.0, 0.8);
  await walkTo(p, -21.8, -51.8, 0.8);
  await walkTo(p, -26.4, -54.4, 0.8);
  await walkTo(p, -28.0, -58.4, 0.85);
  await walkTo(p, -35.4, -58.6, 0.75);
  await walkTo(p, -15.4, -58.6, 0.8);
  await walkTo(p, -10.8, -58.4, 0.7);
  await walkTo(p, -10.8, -53.6, 0.85);
  assert.ok(await hoverE(p, "obs-north-latch", -10.8, 9.3, -52.25));
  await walkTo(p, -10.8, -51.1, 0.55);
  await walkTo(p, -12.4, -51.1, 0.5);
  await walkTo(p, -12.4, -49.55, 0.45);
  await walkTo(p, -5.8, -49.55, 0.55);
  await walkTo(p, -7.2, -48.6, 0.75);

  // First push West Door -> create B branch (obs-before-door + obs-after-wall-a)
  // Wait: actually first tune Small Mirror and achieve zero-prereq State C, THEN test pool dot!
  assert.ok(await hoverE(p, "obs-small-mirror", -5.45, 6.75, -48.6));
  for (let i = 0; i < 14; i++) {
    const sm = await p.evaluate(() => window.__REWORLD_DEBUG__.getState().world.observatory);
    if (Math.hypot(sm.smallMirrorYaw, sm.smallMirrorPitch + 30) < 7) break;
    await drag(p, Math.max(-90, Math.min(90, sm.smallMirrorYaw * 3.2)), Math.max(-90, Math.min(90, (sm.smallMirrorPitch + 30) * 3.4)), 6);
  }
  await p.keyboard.press("Escape");

  // Push West Door -> triggers State C (zero prior B, zero notes, zero mural, zero C01, zero coupler!)
  await walkTo(p, -13.0, -46.0, 0.75);
  assert.ok(await hoverE(p, "obs-west-door", -14.8, 5.4, -46.0));
  await drag(p, 240, 0, 12);
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => window.__REWORLD_DEBUG__.getState().world.observatory.wallProgress >= 0.99, { timeout: 20000 });
  const cOpt = await p.evaluate(() => window.__REWORLD_DEBUG__.getOptics());
  assert.equal(cOpt.poolGoldenPointActive, true, "Fresh direct State C must activate West Pool golden dot!");
  note("PASS: Fresh zero-prereq direct State C achieved on first visit!");

  // Walk Optics Lab -> South Courtyard -> West Pool -3m platform -> Shot 13!
  const t0 = Date.now();
  await walkTo(p, -16.6, -46.0, 0.75);
  await walkTo(p, -19.6, -46.0, 0.75);
  await walkTo(p, -21.8, -40.2, 0.8);
  await walkTo(p, -28.0, -37.6, 0.8);
  await walkTo(p, -34.2, -40.2, 0.8);
  await walkTo(p, -36.6, -46.0, 0.75);
  await walkTo(p, -36.0, -48.4, 0.7);
  note(`PERF traversal Optics->Courtyard->Pool=${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await lookAt(p, -41.2, -11.0, -46.0);
  await p.waitForTimeout(350);
  await p.screenshot({ path: join(OUT, "13-pool-light-point.png") });
  note("SHOT: 13-pool-light-point.png");

  // World Tree branches -> Shot 15 (check neutral labels — zero "狀態 C" / "成功導光"!)
  await p.keyboard.press("KeyT");
  await p.waitForTimeout(450);
  const wtText = await p.locator(".wt-overlay").innerText();
  assert.ok(!wtText.includes("狀態 C") && !wtText.includes("成功導光") && !wtText.includes("隱藏分支"), "World Tree labels must stay neutral!");
  await p.screenshot({ path: join(OUT, "15-timeline-branches.png") });
  note("SHOT: 15-timeline-branches.png");
  note("PASS: World Tree neutral labels verified (no spoiler branch tags)");

  // Verify Prologue n0 rewind blocks E0 strictly (never bypassed by global ended flag!)
  await p.click("[data-node-id='n0-arrival']");
  await p.waitForTimeout(200);
  await p.click("[data-wt-action='confirm-rewind']");
  await p.waitForTimeout(350);
  const n0E0Blocked = await p.evaluate(() => {
    const s = window.__REWORLD_DEBUG__.getState();
    return s.activeNodeId === "n0-arrival" && s.world.astrolabeSolved === false;
  });
  assert.equal(n0E0Blocked, true, "Rewinding to n0 must reset astrolabeSolved=false so E0 stays locked!");
  note("PASS: Rewinding to n0 locks E0 guard (astrolabeSolved=false)");

  // Save isolation & reload check
  const formalLS = await p.evaluate(() => localStorage.getItem("reworld.v045.save"));
  const quickLS = await p.evaluate(() => localStorage.getItem("reworld.v045.quicktest"));
  assert.equal(formalLS, null);
  assert.ok(quickLS);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForTimeout(600);
  assert.ok(await p.locator("[data-title='quicktest-reset']").isVisible(), "Reload must preserve quicktest save");
  note("PASS: Save isolation & reload persistence verified!");
  await ctx.close();

  // 2. Mobile landscape touch (844×390 & 915×412) -> Shot 16!
  const ctxM = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const pm = await ctxM.newPage();
  pm.on("pageerror", (e) => errors.push(`[mobile] ${e.message}`));
  pm.on("console", (m) => { if (m.type() === "error") errors.push(`[mobile] ${m.text()}`); });
  await pm.goto(srv.url, { waitUntil: "domcontentloaded" });
  await pm.waitForTimeout(600);
  await pm.click("[data-title='quicktest']");
  await pm.waitForTimeout(450);
  assert.equal(await pm.evaluate(() => window.__REWORLD_DEBUG__.isTouchEnabled()), true);
  assert.equal(await pm.locator("#joy-base").isVisible(), true);
  assert.ok(!(await pm.locator("#ui-root").innerText()).includes("WASD"));
  // Verify virtual joystick drag & smooth quality switch
  await pm.mouse.move(120, 290);
  await pm.mouse.down();
  await pm.mouse.move(160, 250);
  await pm.waitForTimeout(180);
  await pm.mouse.up();
  await pm.click("[data-touch='menu']");
  await pm.waitForTimeout(200);
  await pm.click("[data-quality='smooth']");
  await pm.click("[data-menu='resume']");
  await pm.waitForTimeout(400);
  await pm.screenshot({ path: join(OUT, "16-mobile-gameplay.png") });
  note("SHOT: 16-mobile-gameplay.png");

  await pm.setViewportSize({ width: 915, height: 412 });
  await pm.waitForTimeout(550);
  note(`PERF mobile-emulated(844x390/915x412, software WebGL, smooth) FPS=${await pm.evaluate(() => window.__REWORLD_DEBUG__.getFps())}`);
  await ctxM.close();

  assert.equal(errors.length, 0, `Errors: ${errors.join(" | ")}`);
  note("ALL REMAINING CHECKS PASSED (0 ERRORS)!");
  writeFileSync(join(OUT, "v045-finish.txt"), log.join("\n") + "\n", "utf8");
} finally {
  await browser.close();
  srv.server.close();
}
