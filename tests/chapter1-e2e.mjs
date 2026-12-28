// Full Chapter 1《第十三道影子》real-input E2E test + screenshots (v0.4.0)
// Tests:
//   1. Non-truncating migration of >4500 char reworld.v02.save into reworld.v04.notes (once only)
//   2. Rewind to n0 blocks E0 side door even when global ended === true
//   3. Zero-note real-input playthrough: n0..n5 -> E0 -> P1 -> P2 -> K(光始) -> rewind K -> K(回音始)
//      -> T 同源比較 -> P5 -> K(影止) -> P7(水止) -> 第十三格 ending
//   4. J Compound Workbench (聲匣/匣史, 留影/光痕) & Linked Notes (create, [[link]], backlink, rename, reload)
//   5. Zero console/page/404 errors.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { launchBrowser } from "./browser.mjs";

const DIST = resolve("dist");
const OUT = resolve("evidence/v0.4.0");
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

async function waitFrames(page, n = 2) {
  await page.evaluate(
    (count) =>
      new Promise((resolve) => {
        let left = count;
        const step = () => {
          if (--left <= 0) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    n,
  );
}

async function turnYawTo(page, targetYaw) {
  // Real dual-track RMB drag turning (sens = 0.0024 * 1.35 = 0.00324 rad/px)
  // Always wait for rendered frames so pendingYawDelta never stacks across SwiftShader ticks!
  const radPerPx = 0.0024 * 1.35;
  for (let i = 0; i < 3; i++) {
    const pose = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
    const diff = normAngle(targetYaw - pose.yaw);
    if (Math.abs(diff) < 0.05) return;
    const dx = -diff / radPerPx;
    await page.evaluate((deltaX) => {
      const canvas = document.getElementById("world-canvas");
      canvas.dispatchEvent(new MouseEvent("mousedown", { button: 2, clientX: 640, clientY: 380, bubbles: true }));
      window.dispatchEvent(new MouseEvent("mousemove", { button: 2, clientX: 640 + deltaX, clientY: 380, bubbles: true }));
      window.dispatchEvent(new MouseEvent("mouseup", { button: 2, clientX: 640 + deltaX, clientY: 380, bubbles: true }));
    }, dx);
    await waitFrames(page, 2);
  }
}

async function lookAtPoint(page, tx, tz, pitch = -0.05) {
  const pose = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  const dx = tx - pose.x;
  const dz = tz - pose.z;
  await turnYawTo(page, Math.atan2(-dx, -dz));
  const radPerPx = 0.0024 * 1.35;
  const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  const pd = pitch - p.pitch;
  if (Math.abs(pd) >= 0.05) {
    const dy = -pd / radPerPx;
    await page.evaluate((deltaY) => {
      const canvas = document.getElementById("world-canvas");
      canvas.dispatchEvent(new MouseEvent("mousedown", { button: 2, clientX: 640, clientY: 380, bubbles: true }));
      window.dispatchEvent(new MouseEvent("mousemove", { button: 2, clientX: 640, clientY: 380 + deltaY, bubbles: true }));
      window.dispatchEvent(new MouseEvent("mouseup", { button: 2, clientX: 640, clientY: 380 + deltaY, bubbles: true }));
    }, dy);
    await waitFrames(page, 2);
  }
}

async function walkTo(page, tx, tz, tol = 0.88, maxFrames = 65) {
  let prevDist = Infinity;
  let stuckFrames = 0;
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("KeyW");
  try {
    for (let f = 0; f < maxFrames; f++) {
      const pose = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
      const dx = tx - pose.x;
      const dz = tz - pose.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= tol) {
        return true;
      }
      if (dist > prevDist - 0.02) {
        stuckFrames++;
        if (stuckFrames > 6) {
          throw new Error(`walkTo(${tx}, ${tz}) blocked at (${pose.x.toFixed(2)}, ${pose.z.toFixed(2)})`);
        }
      } else {
        stuckFrames = 0;
      }
      prevDist = dist;
      const targetYaw = Math.atan2(-dx, -dz);
      const diff = normAngle(targetYaw - pose.yaw);
      if (Math.abs(diff) > 0.08) {
        const dxPx = -diff / (0.0024 * 1.35);
        await page.evaluate((deltaX) => {
          const canvas = document.getElementById("world-canvas");
          canvas.dispatchEvent(new MouseEvent("mousedown", { button: 2, clientX: 640, clientY: 380, bubbles: true }));
          window.dispatchEvent(new MouseEvent("mousemove", { button: 2, clientX: 640 + deltaX, clientY: 380, bubbles: true }));
          window.dispatchEvent(new MouseEvent("mouseup", { button: 2, clientX: 640 + deltaX, clientY: 380, bubbles: true }));
        }, dxPx);
      }
      await waitFrames(page, 1);
    }
  } finally {
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
  }
  const p = await page.evaluate(() => window.__REWORLD_DEBUG__.getPlayerPose());
  throw new Error(`walkTo(${tx}, ${tz}) stuck at (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
}

async function interactTarget(page, id) {
  const info = await page.evaluate((tid) => {
    return window.__REWORLD_DEBUG__.getInteractables().find((i) => i.id === tid);
  }, id);
  assert.ok(info, `Interactable ${id} not found`);
  for (let i = 0; i < 6; i++) {
    await lookAtPoint(page, info.x, info.z, -0.04);
    await waitFrames(page, 2);
    const hovered = await page.evaluate(() => window.__REWORLD_DEBUG__.getHoveredId());
    if (hovered === id) break;
    await page.keyboard.down("KeyW");
    await waitFrames(page, 2);
    await page.keyboard.up("KeyW");
    await waitFrames(page, 1);
  }
  await page.keyboard.press("KeyE");
  await waitFrames(page, 2);
  const mode = await page.evaluate(() => window.__REWORLD_DEBUG__.getMode());
  assert.equal(mode, "inspect", `Expected inspect mode for ${id}, got ${mode}`);
  console.log(`  -> inspected ${id}`);
}

const log = [];
const note = (msg) => {
  console.log(msg);
  log.push(msg);
};

const { server, url } = await startStaticServer();
const { browser } = await launchBrowser();
const errors = [];

try {
  // -------------------------------------------------------------------------
  // TEST A: Legacy v0.2 save (>4500 chars) read-only migration & zero dup
  // -------------------------------------------------------------------------
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 760 } });
  const pageA = await ctxA.newPage();
  pageA.on("pageerror", (e) => errors.push(`PAGEERROR: ${e.message}`));
  pageA.on("console", (m) => {
    if (m.type() === "error") errors.push(`CONSOLE: ${m.text()}`);
  });
  pageA.on("response", (r) => {
    if (r.status() >= 400) errors.push(`HTTP_${r.status()}: ${r.url()}`);
  });

  const longNotes = "銀鏡舊筆記-".repeat(920); // > 5500 chars
  await pageA.goto(url, { waitUntil: "domcontentloaded" });
  await pageA.evaluate((notesText) => {
    const legacy = {
      schemaVersion: 1,
      nodes: [
        {
          nodeId: "n0-arrival",
          parentId: null,
          order: 0,
          relPos: { x: 0.08, y: 0.5 },
          title: "初入晨光前庭",
          summary: "舊存檔起點",
          roomId: "forecourt",
          timestamp: 1000,
          worldSnapshot: {
            x: 0, y: 0, z: 13.6, yaw: 0, pitch: -0.05, roomId: "forecourt",
            sundialAngle: 0, forecourtGateOpen: false, shutterOpen: false,
            mirrorAngles: [1, 1], lightBeamSolved: false, scriptoriumDoorOpen: false,
            drumGlyphs: ["umb", "past", "seal"], sanctumDoorOpen: false,
            astrolabeRings: [0, 2, 6], astrolabeSolved: false,
          },
        },
      ],
      activeNodeId: "n0-arrival",
      furthestNodeId: "n0-arrival",
      furthestSnapshot: {
        x: 0, y: 0, z: 13.6, yaw: 0, pitch: -0.05, roomId: "forecourt",
        sundialAngle: 0, forecourtGateOpen: false, shutterOpen: false,
        mirrorAngles: [1, 1], lightBeamSolved: false, scriptoriumDoorOpen: false,
        drumGlyphs: ["umb", "past", "seal"], sanctumDoorOpen: false,
        astrolabeRings: [0, 2, 6], astrolabeSolved: false,
      },
      world: {
        x: 0, y: 0, z: 13.6, yaw: 0, pitch: -0.05, roomId: "forecourt",
        sundialAngle: 0, forecourtGateOpen: false, shutterOpen: false,
        mirrorAngles: [1, 1], lightBeamSolved: false, scriptoriumDoorOpen: false,
        drumGlyphs: ["umb", "past", "seal"], sanctumDoorOpen: false,
        astrolabeRings: [0, 2, 6], astrolabeSolved: false,
      },
      knowledge: {
        silverSightAwakened: false,
        pastSealObserved: false,
        entries: {},
        glyphs: {},
        playerNotes: notesText,
      },
      settings: { volume: 0.6, muted: false, sensitivity: 1.0, touchMode: "auto", quality: "standard" },
      hintTiersUsed: {},
      playTimeSec: 120,
      ended: false,
      movedOnce: true,
    };
    localStorage.setItem("reworld.v02.save", JSON.stringify(legacy));
    localStorage.setItem("reworld.v01", '{"old":true}');
  }, longNotes);

  await pageA.reload({ waitUntil: "domcontentloaded" });
  await pageA.waitForTimeout(800);
  const migCheck1 = await pageA.evaluate(() => {
    const notesRaw = localStorage.getItem("reworld.v04.notes");
    const legacyRaw = localStorage.getItem("reworld.v02.save");
    const v01 = localStorage.getItem("reworld.v01");
    return {
      notes: notesRaw ? JSON.parse(notesRaw) : null,
      legacyLen: legacyRaw ? JSON.parse(legacyRaw).knowledge.playerNotes.length : -1,
      v01,
    };
  });
  assert.equal(migCheck1.notes.pages.length, 1, "Legacy page must be created");
  assert.equal(migCheck1.notes.pages[0].title, "銀鏡聖所・舊筆記");
  assert.equal(migCheck1.notes.pages[0].body.length, longNotes.length, "Must NOT truncate >4000 chars");
  assert.equal(migCheck1.legacyLen, longNotes.length, "Legacy save must remain intact");
  assert.equal(migCheck1.v01, '{"old":true}', "v01 save untouched");

  // Reload again -> must NOT duplicate import!
  await pageA.reload({ waitUntil: "domcontentloaded" });
  await pageA.waitForTimeout(600);
  const pageCountAfterReload = await pageA.evaluate(() => JSON.parse(localStorage.getItem("reworld.v04.notes")).pages.length);
  assert.equal(pageCountAfterReload, 1, "Must NOT duplicate legacy note on reload");
  note(`PASS: Legacy reworld.v02.save (${longNotes.length} chars) migrated cleanly with 0 truncation & 0 duplicates`);
  await ctxA.close();

  // -------------------------------------------------------------------------
  // TEST B: Full real-input playthrough n0..n5 -> rewind n0 E0 guard ->
  //         E0 -> P1 -> P2 -> K(光始) -> rewind K -> K(回音始) -> T diff ->
  //         P5 -> K(影止) -> P7(水止) -> 第十三格 + J Workbench & Linked Notes
  // -------------------------------------------------------------------------
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`PAGEERROR: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`CONSOLE: ${m.text()}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(`HTTP_${r.status()}: ${r.url()}`);
  });

  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  await page.click("[data-title='start']");
  await page.waitForTimeout(400);

  // Original P1 Sundial
  await walkTo(page, 0, 10.6);
  await interactTarget(page, "sundial");
  await page.click("[data-ins='sd-next']");
  await page.click("[data-ins='sd-next']");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  // Original P2 Gallery light beam (route cleanly around Sundial at (0, 8.0))
  await walkTo(page, 2.0, 7.6);
  await walkTo(page, 0, 4.4);
  await walkTo(page, 0, -2.2);
  await walkTo(page, 5.6, -5.0);
  await interactTarget(page, "prism-shutter");
  await page.click("[data-ins='shutter-toggle']");
  await page.keyboard.press("Escape");

  await walkTo(page, 3.2, -2.8);
  await interactTarget(page, "mirror-a");
  await page.click("[data-ins='m-next']");
  await page.click("[data-ins='m-next']");
  await page.keyboard.press("Escape");

  await walkTo(page, -3.2, -2.8);
  await interactTarget(page, "mirror-b");
  for (let i = 0; i < 4; i++) await page.click("[data-ins='m-next']");
  await page.keyboard.press("Escape");

  // Original P3 Scriptorium Tri-Glyph Lock
  await walkTo(page, -8.5, -5.0);
  await walkTo(page, -13.6, -5.0);
  await walkTo(page, -15.5, -3.8);
  await interactTarget(page, "glyph-lock");
  // Initial [umb(1), past(3), seal(5)] -> target [sol(0), open(4), origin(6)]
  await page.click("[data-drum='0'][data-delta='-1']");
  await page.click("[data-drum='1'][data-delta='1']");
  await page.click("[data-drum='2'][data-delta='1']");
  await page.keyboard.press("Escape");

  // Enter Sanctum -> n4
  await walkTo(page, -10.5, -5.0);
  await walkTo(page, -5.0, -5.0);
  await walkTo(page, 0, -9.8);
  await walkTo(page, 0, -14.8);
  await page.waitForTimeout(300);

  // Rewind to n0, return to furthest (skip redundant forecourt walk here since E0 rewind check follows)
  await page.keyboard.press("KeyT");
  await page.waitForTimeout(280);
  await page.click("[data-node-id='n0-arrival']");
  await page.waitForTimeout(180);
  await page.click("[data-wt-action='confirm-rewind']");
  await page.waitForTimeout(300);
  await page.keyboard.press("KeyT");
  await page.waitForTimeout(220);
  await page.click("[data-wt-action='return-furthest']");
  await page.waitForTimeout(320);

  // Solve Astrolabe -> n5-awakened (no need to wait for P4 gate text to test E0!)
  await walkTo(page, 0, -16.8);
  await interactTarget(page, "astrolabe");
  // Rings start [0,2,6]; target [2,0,4]
  await page.click("[data-ring='0']");
  await page.click("[data-ins='ast-next']");
  await page.click("[data-ins='ast-next']");
  await page.click("[data-ring='1']");
  await page.click("[data-ins='ast-prev']");
  await page.click("[data-ins='ast-prev']");
  await page.click("[data-ring='2']");
  await page.click("[data-ins='ast-prev']");
  await page.click("[data-ins='ast-prev']");
  await page.click("[data-ins='ast-activate']");
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => window.__REWORLD_DEBUG__.getMode()), "ending");
  await page.click("[data-end='explore']");
  await page.waitForTimeout(300);
  note("PASS: Original Sanctum n0..n5 cleared via real inputs");

  // STRICT E0 REWIND CHECK: rewind to n0 AND n4 -> verify E0 CANNOT open via global ended!
  await page.keyboard.press("KeyT");
  await page.waitForTimeout(250);
  await page.click("[data-node-id='n0-arrival']");
  await page.click("[data-wt-action='confirm-rewind']");
  await page.waitForTimeout(300);
  const stN0 = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  assert.equal(stN0.ended, true);
  assert.equal(stN0.world.astrolabeSolved, false);
  assert.equal(stN0.world.e0SideDoorOpen, false);
  note("PASS: Rewound to n0 while ended=true -> astrolabeSolved=false, E0 remains closed");

  // Rewind to n4-sanctum -> physically walk to E0 side door, inspect & click -> MUST refuse with "銀樹曾經開花"!
  await page.keyboard.press("KeyT");
  await page.waitForTimeout(250);
  await page.click("[data-node-id='n4-sanctum']");
  await page.click("[data-wt-action='confirm-rewind']");
  await page.waitForTimeout(350);
  await walkTo(page, -3.2, -16.8);
  await walkTo(page, -6.8, -19.2);
  await interactTarget(page, "e0-side-door");
  await page.click("[data-ins='e0-open']");
  await page.waitForTimeout(200);
  const stN4 = await page.evaluate(() => window.__REWORLD_DEBUG__.getState());
  const toastN4 = await page.locator(".hud-toast").textContent();
  assert.equal(stN4.world.e0SideDoorOpen, false, "E0 MUST remain closed when rewound to n4");
  assert.ok(toastN4 && toastN4.includes("銀樹曾經開花"), `Expected refusal toast, got: ${toastN4}`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  note("PASS: Rewound to n4-sanctum -> physical E0 interaction refused with '銀樹曾經開花'");

  // Return to furthest (n5) -> open E0 side door!
  await page.keyboard.press("KeyT");
  await page.waitForTimeout(250);
  await page.click("[data-wt-action='return-furthest']");
  await page.waitForTimeout(350);
  await walkTo(page, -3.2, -16.8);
  await walkTo(page, -6.8, -19.2);
  await interactTarget(page, "e0-side-door");
  await page.click("[data-ins='e0-open']");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);

  // Enter Room 5: 無聲觀測庭 (Court)
  await walkTo(page, -14.0, -19.2);
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, "01-court-garden.png") });
  note("Saved evidence/v0.4.0/01-court-garden.png");

  // P1 Mirror Frame
  await walkTo(page, -16.2, -21.8);
  await interactTarget(page, "p1-mirror-frame");
  await page.click("[data-ins='p1-rivet']");
  await page.click("[data-ins='p1-notch']");
  await page.keyboard.press("Escape");

  // P2 Float Gauge -> creates c1-k-origin
  await walkTo(page, -19.8, -16.8);
  await interactTarget(page, "p2-float-gauge");
  await page.click("[data-ins='p2-up']");
  await page.click("[data-ins='p2-down']");
  await page.keyboard.press("Escape");

  // Enter Room 6: Exposure Room -> Station K (光始)
  await walkTo(page, -22.5, -25.0);
  await walkTo(page, -27.2, -25.0);
  await walkTo(page, -30.0, -24.5);
  await interactTarget(page, "p3-copper-disc");
  await page.click("[data-k-sig='sun']");
  await page.click("[data-k-edge='rise']");
  await page.click("[data-ins='k-run']");
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(OUT, "02-exposure-k-console.png") });
  note("Saved evidence/v0.4.0/02-exposure-k-console.png");
  await page.keyboard.press("Escape");

  // Rewind to K origin -> run 回音始
  await page.keyboard.press("KeyT");
  await page.waitForTimeout(250);
  await page.click("[data-wt-action='rewind-k']");
  await page.waitForTimeout(350);
  await walkTo(page, -22.5, -25.0);
  await walkTo(page, -27.2, -25.0);
  await walkTo(page, -30.0, -24.5);
  await interactTarget(page, "p3-copper-disc");
  await page.click("[data-k-sig='echo']");
  await page.click("[data-k-edge='rise']");
  await page.click("[data-ins='k-run']");
  await page.keyboard.press("Escape");

  // Open World Tree T -> 同源比較 drawer!
  await page.keyboard.press("KeyT");
  await page.waitForTimeout(350);
  await page.click("[data-wt-action='toggle-diff']");
  await page.waitForTimeout(300);
  const diffVisible = await page.locator("#wt-diff-drawer").isVisible();
  assert.equal(diffVisible, true, "同源比較 drawer must open");
  await page.screenshot({ path: join(OUT, "03-branching-tree-diff.png") });
  note("Saved evidence/v0.4.0/03-branching-tree-diff.png");
  await page.click("[data-wt-action='close']");
  await page.waitForTimeout(250);

  // Open Journal J -> Compound Workbench test (聲匣 vs 匣史) + screenshot!
  await page.keyboard.press("KeyJ");
  await page.waitForTimeout(250);
  await page.click("[data-tab='glyphs']");
  await page.waitForTimeout(200);
  await page.selectOption("#wb-left", "24");
  await page.selectOption("#wb-right", "19");
  await page.waitForTimeout(150);
  assert.ok((await page.locator(".jn-wb-name").textContent()).includes("聲匣"));
  await page.click("#wb-swap");
  await page.waitForTimeout(150);
  assert.ok((await page.locator(".jn-wb-name").textContent()).includes("匣史"));
  await page.screenshot({ path: join(OUT, "04-journal-compound-workbench.png") });
  note("Saved evidence/v0.4.0/04-journal-compound-workbench.png");

  // Test Linked Notes: create 影子, link [[回音管]], jump to create 回音管, backlink check, rename!
  await page.click("[data-tab='notes']");
  await page.waitForTimeout(200);
  await page.click("#jn-new-page");
  await page.fill("#jn-rename-input", "影子");
  await page.click("#jn-rename-save");
  await page.fill("#jn-notes-area", "第 2 拍離開。參考 [[回音管]]。");
  await page.waitForTimeout(150);
  await page.click("[data-jump-title='回音管']");
  await page.waitForTimeout(150);
  await page.fill("#jn-notes-area", "晚了兩拍。回到 [[影子]]。");
  await page.waitForTimeout(150);
  await page.click("#jn-rename-open");
  await page.fill("#jn-rename-input", "長回音管");
  await page.click("#jn-rename-save");
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(OUT, "05-journal-linked-notes.png") });
  note("Saved evidence/v0.4.0/05-journal-linked-notes.png");
  const shadowBody = await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem("reworld.v04.notes"));
    return d.pages.find((p) => p.title === "影子")?.body;
  });
  assert.ok(shadowBody.includes("[[長回音管]]"), "Rename must update wikilink in 影子");
  await page.keyboard.press("Escape");

  // P5 Developing Rack calibration
  await walkTo(page, -31.8, -24.8);
  await interactTarget(page, "p5-dev-rack");
  await page.click("[data-ins='p5-verify']");
  await page.keyboard.press("Escape");

  // Station K rewrite: 影止 -> unlocks Float Well lift!
  await walkTo(page, -30.0, -24.5);
  await interactTarget(page, "p3-copper-disc");
  await page.click("[data-k-sig='shade']");
  await page.click("[data-k-edge='fall']");
  await page.click("[data-ins='k-run']");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);

  // Enter Room 7: Lower Float Well -> Station F (水止)
  await walkTo(page, -30.0, -21.8);
  await walkTo(page, -30.0, -18.8);
  await walkTo(page, -30.0, -16.2);
  await interactTarget(page, "p7-well-gate");
  await page.click("[data-f-sig='water']");
  await page.click("[data-f-edge='fall']");
  await page.click("[data-ins='f-run']");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);

  // 13th Slot Ending!
  await walkTo(page, -30.0, -14.8);
  await interactTarget(page, "p7-thirteenth-slot");
  await page.click("[data-ins='open-13th']");
  await page.waitForTimeout(1000);
  const endMode = await page.evaluate(() => window.__REWORLD_DEBUG__.getMode());
  assert.equal(endMode, "ending", "Chapter 1 ending must open");
  const endHeading = await page.locator(".ending-card h2").textContent();
  assert.equal(endHeading, "第十三道影子");
  await page.screenshot({ path: join(OUT, "06-well-thirteenth-ending.png") });
  note("Saved evidence/v0.4.0/06-well-thirteenth-ending.png");

  assert.equal(errors.length, 0, `Errors detected: ${errors.join(" | ")}`);
  note("PASS: Chapter 1 full E2E completed with 0 console/page/404 errors!");
  writeFileSync(join(OUT, "chapter1-e2e.txt"), log.join("\n") + "\n", "utf8");
  await ctx.close();
} finally {
  await browser.close();
  server.close();
}
