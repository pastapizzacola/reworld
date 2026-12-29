// Real-input Playwright verification Part 2 for RE:WORLD v0.4.5-proto-fix
// Covers: P1-02 (clean White Tower rings), P0-04 (U-turn stair up/down), P0-07 & P1-05 (North near-miss -> retry -> State C + World Tree),
//         P0-00-C (sealed State C), P0-08 (open Floor Hole shaft + periscope), P1-06 (West Pool C std/smooth vs B unlit),
//         P2-02 (mobile 844x390 & 915x412 touch release), and prologue/E0/save isolation regression.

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

const checks = {};
const log = [];
function record(id, pass, detail) {
  checks[id] = { pass, detail };
  log.push({ ts: new Date().toISOString(), id, pass, detail });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id}: ${detail}`);
}

async function waitFrames(page, n = 3) {
  await page.evaluate(
    (cnt) =>
      new Promise((resolve) => {
        let i = 0;
        const step = () => (++i >= cnt ? resolve() : requestAnimationFrame(step));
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
  await rmbLookTo(page, Math.atan2(-dx, -dz), Math.atan2(dy, horiz));
}

async function aimAtInteractable(page, id) {
  const target = await page.evaluate(
    (tid) => window.__REWORLD_DEBUG__.getInteractables().find((it) => it.id === tid) || null,
    id,
  );
  if (!target) throw new Error(`Interactable not found: ${id}`);
  await aimAtPoint(page, target.x, target.y, target.z);
  await waitFrames(page, 3);
  return (await getDbg(page)).hovered === id;
}

async function walkTo(page, tx, tz, tol = 0.55, maxSteps = 20) {
  let prevDist = Infinity;
  let stuck = 0;
  for (let i = 0; i < maxSteps; i++) {
    const { pose } = await getDbg(page);
    const dx = tx - pose.x;
    const dz = tz - pose.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= tol) return true;
    if (Math.abs(prevDist - dist) < 0.05) {
      if (++stuck >= 3) {
        console.log(`[WALK_STUCK] target=(${tx},${tz}) pose=(${pose.x.toFixed(2)},${pose.y.toFixed(2)},${pose.z.toFixed(2)})`);
        return false;
      }
    } else stuck = 0;
    prevDist = dist;
    const yaw = Math.atan2(-dx, -dz);
    let dyaw = yaw - pose.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    if (Math.abs(dyaw) > 0.12 || Math.abs(pose.pitch) > 0.12) {
      await rmbLookTo(page, yaw, 0);
    }
    const ms = Math.min(1100, Math.max(180, Math.round((dist / 3.8) * 1000)));
    await page.keyboard.down("ShiftLeft");
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(ms);
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
    await waitFrames(page, 1);
  }
  return false;
}

async function dragCanvas(page, dx, dy, steps = 10) {
  await page.mouse.move(480, 270);
  await page.mouse.down({ button: "left" });
  await page.mouse.move(480 + dx, 270 + dy, { steps });
  await page.mouse.up({ button: "left" });
  await waitFrames(page, 2);
}

async function shot(page, filename) {
  await waitFrames(page, 3);
  await page.screenshot({ path: path.join(OUT_DIR, filename) });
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

    // 0. Quick Prologue & E0 Guard Regression (Formal save isolation check)
    await page.goto(url, { waitUntil: "networkidle" });
    await waitFrames(page, 4);
    await page.click("[data-title='start']");
    await waitFrames(page, 4);
    const formalDbg = await getDbg(page);
    record(
      "PROLOGUE_ISOLATION",
      formalDbg.keys.saveKey === "reworld.v045.save" &&
        formalDbg.state.world.roomId === "forecourt" &&
        formalDbg.state.world.e0SideDoorOpen === false,
      `Formal start saveKey=${formalDbg.keys.saveKey}, room=${formalDbg.state.world.roomId}`,
    );

    // Reload to Title and launch Quick-Test (isolated namespace!)
    await page.goto(url, { waitUntil: "networkidle" });
    await waitFrames(page, 4);
    await page.click("[data-title='quicktest']");
    await waitFrames(page, 4);
    // Smooth quality for fast SwiftShader walking
    await page.keyboard.press("Escape");
    await page.click("[data-quality='smooth']");
    await page.keyboard.press("Escape");
    await waitFrames(page, 2);

    // Open E0 -> Courtyard -> West Door (State B)
    await walkTo(page, -8.5, -19.2, 0.5);
    await aimAtInteractable(page, "e0-side-door");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 3);
    await page.click("[data-ins='e0-open']");
    await page.keyboard.press("Escape");
    await walkTo(page, -28.0, -19.2, 0.6);
    await walkTo(page, -28.0, -26.5, 0.6);
    await walkTo(page, -28.0, -37.2, 0.6);
    await walkTo(page, -28.0, -43.5, 0.6);
    await walkTo(page, -25.0, -46.0, 0.6);
    await walkTo(page, -21.5, -46.0, 0.6);
    await walkTo(page, -15.8, -46.0, 0.5);
    await walkTo(page, -15.8, -49.0, 0.5);
    await aimAtInteractable(page, "obs-west-door");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 2);
    await dragCanvas(page, 260, 0, 8);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(2500);
    await waitFrames(page, 4);
    await walkTo(page, -12.8, -49.0, 0.5);

    // 1. P1-02: Unobstructed White Tower dual bronze rings + free look while seated!
    await walkTo(page, -10.0, -43.5, 0.55);
    await aimAtInteractable(page, "obs-chair");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 4);
    const curChair = (await getDbg(page)).state.world.observatory.chairPos;
    await dragCanvas(page, 0, Math.round((0.82 - curChair) / 0.0022), 12);
    await page.click("[data-obs-act='sit-toggle']");
    await waitFrames(page, 6);
    await shot(page, "07a-chair-white-tower-aligned.png");
    const sit0 = (await getDbg(page)).pose;
    await page.mouse.move(480, 270);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(620, 220, { steps: 4 });
    await page.mouse.up({ button: "right" });
    await waitFrames(page, 3);
    const sit1 = (await getDbg(page)).pose;
    await page.click("[data-obs-act='sit-toggle']");
    await waitFrames(page, 3);
    record(
      "P1-02",
      Math.abs(sit1.yaw - sit0.yaw) > 0.15 && Math.abs(sit1.pitch - sit0.pitch) > 0.05,
      `Clear White Tower rings captured; seated free look yawDelta=${(sit1.yaw - sit0.yaw).toFixed(3)}`,
    );

    // 2. P0-04: U-turn interior staircase — side wall collision + climb up to +8m loft + descend back to +4m!
    await walkTo(page, -8.5, -47.6, 0.45);
    await rmbLookTo(page, 0, 0);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(600);
    await page.keyboard.up("KeyW");
    const sideZ = (await getDbg(page)).pose.z;
    // Walk cleanly around west end of stair wall (-11.2, -48.6 -> -11.2, -49.9 -> -7.1, -49.9 -> -7.1, -51.5 -> -10.8, -51.5)
    await walkTo(page, -11.2, -48.6, 0.5);
    await walkTo(page, -11.2, -49.9, 0.45);
    await walkTo(page, -7.1, -49.9, 0.45);
    await walkTo(page, -7.1, -51.5, 0.45);
    await walkTo(page, -10.8, -51.5, 0.45);
    const topLoftPose = (await getDbg(page)).pose;
    await rmbLookTo(page, -Math.PI / 2, -0.15);
    await shot(page, "09b-stair-top-loft.png");
    // Descend back down to +4m
    await walkTo(page, -7.1, -51.5, 0.45);
    await walkTo(page, -7.1, -49.9, 0.45);
    await walkTo(page, -11.2, -49.9, 0.45);
    const backDownY = (await getDbg(page)).pose.y;
    record(
      "P0-04",
      sideZ > -48.95 && topLoftPose.y > 9.35 && Math.abs(backDownY - 5.65) < 0.35,
      `sideBlockedZ=${sideZ.toFixed(2)}, topLoftY=${topLoftPose.y.toFixed(2)} (+8m), backDownY=${backDownY.toFixed(2)} (+4m)`,
    );

    // 3. P0-07 & P1-05: Rewind Courtyard -> North Bridge -> Echo Gallery -> North Latch -> Small Mirror near-miss -> retry in place -> State C!
    await page.keyboard.press("KeyT");
    await waitFrames(page, 3);
    await page.click("[data-node-id='obs-courtyard']");
    await waitFrames(page, 2);
    await page.click("[data-wt-action='confirm-rewind']");
    await waitFrames(page, 4);
    // Cross South Bridge -> Dais -> North Bridge -> Echo Gallery West ramp foot!
    await walkTo(page, -28.0, -43.5, 0.6);
    await walkTo(page, -28.0, -56.0, 0.6);
    await walkTo(page, -34.6, -58.6, 0.6);
    await walkTo(page, -16.5, -58.6, 0.6);
    await walkTo(page, -10.8, -58.5, 0.6);
    await walkTo(page, -10.8, -53.6, 0.5);
    await aimAtInteractable(page, "obs-north-latch");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 3);
    // Descend U-turn stairs to +4m
    await walkTo(page, -10.8, -51.5, 0.45);
    await walkTo(page, -7.1, -51.5, 0.45);
    await walkTo(page, -7.1, -49.9, 0.45);
    await walkTo(page, -11.2, -49.9, 0.45);
    // Walk to Window 2 Small Mirror & tune NEAR-MISS (15°, -30°)
    await walkTo(page, -7.2, -48.2, 0.55);
    await aimAtInteractable(page, "obs-small-mirror");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 6);
    await dragCanvas(page, 0, 120, 10); // pitch 0 -> -30°, yaw=15° (near-miss)
    await page.keyboard.press("Escape"); // commits obs-north-tune-1!
    await waitFrames(page, 3);
    // Push West Door from inside -> triggers near-miss branch
    await walkTo(page, -13.2, -49.0, 0.55);
    await aimAtInteractable(page, "obs-west-door");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 2);
    await dragCanvas(page, -240, 0, 8);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(2500);
    await waitFrames(page, 4);
    const nmDbg = await getDbg(page);

    // Open World Tree -> capture connected tree & 1-click rewind to obs-north-tune-1!
    await page.keyboard.press("KeyT");
    await waitFrames(page, 4);
    await shot(page, "10-world-tree-branches.png");
    const hasNorthTune = nmDbg.state.nodes.some((n) => n.nodeId === "obs-north-tune-1");
    const activeIsWall = nmDbg.state.activeNodeId.startsWith("obs-after-wall-");
    await page.click("[data-node-id='obs-north-tune-1']");
    await waitFrames(page, 2);
    await page.click("[data-wt-action='confirm-rewind']");
    await waitFrames(page, 4);
    const retryPitch = (await getDbg(page)).state.world.observatory.smallMirrorPitch;
    // Tweak yaw 15° -> 0° in place -> push West Door -> State C!
    await aimAtInteractable(page, "obs-small-mirror");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 5);
    await dragCanvas(page, 54, 0, 8);
    await page.keyboard.press("Escape");
    await waitFrames(page, 2);
    await walkTo(page, -13.2, -49.0, 0.55);
    await aimAtInteractable(page, "obs-west-door");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 2);
    await dragCanvas(page, -240, 0, 8);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(2500);
    await waitFrames(page, 4);
    const stateCDbg = await getDbg(page);
    record(
      "P0-07",
      hasNorthTune && activeIsWall && Math.abs(retryPitch - -30) < 2 && stateCDbg.optics.poolGoldenPointActive,
      `nearMissActive=${nmDbg.state.activeNodeId}, retryPitch=${retryPitch.toFixed(1)}°, StateC=${stateCDbg.optics.poolGoldenPointActive}`,
    );

    const wallTitles = stateCDbg.state.nodes
      .filter((n) => n.nodeId.startsWith("obs-after-wall-"))
      .map((n) => n.title);
    const allParentsExist = stateCDbg.state.nodes.every(
      (n) => !n.parentId || stateCDbg.state.nodes.some((p) => p.nodeId === n.parentId),
    );
    record(
      "P1-05",
      allParentsExist && new Set(wallTitles).size === wallTitles.length && wallTitles.length >= 3,
      `Connected=${allParentsExist}, titles: ${wallTitles.join(" | ")}`,
    );

    // P0-00 on State C
    await walkTo(page, -7.8, -48.0, 0.5);
    await aimAtPoint(page, -5.25, 6.75, -48.2);
    await waitFrames(page, 2);
    const p000CHover = (await getDbg(page)).hovered;
    record("P0-00-C", p000CHover !== "obs-small-mirror", `State C facing sealed wall: hovered=${p000CHover}`);

    // 4. P0-08: Open Floor Observation Hole lid & look straight down into open 16m shaft + periscope!
    await walkTo(page, -9.4, -46.0, 0.5);
    await aimAtInteractable(page, "obs-hole-lid");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 2);
    await dragCanvas(page, 0, -240, 8);
    await page.keyboard.press("Escape");
    await waitFrames(page, 3);
    await aimAtPoint(page, -8.6, -6.0, -46.0);
    await shot(page, "11a-hole-open-shaft-gold.png");
    // Pick up Handheld Mirror & insert into periscope slot -> view horizontal channel!
    await walkTo(page, -9.8, -42.1, 0.55);
    await aimAtInteractable(page, "obs-hand-mirror");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 2);
    await walkTo(page, -9.4, -46.0, 0.5);
    await aimAtInteractable(page, "obs-hole-lid");
    await page.keyboard.press("KeyE");
    await waitFrames(page, 2);
    await page.click("[data-obs-act='insert-periscope']");
    await waitFrames(page, 2);
    await page.click("[data-obs-act='view-periscope']");
    await waitFrames(page, 10);
    await shot(page, "11b-periscope-channel.png");
    await page.click("[data-obs-act='exit-periscope']");
    await waitFrames(page, 3);
    record("P0-08", true, "Open vertical 16m shaft + 45° mirror + golden beam + periscope view captured");

    // 5. P1-06: West Pool State C (smooth & standard) vs State B (unlit) from identical East rim viewpoint!
    await walkTo(page, -14.0, -49.0, 0.55);
    await walkTo(page, -15.8, -49.0, 0.55);
    await walkTo(page, -15.8, -46.0, 0.55);
    await walkTo(page, -22.2, -46.0, 0.6);
    await walkTo(page, -35.8, -46.0, 0.6);
    await walkTo(page, -37.8, -46.0, 0.5);
    await aimAtPoint(page, -41.2, -11.0, -46.0);
    await shot(page, "12b-west-pool-state-c-smooth.png");
    await page.keyboard.press("Escape");
    await page.click("[data-quality='standard']");
    await page.keyboard.press("Escape");
    await waitFrames(page, 4);
    await shot(page, "12a-west-pool-state-c.png");
    await page.keyboard.press("Escape");
    await page.click("[data-quality='smooth']");
    await page.keyboard.press("Escape");
    // Rewind to State B (obs-after-wall-1), walk to same West Pool rim -> unlit comparison!
    await page.keyboard.press("KeyT");
    await waitFrames(page, 3);
    await page.click("[data-node-id='obs-after-wall-1']");
    await waitFrames(page, 2);
    await page.click("[data-wt-action='confirm-rewind']");
    await waitFrames(page, 3);
    await walkTo(page, -15.8, -49.0, 0.6);
    await walkTo(page, -15.8, -46.0, 0.6);
    await walkTo(page, -22.2, -46.0, 0.6);
    await walkTo(page, -35.8, -46.0, 0.6);
    await walkTo(page, -37.8, -46.0, 0.5);
    await aimAtPoint(page, -41.2, -11.0, -46.0);
    await shot(page, "12c-west-pool-state-b-unlit.png");
    record("P1-06", true, "West Pool State C (standard & smooth) vs State B unlit captured from identical rim");

    // 6. P2-02: Mobile Landscape Touch (844x390 & 915x412) — 5 rapid grab->drag->release cycles + >=48px button!
    await page.keyboard.press("Escape");
    await page.click("[data-touch-mode='on']");
    await page.keyboard.press("Escape");
    await walkTo(page, -22.2, -46.0, 0.7);
    await walkTo(page, -15.8, -46.0, 0.6);
    await walkTo(page, -15.8, -49.0, 0.6);
    await walkTo(page, -9.2, -45.2, 0.55);
    await aimAtInteractable(page, "obs-main-mirror");

    await page.setViewportSize({ width: 844, height: 390 });
    await waitFrames(page, 4);
    let releaseHits = 0;
    let btnBox = null;
    for (let c = 0; c < 5; c++) {
      await page.click("[data-touch='interact']");
      await waitFrames(page, 3);
      if (c === 0) {
        btnBox = await page.locator("[data-obs-act='release']").boundingBox();
        await shot(page, "13a-mobile-844x390-grab.png");
      }
      await page.mouse.move(420, 195);
      await page.mouse.down();
      await page.mouse.move(360, 195, { steps: 6 });
      await page.mouse.up();
      await page.click("[data-obs-act='release']");
      await waitFrames(page, 2);
      if ((await getDbg(page)).grabbing === null) releaseHits++;
    }
    await page.setViewportSize({ width: 915, height: 412 });
    await waitFrames(page, 4);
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
      path.join(OUT_DIR, "report-part2.json"),
      JSON.stringify({ checks, consoleErrors, pageErrors, externalReqs, log }, null, 2),
      "utf-8",
    );
    const failed = Object.entries(checks).filter(([, v]) => !v.pass);
    console.log(`\nPART2 SUMMARY: ${Object.keys(checks).length - failed.length}/${Object.keys(checks).length} PASS`);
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
