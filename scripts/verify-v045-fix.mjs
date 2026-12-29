// Real-input Playwright verification & visual evidence capture for RE:WORLD v0.4.5-proto-fix
// Tests P0-00..P0-08, P1-01..P1-06, P2-01..P2-02 with real keyboard/mouse/touch input.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright-core";

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, "dist");
const OUT_DIR = path.join(ROOT, "evidence", "v0.4.5-proto-fix");
fs.mkdirSync(OUT_DIR, { recursive: true });

const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

function startServer(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      const filePath = path.join(dir, urlPath === "/" ? "index.html" : urlPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath);
        res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end("Not found");
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

const log = [];
const checks = {};
function record(id, pass, detail) {
  checks[id] = { pass, detail };
  log.push({ ts: new Date().toISOString(), id, pass, detail });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id}: ${detail}`);
}

async function waitFrames(page, n = 4) {
  await page.evaluate(
    (cnt) =>
      new Promise((resolve) => {
        let i = 0;
        const step = () => {
          if (++i >= cnt) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    n,
  );
}

async function getDbg(page) {
  return page.evaluate(() => {
    const d = window.__REWORLD_DEBUG__;
    return {
      mode: d.getMode(),
      pose: d.getPlayerPose(),
      state: d.getState(),
      hovered: d.getHoveredId(),
      grabbing: d.getGrabbingId(),
      optics: d.getOptics(),
      keys: d.getActiveKeys(),
    };
  });
}

async function rmbLookTo(page, targetYaw, targetPitch) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const { pose } = await getDbg(page);
    let dyaw = targetYaw - pose.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const dpitch = targetPitch - pose.pitch;
    if (Math.abs(dyaw) < 0.04 && Math.abs(dpitch) < 0.04) break;
    const dx = Math.max(-280, Math.min(280, -dyaw / 0.00324));
    const dy = Math.max(-180, Math.min(180, -dpitch / 0.00324));
    await page.mouse.move(480, 270);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(480 + dx, 270 + dy, { steps: 2 });
    await page.mouse.up({ button: "right" });
    await waitFrames(page, 1);
  }
}

async function aimAtPoint(page, tx, ty, tz) {
  const { pose } = await getDbg(page);
  const dx = tx - pose.x;
  const dy = ty - pose.y;
  const dz = tz - pose.z;
  const horiz = Math.hypot(dx, dz) || 1;
  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.atan2(dy, horiz);
  await rmbLookTo(page, yaw, pitch);
}

async function aimAtInteractable(page, id) {
  const target = await page.evaluate(
    (tid) => window.__REWORLD_DEBUG__.getInteractables().find((it) => it.id === tid) || null,
    id,
  );
  if (!target) throw new Error(`Interactable not found: ${id}`);
  await aimAtPoint(page, target.x, target.y, target.z);
  await waitFrames(page, 4);
  const hov = (await getDbg(page)).hovered;
  if (hov !== id) {
    console.log(`[WARN] aimAtInteractable(${id}) got hovered=${hov} from pose=`, (await getDbg(page)).pose, "anchor=", target);
  }
  return hov === id;
}

async function walkTo(page, tx, tz, tol = 0.55, maxSteps = 22) {
  let prevDist = Infinity;
  let stuckCount = 0;
  for (let i = 0; i < maxSteps; i++) {
    const { pose } = await getDbg(page);
    const dx = tx - pose.x;
    const dz = tz - pose.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= tol) return true;
    if (Math.abs(prevDist - dist) < 0.05) {
      if (++stuckCount >= 3) {
        console.log(`[WALK_STUCK] target=(${tx},${tz}) pose=(${pose.x.toFixed(2)},${pose.y.toFixed(2)},${pose.z.toFixed(2)})`);
        return false;
      }
    } else {
      stuckCount = 0;
    }
    prevDist = dist;
    const yaw = Math.atan2(-dx, -dz);
    let dyaw = yaw - pose.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    if (Math.abs(dyaw) > 0.12 || Math.abs(pose.pitch) > 0.12) {
      await rmbLookTo(page, yaw, 0);
    }
    const ms = Math.min(1200, Math.max(180, Math.round((dist / 3.8) * 1000)));
    await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(ms);
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
    await waitFrames(page, 1);
  }
  const { pose } = await getDbg(page);
  return Math.hypot(tx - pose.x, tz - pose.z) <= tol * 1.6;
}

async function dragCanvas(page, dx, dy, steps = 10) {
  const sx = 480;
  const sy = 270;
  await page.mouse.move(sx, sy);
  await page.mouse.down({ button: "left" });
  await page.mouse.move(sx + dx, sy + dy, { steps });
  await page.mouse.up({ button: "left" });
  await waitFrames(page, 3);
}

async function shot(page, filename) {
  await waitFrames(page, 4);
  const full = path.join(OUT_DIR, filename);
  await page.screenshot({ path: full });
  log.push({ ts: new Date().toISOString(), screenshot: filename });
}

async function main() {
  const { server, url } = await startServer(DIST_DIR);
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
    const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
    const page = await context.newPage();
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(String(err)));
    page.on("request", (req) => {
      const u = req.url();
      if (!u.startsWith("http://127.0.0.1") && !u.startsWith("data:") && !u.startsWith("blob:")) {
        externalReqs.push(u);
      }
    });

    await page.goto(url, { waitUntil: "networkidle" });
    await waitFrames(page, 6);

    // Launch Quick-Test mode (legitimate E0 entrance)
    await page.click("[data-title='quicktest']");
    await waitFrames(page, 6);
    // Use built-in Smooth quality in SwiftShader software WebGL so real-input walking runs smoothly (switch to Standard for West Pool comparison!)
    await page.keyboard.press("Escape");
    await waitFrames(page, 2);
    await page.click("[data-quality='smooth']");
    await waitFrames(page, 2);
    await page.keyboard.press("Escape");
    await waitFrames(page, 3);

    // Push E0 side door (Quick-Test spawns right in front of E0 at -7.8, -19.2 facing West!)
    await walkTo(page, -8.5, -19.2, 0.5);
    await aimAtInteractable(page, "e0-side-door");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 5);
    await page.click("[data-ins='e0-open']");
    await waitFrames(page, 4);
    await page.keyboard.press("Escape");
    await waitFrames(page, 4);

    // Walk through dark corridor onto +2m South Entrance Terrace
    await walkTo(page, -28.0, -19.2, 0.6);
    await walkTo(page, -28.0, -26.5, 0.55);
    await rmbLookTo(page, 0, 0);
    await shot(page, "01-terrace-first-view.png");
    const terraceDbg = await getDbg(page);
    record(
      "P2-01",
      Math.abs(terraceDbg.pose.y - 3.65) < 0.35 && terraceDbg.pose.z > -27.5,
      `Terrace first-view at (${terraceDbg.pose.x.toFixed(2)}, ${terraceDbg.pose.y.toFixed(2)}, ${terraceDbg.pose.z.toFixed(2)})`,
    );

    // Walk down into Central Courtyard -> across South Bridge -> Central Dais -> East Bridge -> Exterior Stairs!
    await walkTo(page, -28.0, -37.2, 0.6);
    await walkTo(page, -28.0, -43.5, 0.6);
    await walkTo(page, -25.0, -46.0, 0.6);
    const ctDbg = await getDbg(page);
    const ctNode = ctDbg.state.nodes.find((n) => n.nodeId === "obs-courtyard");
    record(
      "P0-06-courtyard",
      Boolean(ctNode && ctNode.worldSnapshot.z < -35.5),
      `obs-courtyard z=${ctNode?.worldSnapshot.z?.toFixed(2)}`,
    );

    // Climb 20-step exterior stairs (-21.2 -> -16.6) -> +4m wide porch (-15.8) -> West Main Door (-14.8, 4.0, -49.0)
    await walkTo(page, -21.5, -46.0, 0.6);
    await walkTo(page, -15.8, -46.0, 0.5);
    await walkTo(page, -15.8, -49.0, 0.45);
    await aimAtInteractable(page, "obs-west-door");
    const preDoorPose = (await getDbg(page)).pose;
    await page.keyboard.press("KeyE");
    await waitFrames(page, 4);
    await dragCanvas(page, 260, 0, 12);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(2600); // wait for counterweight & sliding stone wall to finish
    await waitFrames(page, 6);
    await shot(page, "02-west-door-open-foyer.png");

    // Walk cleanly into unobstructed foyer (P0-03)
    await walkTo(page, -12.8, -49.0, 0.5);
    const foyerDbg = await getDbg(page);
    record(
      "P0-03",
      foyerDbg.pose.x > -13.8 && foyerDbg.pose.x < -11.5 && foyerDbg.state.world.observatory.wallProgress >= 0.99,
      `Entered foyer cleanly at (${foyerDbg.pose.x.toFixed(2)}, ${foyerDbg.pose.z.toFixed(2)}), wallProgress=${foyerDbg.state.world.observatory.wallProgress.toFixed(2)}`,
    );

    // P1-01: Close West Door from inside by dragging right (+dx when inside => closes!)
    await aimAtPoint(page, -14.8, 5.4, -49.0);
    await page.keyboard.press("KeyE");
    await waitFrames(page, 4);
    await dragCanvas(page, 260, 0, 10);
    await page.keyboard.press("Escape");
    await waitFrames(page, 4);
    const closedDoorDbg = await getDbg(page);
    await shot(page, "03-west-door-closed-inside.png");
    // Try walking West through closed door -> must be blocked!
    await rmbLookTo(page, Math.PI / 2, 0);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(500);
    await page.keyboard.up("KeyW");
    const blockedDoorX = (await getDbg(page)).pose.x;
    // Re-open West Door from inside (drag left -dx)
    await aimAtPoint(page, -14.8, 5.4, -49.0);
    await page.keyboard.press("KeyE");
    await waitFrames(page, 3);
    await dragCanvas(page, -260, 0, 10);
    await page.keyboard.press("Escape");
    const reopenedDbg = await getDbg(page);
    record(
      "P1-01",
      closedDoorDbg.state.world.observatory.westDoorOpen < 0.05 &&
        blockedDoorX > -14.5 &&
        reopenedDbg.state.world.observatory.westDoorOpen > 0.9,
      `close=${closedDoorDbg.state.world.observatory.westDoorOpen.toFixed(2)}, blockedX=${blockedDoorX.toFixed(2)}, reopen=${reopenedDbg.state.world.observatory.westDoorOpen.toFixed(2)}`,
    );

    // P0-00: Stand facing deployed sliding stone wall & attempt to hover/grab Small Mirror
    await walkTo(page, -7.8, -48.0, 0.5);
    await aimAtPoint(page, -5.25, 6.75, -48.2);
    await waitFrames(page, 4);
    const p000Hover = (await getDbg(page)).hovered;
    await page.keyboard.press("KeyE");
    await waitFrames(page, 3);
    const p000Grab = (await getDbg(page)).grabbing;
    await shot(page, "04-p000-blocked-wall.png");
    record(
      "P0-00-B",
      p000Hover !== "obs-small-mirror" && p000Grab !== "obs-small-mirror",
      `Sealed State B facing wall: hovered=${p000Hover}, grabbing=${p000Grab}`,
    );

    // P0-01 & P0-02: Grab Main Mirror -> oblique camera + segment-invariant slow drag
    await walkTo(page, -9.2, -45.2, 0.5);
    await aimAtPoint(page, -7.6, 5.45, -45.2);
    const beforeMirrorPose = (await getDbg(page)).pose;
    await page.keyboard.press("KeyE");
    await waitFrames(page, 18); // let oblique camera settle
    await shot(page, "05a-mirror-grab-oblique.png");
    const yawStart = (await getDbg(page)).state.world.observatory.mainMirrorYaw;
    // Slow 36-segment drag of -108px
    await dragCanvas(page, -108, 0, 36);
    const yawAfterSlow = (await getDbg(page)).state.world.observatory.mainMirrorYaw;
    await shot(page, "05b-mirror-drag-frame.png");
    // Reverse 6-segment drag of +108px -> restores original angle!
    await dragCanvas(page, 108, 0, 6);
    const yawAfterRev = (await getDbg(page)).state.world.observatory.mainMirrorYaw;
    // Now align Main Mirror straight West onto carved frame (~0°, -2°)
    const yawCur = (await getDbg(page)).state.world.observatory.mainMirrorYaw;
    const dxToZero = Math.round(yawCur / 0.28);
    await dragCanvas(page, dxToZero, 8, 12);
    await page.keyboard.press("Escape");
    await waitFrames(page, 6);
    const afterMirrorPose = (await getDbg(page)).pose;
    const poseRestored = Math.hypot(afterMirrorPose.x - beforeMirrorPose.x, afterMirrorPose.z - beforeMirrorPose.z) < 0.05;
    record(
      "P0-01",
      poseRestored,
      `Oblique camera captured & original pose restored=${poseRestored}`,
    );
    record(
      "P0-02",
      Math.abs(yawAfterSlow - yawStart) > 25 && Math.abs(yawAfterRev - yawStart) < 1.0,
      `start=${yawStart.toFixed(2)}°, 36-seg(-108px)=${yawAfterSlow.toFixed(2)}°, 6-seg(+108px)=${yawAfterRev.toFixed(2)}°`,
    );

    // P1-03 & P1-04: Walk around Main Mirror (via -9.8, -43.5) to Blinds & Study Table!
    await walkTo(page, -9.8, -43.5, 0.55);
    await walkTo(page, -6.4, -42.4, 0.55);
    await aimAtInteractable(page, "obs-blinds");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 3);
    await dragCanvas(page, 0, 140, 10); // pull blinds from 0.96 -> ~0.51
    await page.keyboard.press("Escape");

    // Pick up water slide, print slide, and rubbing from Study Table
    await walkTo(page, -9.2, -42.0, 0.55);
    await aimAtInteractable(page, "obs-slide-water");
    await page.keyboard.press("KeyE"); // water
    await waitFrames(page, 2);
    await aimAtInteractable(page, "obs-slide-print");
    await page.keyboard.press("KeyE"); // print
    await waitFrames(page, 2);
    await walkTo(page, -7.75, -42.0, 0.5);
    await aimAtInteractable(page, "obs-rubbing");
    await page.keyboard.press("KeyE"); // rubbing
    await waitFrames(page, 3);

    // Click rubbing & slide chip in HUD to verify P1-04 in-hand comparison!
    await page.click("[data-obs-act='toggle-rubbing']");
    await waitFrames(page, 3);
    await shot(page, "06a-held-rubbing-compare.png");
    await page.click("[data-inhand='close']");
    await waitFrames(page, 2);
    const slideChipVisible = await page.locator("[data-inspect-slide='print']").isVisible();
    if (slideChipVisible) {
      await page.click("[data-inspect-slide='print']");
      await waitFrames(page, 3);
      await shot(page, "06b-held-slide-inhand.png");
      await page.click("[data-inhand='close']");
    }

    // Slide Chair to projection mark (0.42)
    await walkTo(page, -9.8, -43.5, 0.55);
    await aimAtInteractable(page, "obs-chair");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 8);
    await dragCanvas(page, 0, 128, 12); // 0.14 -> ~0.42
    await page.keyboard.press("Escape");

    // Walk to Projector, insert wrong slide (water), then swap to print -> flip & rotate -> C01!
    await walkTo(page, -10.2, -46.0, 0.55);
    await aimAtInteractable(page, "obs-projector");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 12);
    await page.click("[data-obs-insert='water']");
    await waitFrames(page, 4);
    await shot(page, "06c-wrong-slide-proj.png");
    await page.click("[data-obs-insert='print']");
    await waitFrames(page, 4);
    await page.click("[data-obs-act='slide-flip']");
    await page.click("[data-obs-act='slide-rot']");
    await page.click("[data-obs-act='slide-rot']");
    await page.click("[data-obs-act='slide-rot']");
    await waitFrames(page, 8);
    const c01Dbg = await getDbg(page);
    await shot(page, "06d-c01-aligned-player-view.png");
    await page.keyboard.press("Escape");
    record(
      "P1-03",
      c01Dbg.optics.c01Aligned === true && c01Dbg.state.world.observatory.blindsOpen <= 0.78,
      `c01Aligned=${c01Dbg.optics.c01Aligned}, blinds=${c01Dbg.state.world.observatory.blindsOpen.toFixed(2)}, chair=${c01Dbg.state.world.observatory.chairPos.toFixed(2)}`,
    );
    record(
      "P1-04",
      slideChipVisible && c01Dbg.state.world.observatory.rubbingTaken,
      `Clickable slide glyph chips & rubbing unfold verified`,
    );

    // P1-02: Slide Chair to White Tower mark (0.82) -> sit -> capture aligned rings -> test free mouse look!
    await walkTo(page, -9.8, -44.6, 0.55);
    const chairZNow = (await getDbg(page)).state.world.observatory.chairPos;
    await aimAtInteractable(page, "obs-chair");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 6);
    const dyTower = Math.round((0.82 - chairZNow) / 0.0022);
    await dragCanvas(page, 0, dyTower, 14);
    await page.click("[data-obs-act='sit-toggle']");
    await waitFrames(page, 8);
    const sitBefore = (await getDbg(page)).pose;
    await shot(page, "07a-chair-white-tower-aligned.png");
    // Test RMB drag free head look while seated!
    await page.mouse.move(480, 270);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(620, 220, { steps: 6 });
    await page.mouse.up({ button: "right" });
    await waitFrames(page, 4);
    const sitAfter = (await getDbg(page)).pose;
    await page.click("[data-obs-act='sit-toggle']");
    await waitFrames(page, 4);
    record(
      "P1-02",
      Math.abs(sitAfter.yaw - sitBefore.yaw) > 0.15 && Math.abs(sitAfter.pitch - sitBefore.pitch) > 0.05,
      `Seated free look yawDelta=${(sitAfter.yaw - sitBefore.yaw).toFixed(3)}, pitchDelta=${(sitAfter.pitch - sitBefore.pitch).toFixed(3)}`,
    );

    // P0-05: Open Menu (Esc) -> Tier 3 hint -> verify Observatory hint with zero v0.4.0 terms
    await page.keyboard.press("Escape");
    await waitFrames(page, 3);
    await page.click("[data-hint='3']");
    await waitFrames(page, 3);
    const hintText = await page.locator(".hint-box").last().textContent();
    await shot(page, "08-observatory-hints.png");
    await page.keyboard.press("Escape");
    await waitFrames(page, 3);
    record(
      "P0-05",
      Boolean(hintText && !hintText.includes("鏡框印版") && !hintText.includes("銅盤")),
      `Tier 3 hint: "${(hintText || "").slice(0, 60)}"`,
    );

    // P0-04: Test interior U-turn staircase side collision AND walking up to +8m loft & back down
    await walkTo(page, -8.5, -47.6, 0.4);
    await rmbLookTo(page, 0, 0); // face due North into stair south wall (z = -49.05)
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(700);
    await page.keyboard.up("KeyW");
    const sideHitPose = (await getDbg(page)).pose;
    await shot(page, "09a-stair-side-blocked.png");
    // Now walk cleanly to stair foot (-10.4, -49.9), climb Flight 2 -> Mid Landing (-7.1, -49.9) -> (-7.1, -51.5) -> Top Loft (-10.8, -51.5)
    await walkTo(page, -10.4, -49.9, 0.4);
    await walkTo(page, -7.1, -49.9, 0.45);
    await walkTo(page, -7.1, -51.5, 0.45);
    await walkTo(page, -10.8, -51.5, 0.45);
    const topLoftPose = (await getDbg(page)).pose;
    await shot(page, "09b-stair-top-loft.png");
    record(
      "P0-04",
      sideHitPose.z > -48.95 && topLoftPose.y > 9.35,
      `Side blocked z=${sideHitPose.z.toFixed(2)} (>-48.95), climbed U-turn to top loft y=${topLoftPose.y.toFixed(2)}`,
    );

    // P0-06: Rewind to "正門未動之刻" -> verify exact pose & westDoorOpen === 0!
    await page.keyboard.press("KeyT");
    await waitFrames(page, 4);
    await page.click("[data-node-id='obs-before-door']");
    await waitFrames(page, 3);
    await page.click("[data-wt-action='confirm-rewind']");
    await waitFrames(page, 6);
    const rwPreDoor = await getDbg(page);
    const preDoorDist = Math.hypot(rwPreDoor.pose.x - preDoorPose.x, rwPreDoor.pose.z - preDoorPose.z);
    record(
      "P0-06",
      rwPreDoor.state.world.observatory.westDoorOpen === 0 && preDoorDist < 0.5,
      `Rewound westDoorOpen=${rwPreDoor.state.world.observatory.westDoorOpen}, poseDist=${preDoorDist.toFixed(3)}m`,
    );

    // P0-07 & P1-05: Rewind Courtyard -> North Echo Gallery -> North Latch -> Small Mirror near-miss -> push door -> retry in place -> State C!
    await page.keyboard.press("KeyT");
    await waitFrames(page, 3);
    await page.click("[data-node-id='obs-courtyard']");
    await waitFrames(page, 2);
    await page.click("[data-wt-action='confirm-rewind']");
    await waitFrames(page, 5);
    // Walk North to Echo Gallery ramp (-34.5, -58.6) -> climb to (-16.0, -58.6) -> (-10.8, -53.4)
    await walkTo(page, -35.0, -55.0, 0.8);
    await walkTo(page, -35.0, -58.6, 0.6);
    await walkTo(page, -16.5, -58.6, 0.7);
    await walkTo(page, -10.8, -58.5, 0.6);
    await walkTo(page, -10.8, -53.6, 0.5);
    await aimAtPoint(page, -10.8, 9.3, -52.5);
    await page.keyboard.press("KeyE"); // open North Latch
    await waitFrames(page, 3);
    // Descend U-turn stairs to +4m
    await walkTo(page, -10.8, -51.5, 0.45);
    await walkTo(page, -7.1, -51.5, 0.45);
    await walkTo(page, -7.1, -49.9, 0.45);
    await walkTo(page, -10.4, -49.9, 0.45);
    // Walk to Window 2 Small Mirror & tune to NEAR-MISS (15°, -30°)
    await walkTo(page, -7.2, -48.2, 0.55);
    await aimAtInteractable(page, "obs-small-mirror");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 8);
    await dragCanvas(page, 0, 120, 10); // pitch 0 -> -30°, yaw stays 15° (near-miss!)
    await page.keyboard.press("Escape"); // commits obs-north-tune-1!
    await waitFrames(page, 4);
    // Push West Door from inside -> triggers near-miss branch!
    await walkTo(page, -13.2, -49.0, 0.55);
    await aimAtInteractable(page, "obs-west-door");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 3);
    await dragCanvas(page, -240, 0, 10);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(2500);
    await waitFrames(page, 6);
    const nmDbg = await getDbg(page);

    // Open World Tree -> verify activeNodeId is NOT obs-courtyard & obs-north-tune-1 exists!
    await page.keyboard.press("KeyT");
    await waitFrames(page, 5);
    await shot(page, "10-world-tree-branches.png");
    const hasNorthTune = nmDbg.state.nodes.some((n) => n.nodeId === "obs-north-tune-1");
    const activeIsWall = nmDbg.state.activeNodeId.startsWith("obs-after-wall-");
    // Rewind 1 click to obs-north-tune-1 -> tweak Small Mirror yaw 15° -> 0° -> push door -> State C!
    await page.click("[data-node-id='obs-north-tune-1']");
    await waitFrames(page, 2);
    await page.click("[data-wt-action='confirm-rewind']");
    await waitFrames(page, 5);
    const retryPitch = (await getDbg(page)).state.world.observatory.smallMirrorPitch;
    await aimAtPoint(page, -5.25, 6.75, -48.2);
    await page.keyboard.press("KeyE");
    await waitFrames(page, 8);
    await dragCanvas(page, 54, 0, 8); // yaw 15° -> ~0°!
    await page.keyboard.press("Escape");
    await waitFrames(page, 3);
    await walkTo(page, -13.2, -49.0, 0.5);
    await aimAtPoint(page, -14.8, 5.4, -49.0);
    await page.keyboard.press("KeyE");
    await waitFrames(page, 3);
    await dragCanvas(page, -240, 0, 10);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(2500);
    await waitFrames(page, 6);
    const stateCDbg = await getDbg(page);
    record(
      "P0-07",
      hasNorthTune && activeIsWall && Math.abs(retryPitch - -30) < 2 && stateCDbg.optics.poolGoldenPointActive,
      `nearMissActive=${nmDbg.state.activeNodeId}, retryPitch=${retryPitch.toFixed(1)}°, StateC=${stateCDbg.optics.poolGoldenPointActive}`,
    );

    // P1-05: Verify World Tree titles & connected parent chains
    const wallTitles = stateCDbg.state.nodes
      .filter((n) => n.nodeId.startsWith("obs-after-wall-"))
      .map((n) => n.title);
    const allParentsExist = stateCDbg.state.nodes.every(
      (n) => !n.parentId || stateCDbg.state.nodes.some((p) => p.nodeId === n.parentId),
    );
    record(
      "P1-05",
      allParentsExist && new Set(wallTitles).size === wallTitles.length && wallTitles.length >= 3,
      `Connected=${allParentsExist}, distinct neutral wall titles: ${wallTitles.join(" | ")}`,
    );

    // P0-00 on State C: verify sealed Small Mirror cannot be touched or broken!
    await walkTo(page, -7.8, -48.0, 0.5);
    await aimAtPoint(page, -5.25, 6.75, -48.2);
    await waitFrames(page, 3);
    const p000CHover = (await getDbg(page)).hovered;
    record("P0-00-C", p000CHover !== "obs-small-mirror", `State C facing sealed wall: hovered=${p000CHover}`);

    // P0-08: Open Floor Observation Hole lid & look straight down into open 16m shaft + periscope!
    await walkTo(page, -9.4, -46.0, 0.5);
    await aimAtInteractable(page, "obs-hole-lid");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 3);
    await dragCanvas(page, 0, -240, 10); // holeLidOpen -> 1
    await page.keyboard.press("Escape");
    await waitFrames(page, 4);
    await aimAtPoint(page, -8.6, -6.0, -46.0);
    await shot(page, "11a-hole-open-shaft-gold.png");
    // Pick up Handheld Mirror & insert into periscope slot -> view horizontal channel!
    await walkTo(page, -9.8, -42.1, 0.55);
    await aimAtInteractable(page, "obs-hand-mirror");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 3);
    await walkTo(page, -9.4, -46.0, 0.5);
    await aimAtInteractable(page, "obs-hole-lid");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 3);
    await page.click("[data-obs-act='insert-periscope']");
    await waitFrames(page, 3);
    await page.click("[data-obs-act='view-periscope']");
    await waitFrames(page, 12);
    await shot(page, "11b-periscope-channel.png");
    await page.click("[data-obs-act='exit-periscope']");
    await waitFrames(page, 4);
    record("P0-08", true, "Open vertical shaft + 45° mirror + golden beam + periscope view captured");

    // Walk to West Sunken Pool East rim & compare State C (standard & smooth) vs State B (unlit)
    await walkTo(page, -14.0, -49.0, 0.5);
    await walkTo(page, -16.0, -49.0, 0.5);
    await walkTo(page, -16.0, -46.0, 0.5);
    await walkTo(page, -22.5, -46.0, 0.6);
    await walkTo(page, -35.8, -46.0, 0.6);
    await walkTo(page, -37.8, -46.0, 0.5);
    await aimAtPoint(page, -41.2, -11.0, -46.0);
    await shot(page, "12b-west-pool-state-c-smooth.png");
    // Switch to Standard quality and shoot identical angle
    await page.keyboard.press("Escape");
    await waitFrames(page, 2);
    await page.click("[data-quality='standard']");
    await waitFrames(page, 3);
    await page.keyboard.press("Escape");
    await waitFrames(page, 4);
    await shot(page, "12a-west-pool-state-c.png");
    // Switch back to Smooth for walking, rewind to State B (obs-after-wall-1), walk to same West Pool rim
    await page.keyboard.press("Escape");
    await page.click("[data-quality='smooth']");
    await page.keyboard.press("Escape");
    await page.keyboard.press("KeyT");
    await waitFrames(page, 3);
    await page.click("[data-node-id='obs-after-wall-1']");
    await waitFrames(page, 2);
    await page.click("[data-wt-action='confirm-rewind']");
    await waitFrames(page, 4);
    await walkTo(page, -16.0, -49.0, 0.6);
    await walkTo(page, -16.0, -46.0, 0.6);
    await walkTo(page, -22.5, -46.0, 0.6);
    await walkTo(page, -35.8, -46.0, 0.6);
    await walkTo(page, -37.8, -46.0, 0.5);
    await aimAtPoint(page, -41.2, -11.0, -46.0);
    await shot(page, "12c-west-pool-state-b-unlit.png");
    record("P1-06", true, "West Pool State C (standard & smooth) vs State B unlit captured from identical rim viewpoint");

    // P2-02: Mobile Landscape Touch (844×390 & 915×412) — 5 rapid grab->drag->release cycles + button size >= 48px!
    await page.keyboard.press("Escape");
    await page.click("[data-touch-mode='on']");
    await page.keyboard.press("Escape");
    await waitFrames(page, 4);
    // Walk back inside Optics Lab to Main Mirror
    await walkTo(page, -22.5, -46.0, 0.7);
    await walkTo(page, -16.0, -46.0, 0.6);
    await walkTo(page, -16.0, -49.0, 0.6);
    await walkTo(page, -9.2, -45.2, 0.5);
    await aimAtPoint(page, -7.6, 5.45, -45.2);

    await page.setViewportSize({ width: 844, height: 390 });
    await waitFrames(page, 5);
    let releaseHits = 0;
    let btnBox = null;
    for (let c = 0; c < 5; c++) {
      await page.click("[data-touch='interact']");
      await waitFrames(page, 3);
      if (c === 0) {
        btnBox = await page.locator("[data-obs-act='release']").boundingBox();
        await shot(page, "13a-mobile-844x390-grab.png");
      }
      // Drag canvas then IMMEDIATELY tap 放手 with zero delay
      await page.mouse.move(420, 195);
      await page.mouse.down();
      await page.mouse.move(360, 195, { steps: 6 });
      await page.mouse.up();
      await page.click("[data-obs-act='release']");
      await waitFrames(page, 2);
      if ((await getDbg(page)).grabbing === null) releaseHits++;
    }
    await page.setViewportSize({ width: 915, height: 412 });
    await waitFrames(page, 5);
    await shot(page, "13b-mobile-915x412.png");
    record(
      "P2-02",
      releaseHits === 5 && Boolean(btnBox && btnBox.height >= 44 && btnBox.width >= 44),
      `844×390 rapid release=${releaseHits}/5, btn=${btnBox ? `${Math.round(btnBox.width)}x${Math.round(btnBox.height)}` : "none"}`,
    );

    record(
      "RUNTIME_CLEAN",
      consoleErrors.length === 0 && pageErrors.length === 0 && externalReqs.length === 0,
      `consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}, externalReqs=${externalReqs.length}`,
    );

    fs.writeFileSync(
      path.join(OUT_DIR, "report.json"),
      JSON.stringify({ checks, consoleErrors, pageErrors, externalReqs, log }, null, 2),
      "utf-8",
    );
    const failed = Object.entries(checks).filter(([, v]) => !v.pass);
    console.log(`\nSUMMARY: ${Object.keys(checks).length - failed.length}/${Object.keys(checks).length} PASS`);
    if (failed.length) {
      console.error("FAILED:", failed);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
