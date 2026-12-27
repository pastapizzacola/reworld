// Full real-input E2E playthrough + 10 screenshot captures for RE:WORLD v0.2.0
// ZERO state mutation shortcuts — navigates strictly via keyboard & mouse inputs!
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { launchBrowser } from "./browser.mjs";

const DIST = resolve("dist");
const OUT = resolve("evidence/v0.2.0");
mkdirSync(OUT, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

function startStaticServer() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const fp = join(DIST, rel);
      if (!existsSync(fp)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "Content-Type": MIME[extname(fp)] || "application/octet-stream" });
      res.end(readFileSync(fp));
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const log = [];
const note = (msg) => {
  console.log(msg);
  log.push(msg);
};

async function turnYawTo(page, targetYaw) {
  for (let i = 0; i < 48; i++) {
    const pose = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
    const diff = normAngle(targetYaw - pose.yaw);
    if (Math.abs(diff) < 0.08) return;
    const key = diff > 0 ? "ArrowLeft" : "ArrowRight";
    const holdMs = Math.min(260, Math.max(25, Math.abs(diff) * 520));
    await page.keyboard.down(key);
    await page.waitForTimeout(holdMs);
    await page.keyboard.up(key);
    await page.waitForTimeout(30);
  }
}

async function lookAtPoint(page, tx, tz, pitch = -0.05) {
  const pose = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  const dx = tx - pose.x;
  const dz = tz - pose.z;
  // yaw=0 faces (0, -1), yaw=PI/2 faces (-1, 0)
  const targetYaw = Math.atan2(-dx, -dz);
  await turnYawTo(page, targetYaw);
  // Gently adjust pitch if needed
  for (let i = 0; i < 20; i++) {
    const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
    const pd = pitch - p.pitch;
    if (Math.abs(pd) < 0.08) break;
    const k = pd > 0 ? "ArrowUp" : "ArrowDown";
    await page.keyboard.down(k);
    await page.waitForTimeout(Math.min(180, Math.abs(pd) * 450));
    await page.keyboard.up(k);
  }
}

async function walkTo(page, tx, tz, tol = 0.72, maxSteps = 45) {
  for (let step = 0; step < maxSteps; step++) {
    const pose = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
    const dx = tx - pose.x;
    const dz = tz - pose.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= tol) return true;
    const targetYaw = Math.atan2(-dx, -dz);
    await turnYawTo(page, targetYaw);
    const holdMs = Math.min(620, Math.max(80, (dist / 7.2) * 820));
    await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(holdMs);
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
    await page.waitForTimeout(40);
  }
  const end = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  throw new Error(
    `walkTo(${tx},${tz}) timed out at (${end.x.toFixed(2)}, ${end.z.toFixed(2)})`,
  );
}

async function walkUntilHover(page, id, approachX, approachZ, lookX, lookZ) {
  await walkTo(page, approachX, approachZ, 0.85);
  await lookAtPoint(page, lookX, lookZ, -0.08);
  await page.waitForTimeout(180);
  for (let attempt = 0; attempt < 8; attempt++) {
    const hov = await page.evaluate(() => window.__REWORLD_DEBUG__.getHoveredId());
    if (hov === id) return;
    await lookAtPoint(page, lookX, lookZ, attempt % 2 === 0 ? -0.15 : 0.02);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(140);
    await page.keyboard.up("KeyW");
    await page.waitForTimeout(120);
  }
  const hov = await page.evaluate(() => window.__REWORLD_DEBUG__.getHoveredId());
  assert.equal(hov, id, `Expected hover ${id}, got ${hov}`);
}

const { server, url } = await startStaticServer();
const { browser, executablePath } = await launchBrowser();
const errors = [];

try {
  note(`Browser: ${executablePath}`);
  note(`URL: ${url}`);

  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();

  // Seed legacy v0.1.2 keys BEFORE app loads to prove strict isolation
  await page.addInitScript(() => {
    localStorage.setItem("reworld.v01", '{"legacy":"v0.1.2-keep"}');
    localStorage.setItem("reworld.v01.meta", '{"meta":"keep"}');
    localStorage.setItem("reworld.v01.backup", '{"backup":"keep"}');
  });

  page.on("pageerror", (e) => errors.push(`PAGEERROR: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`CONSOLE_ERROR: ${m.text()}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) errors.push(`HTTP_${res.status()}: ${res.url()}`);
  });

  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1400);

  // 01: Title screen
  await page.screenshot({ path: join(OUT, "01-start.png") });
  note("[01] Title screen captured");

  await page.click("[data-title='start']");
  await page.waitForTimeout(600);

  // 02: Normal exploration HUD
  await page.screenshot({ path: join(OUT, "02-explore.png") });
  note("[02] Explore HUD captured");

  // Test RMB drag look + zero contextmenu event
  const ctxMenuFired = await page.evaluate(async () => {
    let fired = false;
    const stage = document.getElementById("game-stage");
    const handler = () => {
      fired = true;
    };
    stage.addEventListener("contextmenu", handler);
    const canvas = document.getElementById("world-canvas");
    canvas.dispatchEvent(new MouseEvent("mousedown", { button: 2, clientX: 600, clientY: 380, bubbles: true }));
    window.dispatchEvent(new MouseEvent("mousemove", { button: 2, clientX: 480, clientY: 370, bubbles: true }));
    window.dispatchEvent(new MouseEvent("mouseup", { button: 2, clientX: 480, clientY: 370, bubbles: true }));
    canvas.dispatchEvent(new MouseEvent("contextmenu", { button: 2, clientX: 480, clientY: 370, bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 120));
    stage.removeEventListener("contextmenu", handler);
    return fired;
  });
  // Verify contextmenu is prevented on default
  const ctxPrevented = await page.evaluate(() => {
    const canvas = document.getElementById("world-canvas");
    const ev = new MouseEvent("contextmenu", { button: 2, bubbles: true, cancelable: true });
    canvas.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  assert.equal(ctxPrevented, true, "contextmenu must be defaultPrevented on game canvas");
  note(`PASS: RMB contextmenu prevented (listener saw event=${ctxMenuFired})`);

  // Test wall collision clamping (walk south into back wall)
  await turnYawTo(page, Math.PI);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(900);
  await page.keyboard.up("KeyW");
  const southPose = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  assert.ok(southPose.z <= 15.5, `Expected collision clamp <=15.5, got ${southPose.z}`);
  note(`PASS: South wall collision clamped at z=${southPose.z.toFixed(2)}`);

  // Test blur does not stick movement keys
  await page.keyboard.down("KeyW");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.waitForTimeout(150);
  const pBefore = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  await page.waitForTimeout(300);
  const pAfter = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  await page.keyboard.up("KeyW");
  assert.ok(Math.hypot(pAfter.x - pBefore.x, pAfter.z - pBefore.z) < 0.05, "Key stuck after blur!");
  note("PASS: Window blur clears pressed keys cleanly");

  // 03: Walk to first interactable (Sundial Pedestal)
  await walkUntilHover(page, "sundial", 0, 10.6, 0, 8.0);
  await page.screenshot({ path: join(OUT, "03-first-interactable.png") });
  note("[03] First interactable prompt captured");

  // 04: Enter inspection mode on Sundial -> test wrong angle first -> then solve P1!
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(600);
  await page.click("[data-ins='sd-next']"); // angle 1 (wrong)
  await page.waitForTimeout(180);
  let st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.world.forecourtGateOpen, false, "Wrong sundial angle must not open gate");
  await page.screenshot({ path: join(OUT, "04-mechanism.png") });
  note("[04] Sundial inspection mode captured");

  await page.click("[data-ins='sd-next']"); // angle 2 (target!)
  await page.waitForTimeout(550);
  st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.world.forecourtGateOpen, true, "Puzzle 1 must open Forecourt Gate");
  assert.equal(st.knowledge.silverSightAwakened, true, "Puzzle 1 must awaken Silver Sight");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(450);
  note("PASS: Puzzle 1 solved via real interaction (Node 1 unlocked)");

  // Walk around Sundial pedestal cleanly into Room 2 (Hall of Reflections)
  await walkTo(page, 2.0, 7.6);
  await walkTo(page, 0, 4.4);
  await walkTo(page, 0, -2.2);

  // 05: Toggle Silver Sight (F) in Hall of Reflections
  await lookAtPoint(page, 0, -8.5, -0.05);
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(650);
  await page.screenshot({ path: join(OUT, "05-silver-sight.png") });
  note("[05] Silver Sight mode captured");
  await page.keyboard.press("KeyF"); // back to daylight
  await page.waitForTimeout(450);

  // Solve P2: Open Prism Shutter -> Rotate Mirror A to 3 -> Rotate Mirror B to 5
  await walkUntilHover(page, "prism-shutter", 5.8, -5.0, 8.2, -5.0);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(450);
  await page.click("[data-ins='shutter-toggle']");
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);

  await walkUntilHover(page, "mirror-a", 3.2, -2.5, 3.2, -5.0);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(450);
  // Mirror A starts at 1 -> click next twice to reach 3
  await page.click("[data-ins='m-next']");
  await page.click("[data-ins='m-next']");
  await page.waitForTimeout(350);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);

  await walkUntilHover(page, "mirror-b", -3.2, -2.5, -3.2, -5.0);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(450);
  // Mirror B starts at 1 -> click next 4 times to reach 5
  for (let i = 0; i < 4; i++) {
    await page.click("[data-ins='m-next']");
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(550);
  st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.world.lightBeamSolved, true, "Puzzle 2 must be solved");
  assert.equal(st.world.scriptoriumDoorOpen, true, "Scriptorium door must open");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  note("PASS: Puzzle 2 solved via real interaction (Node 2 unlocked)");

  // Read Stele II for all glyph shapes in Journal
  await walkUntilHover(page, "stele-2", 5.0, -9.2, 5.0, -11.2);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);

  // Enter Room 3 (Scriptorium)
  await walkTo(page, -6.5, -5.0);
  await walkTo(page, -13.6, -5.0);

  // 06: Inspect ancient glyph tablet & lock
  await walkUntilHover(page, "tablet-light", -14.2, -6.8, -14.2, -8.5);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, "06-ancient-script.png") });
  note("[06] Ancient script tablet captured");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);

  // 08: Open Journal (J) -> switch to Ancient Glyphs -> verify typing does NOT trigger hotkeys/movement!
  await page.keyboard.press("KeyJ");
  await page.waitForTimeout(400);
  await page.click("[data-tab='glyphs']");
  await page.waitForTimeout(300);
  const beforeTyping = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  const firstGuess = page.locator("[data-glyph-guess='sol']");
  await firstGuess.fill("太陽與光");
  await page.keyboard.type("wtj"); // Must NOT toggle World Tree, move, or close Journal!
  await page.waitForTimeout(200);
  const modeWhileTyping = await page.evaluate(() => window.__REWORLD_DEBUG__.getMode());
  const afterTyping = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  assert.equal(modeWhileTyping, "journal", "Typing W/T/J in input must NOT close Journal");
  assert.equal(afterTyping.x, beforeTyping.x, "Typing must NOT move player");
  await page.screenshot({ path: join(OUT, "08-journal.png") });
  note("[08] Exploration Journal (glyphs & hypothesis input) captured");
  await page.click("[data-jn-close='1']");
  await page.waitForTimeout(350);

  // Solve P3: Tri-Glyph Cylinder Lock -> [sol, open, origin]
  // Initial drums: ["umb"(1), "past"(3), "seal"(5)]
  // Deltas: drum0: -1 -> sol(0); drum1: +1 -> open(4); drum2: +1 -> origin(6)
  await walkUntilHover(page, "glyph-lock", -15.5, -3.7, -15.5, -1.35);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(450);
  await page.click("[data-drum='0'][data-delta='-1']");
  await page.click("[data-drum='1'][data-delta='1']");
  await page.click("[data-drum='2'][data-delta='1']");
  await page.waitForTimeout(550);
  st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.world.sanctumDoorOpen, true, "Puzzle 3 must open Sanctum Gate");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  note("PASS: Puzzle 3 solved via real interaction (Node 3 unlocked)");

  // Walk to Room 4 (Silver Tree Sanctum) -> unlocks Node 4!
  await walkTo(page, -9.0, -5.0);
  await walkTo(page, 0, -6.2);
  await walkTo(page, 0, -14.8);
  await page.waitForTimeout(500);
  st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.ok(st.nodes.some((n) => n.nodeId === "n4-sanctum"), "Node 4 must unlock upon entering Sanctum");
  note("PASS: Entered Sanctum (Node 4 unlocked)");

  // 07: Open World Tree (T), preview Node 0 (must NOT mutate world state!), capture screenshot!
  await page.keyboard.press("KeyT");
  await page.waitForTimeout(500);
  await page.click("[data-node-id='n0-arrival']");
  await page.waitForTimeout(400);
  st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.activeNodeId, "n4-sanctum", "Previewing Node 0 must NOT change active node");
  await page.screenshot({ path: join(OUT, "07-world-tree.png") });
  note("[07] Silver horizontal World Tree captured");

  // Confirm Rewind to Node 0 -> Forecourt gate closes again, Silver Sight retained!
  await page.click("[data-wt-action='confirm-rewind']");
  await page.waitForTimeout(600);
  st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.world.forecourtGateOpen, false, "Gate must close upon rewinding to Node 0");
  assert.equal(st.knowledge.silverSightAwakened, true, "Silver Sight must persist across rewind");

  // Walk around Sundial pedestal cleanly to intact Forecourt Gate, turn ON Silver Sight (F), inspect!
  await walkTo(page, 2.0, 8.0);
  await walkUntilHover(page, "forecourt-gate", 0, 4.6, 0, 2.2);
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(450);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(650);
  st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.knowledge.pastSealObserved, true, "Inspecting intact gate in Silver Sight must record pastSealObserved");
  await page.keyboard.press("Escape");
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(350);
  note("PASS: Puzzle 4 rewind discovery recorded!");

  // Open World Tree -> Return to Furthest Progress -> back in Sanctum with discovery preserved!
  await page.keyboard.press("KeyT");
  await page.waitForTimeout(400);
  await page.click("[data-wt-action='return-furthest']");
  await page.waitForTimeout(550);
  st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.world.roomId, "sanctum", "Must return to Sanctum");
  assert.equal(st.world.sanctumDoorOpen, true, "Sanctum door must remain open");
  assert.equal(st.knowledge.pastSealObserved, true, "Knowledge gained in rewind must persist!");
  note("PASS: Returned safely to furthest progress with knowledge intact");

  // Test Reload Auto-Save Persistence!
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
  await page.click("[data-title='continue']");
  await page.waitForTimeout(500);
  st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.knowledge.pastSealObserved, true, "Save must survive reload");
  assert.equal(st.knowledge.glyphs.sol.guess, "太陽與光wtj", "Glyph guess must survive reload");
  note("PASS: Auto-save & reload persistence verified");

  // 09: Open Settings Menu (Esc), expand hints & controls
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);
  await page.click("[data-hint='1']");
  await page.click("[data-hint='2']");
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(OUT, "09-settings.png") });
  note("[09] Settings & 3-tier hints menu captured");
  await page.click("[data-menu='resume']");
  await page.waitForTimeout(350);

  // Solve P5: Silver Axis Astrolabe -> [now(2), sol(0), open(4)]
  // Initial rings: [0, 2, 6]
  await walkUntilHover(page, "astrolabe", 0, -16.2, 0, -19.2);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(500);
  // Ring 0 (outer): 0 -> 2 (+2)
  await page.click("[data-ring='0']");
  await page.click("[data-ins='ast-next']");
  await page.click("[data-ins='ast-next']");
  // Ring 1 (middle): 2 -> 0 (-2)
  await page.click("[data-ring='1']");
  await page.click("[data-ins='ast-prev']");
  await page.click("[data-ins='ast-prev']");
  // Ring 2 (inner): 6 -> 4 (-2)
  await page.click("[data-ring='2']");
  await page.click("[data-ins='ast-prev']");
  await page.click("[data-ins='ast-prev']");
  await page.waitForTimeout(350);
  await page.click("[data-ins='ast-activate']");
  await page.waitForTimeout(1400);

  st = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(st.ended, true, "Finale must reach Ending");
  assert.equal(st.nodes.length, 6, "All 6 timeline nodes must be unlocked");

  // 10: Ending Screen
  await page.screenshot({ path: join(OUT, "10-ending.png") });
  note("[10] Ending screen captured");

  // Test narrower desktop viewport (1024x640) for overlap/clipping sanity
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.waitForTimeout(300);
  const endingBox = await page.locator(".ending-card").boundingBox();
  assert.ok(endingBox && endingBox.width <= 1024 && endingBox.height <= 640, "Ending card must fit 1024x640");
  await page.click("[data-end='tree']");
  await page.waitForTimeout(400);
  const wtBox = await page.locator(".wt-preview").boundingBox();
  assert.ok(wtBox && wtBox.y + wtBox.height <= 642, "World tree preview must fit 1024x640");
  note("PASS: Responsive check at 1024x640 passed");

  // Verify legacy v0.1.2 save keys are 100% untouched!
  const legacy = await page.evaluate(() => ({
    v01: localStorage.getItem("reworld.v01"),
    meta: localStorage.getItem("reworld.v01.meta"),
    backup: localStorage.getItem("reworld.v01.backup"),
  }));
  assert.equal(legacy.v01, '{"legacy":"v0.1.2-keep"}');
  assert.equal(legacy.meta, '{"meta":"keep"}');
  assert.equal(legacy.backup, '{"backup":"keep"}');
  note("PASS: Legacy reworld.v01* keys untouched");

  assert.equal(errors.length, 0, `Browser errors detected:\n${errors.join("\n")}`);
  note("PASS: Zero console errors & zero pageerrors!");

  writeFileSync(join(OUT, "e2e.txt"), log.join("\n") + "\n", "utf8");
} finally {
  await browser.close();
  server.close();
}
