import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BRANCH_COMPOUNDS,
  BRANCH_GLYPHS,
  CHAPTER1_NEW_GLYPH_IDS,
  lookupCompound,
} from "../src/branchScript";
import {
  canOpenE0SideDoor,
  compareSiblingNodes,
  dragP2Float,
  openE0SideDoor,
  openThirteenthSlot,
  resetStationF,
  runStationF,
  runStationK,
  setP1MirrorState,
  simulateGate,
  verifyP5Calibration,
} from "../src/chapter1";
import {
  isFullscreenActive,
  isFullscreenSupported,
  toggleFullscreen,
} from "../src/fullscreen";
import { GLYPH_DEFS, GLYPH_ORDER, mirrorPairOf } from "../src/glyphs";
import {
  LEGACY_V02_SAVE_KEY,
  NOTES_KEY,
  computeLinkGraph,
  createEmptyNotesStore,
  createNotePage,
  exportNotesJSON,
  exportPageMarkdown,
  importNotesJSON,
  loadNotesStore,
  migrateLegacyV02Notes,
  renameNotePage,
  saveNotesStore,
} from "../src/notesStore";
import {
  PUZZLE1_SUNDIAL_TARGET,
  PUZZLE2_MIRROR_A_TARGET,
  PUZZLE2_MIRROR_B_TARGET,
  PUZZLE3_TARGET_GLYPHS,
  PUZZLE4_GATE_MIRROR_GLYPHS,
  PUZZLE5_TARGET_INDICES,
  activateAstrolabe,
  computeBeamPath,
  getHintForState,
  inspectClosedForecourtGate,
  isRewound,
  onEnterSanctum,
  returnToFurthest,
  rewindToNode,
  setAstrolabeRing,
  setDrumGlyph,
  setMirrorAngle,
  setPrismShutter,
  setSundialAngle,
} from "../src/puzzles";
import { SAVE_KEY, clearSave, loadGame, saveGame, type StorageLike } from "../src/save";
import { createNewGameState } from "../src/state";

function makeMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

describe("Ancient Glyph Mirror Pairs", () => {
  it("defines 8 glyphs in 4 involutive mirror pairs", () => {
    assert.equal(GLYPH_ORDER.length, 8);
    for (const id of GLYPH_ORDER) {
      const pair = mirrorPairOf(id);
      assert.notEqual(pair, id, `${id} should not mirror to itself`);
      assert.equal(mirrorPairOf(pair), id, `mirror pair of ${id} must be involutive`);
      assert.notEqual(GLYPH_DEFS[id].mirrored, GLYPH_DEFS[pair].mirrored);
    }
  });
});

describe("Complete Mainline Puzzle Flow & Rewind Semantics", () => {
  it("solves P1..P5 in order, preserves knowledge on rewind, and safely returns to furthest", () => {
    const state = createNewGameState(1000);
    assert.equal(state.nodes.length, 1);
    assert.equal(state.world.forecourtGateOpen, false);

    // P1: Wrong sundial angle does not open gate and recovers cleanly
    const wrong1 = setSundialAngle(state, 5);
    assert.equal(wrong1.solvedNow, false);
    assert.equal(state.world.forecourtGateOpen, false);
    assert.equal(getHintForState(state, 1).milestoneId, "p1");

    // P1: Correct sundial angle opens gate, awakens Silver Sight, adds Node 1
    const ok1 = setSundialAngle(state, PUZZLE1_SUNDIAL_TARGET, undefined, 2000);
    assert.equal(ok1.solvedNow, true);
    assert.equal(state.world.forecourtGateOpen, true);
    assert.equal(state.knowledge.silverSightAwakened, true);
    assert.equal(state.nodes.length, 2);
    assert.equal(state.activeNodeId, "n1-gate");

    // P2: Beam blocked when shutter closed
    assert.equal(computeBeamPath(false, 3, 5).hitReceptor, false);
    assert.equal(getHintForState(state, 2).milestoneId, "p2");
    setPrismShutter(state, true);
    setMirrorAngle(state, 0, 2); // Wrong angle
    assert.equal(state.world.lightBeamSolved, false);
    setMirrorAngle(state, 0, PUZZLE2_MIRROR_A_TARGET);
    const ok2 = setMirrorAngle(state, 1, PUZZLE2_MIRROR_B_TARGET, undefined, 3000);
    assert.equal(ok2.solvedNow, true);
    assert.equal(state.world.scriptoriumDoorOpen, true);
    assert.equal(state.nodes.length, 3);

    // P3: Wrong glyphs keep sanctum closed; correct duals unlock Node 3
    setDrumGlyph(state, 0, "umb");
    setDrumGlyph(state, 1, "seal");
    setDrumGlyph(state, 2, "mirror");
    assert.equal(state.world.sanctumDoorOpen, false);
    assert.equal(getHintForState(state, 1).milestoneId, "p3");

    // Player enters their own hypothesis before verifying
    state.knowledge.glyphs.past.guess = "往昔";

    setDrumGlyph(state, 0, PUZZLE3_TARGET_GLYPHS[0]);
    setDrumGlyph(state, 1, PUZZLE3_TARGET_GLYPHS[1]);
    const ok3 = setDrumGlyph(state, 2, PUZZLE3_TARGET_GLYPHS[2], undefined, 4000);
    assert.equal(ok3.solvedNow, true);
    assert.equal(state.world.sanctumDoorOpen, true);
    assert.equal(state.knowledge.glyphs.sol.verified, true);
    assert.equal(state.nodes.length, 4);

    // Enter Sanctum -> Node 4
    const n4 = onEnterSanctum(state, undefined, 5000);
    assert.ok(n4);
    assert.equal(state.nodes.length, 5);
    assert.equal(getHintForState(state, 1).milestoneId, "p4");

    // Move player deeper into sanctum to test furthestSnapshot preservation
    state.world.x = 1.2;
    state.world.z = -17.5;
    state.world.roomId = "sanctum";

    // P4: Rewind to Node 0 -> Forecourt gate closes again, knowledge persists!
    assert.equal(rewindToNode(state, "n0-arrival"), true);
    assert.equal(isRewound(state), true);
    assert.equal(state.world.forecourtGateOpen, false);
    assert.equal(state.knowledge.silverSightAwakened, true);
    assert.equal(state.knowledge.glyphs.past.guess, "往昔");
    assert.equal(state.nodes.length, 5, "Unlocked nodes must never be wiped by rewind");

    // Inspecting closed gate WITHOUT Silver Sight must NOT record glyphs
    const normalInspect = inspectClosedForecourtGate(state, false);
    assert.equal(normalInspect.revealed, false);
    assert.equal(state.knowledge.pastSealObserved, false);

    // Inspecting closed gate WITH Silver Sight records mirrored glyphs [past, umb, seal]
    const silverInspect = inspectClosedForecourtGate(state, true, 6000);
    assert.equal(silverInspect.revealed, true);
    assert.equal(silverInspect.newlyRecorded, true);
    assert.equal(state.knowledge.pastSealObserved, true);
    for (const g of PUZZLE4_GATE_MIRROR_GLYPHS) {
      assert.equal(state.knowledge.glyphs[g].discovered, true);
    }

    // Return to furthest progress -> back in Sanctum with all doors open AND pastSealObserved preserved!
    assert.equal(returnToFurthest(state), true);
    assert.equal(isRewound(state), false);
    assert.equal(state.world.forecourtGateOpen, true);
    assert.equal(state.world.sanctumDoorOpen, true);
    assert.equal(state.world.roomId, "sanctum");
    assert.equal(state.knowledge.pastSealObserved, true);
    assert.equal(getHintForState(state, 3).milestoneId, "p5");

    // P5: Wrong astrolabe alignment refuses to activate
    setAstrolabeRing(state, 0, 1);
    assert.equal(activateAstrolabe(state).solvedNow, false);
    assert.equal(state.ended, false);

    // Correct alignment [now, sol, open] -> Ending!
    setAstrolabeRing(state, 0, PUZZLE5_TARGET_INDICES[0]);
    setAstrolabeRing(state, 1, PUZZLE5_TARGET_INDICES[1]);
    setAstrolabeRing(state, 2, PUZZLE5_TARGET_INDICES[2]);
    const ok5 = activateAstrolabe(state, undefined, 7000);
    assert.equal(ok5.solvedNow, true);
    assert.equal(state.ended, true);
    assert.equal(state.world.astrolabeSolved, true);
    assert.equal(state.nodes.length, 6);
  });

  it("isolates save key from reworld.v01* and preserves corrupted data safely", () => {
    const store = makeMemoryStorage();
    store.setItem("reworld.v01", '{"legacy":true}');
    store.setItem("reworld.v01.meta", '{"meta":true}');
    store.setItem("reworld.v01.backup", '{"backup":true}');

    const state = createNewGameState(1234);
    state.knowledge.playerNotes = "鏡像對偶筆記";
    assert.equal(saveGame(state, store), true);
    assert.equal(SAVE_KEY, "reworld.v045.save");

    const loaded = loadGame(store);
    assert.equal(loaded.ok, true);
    assert.equal(loaded.hasSave, true);
    if (loaded.ok && loaded.state) {
      assert.equal(loaded.state.knowledge.playerNotes, "鏡像對偶筆記");
    }

    // Legacy keys untouched
    assert.equal(store.getItem("reworld.v01"), '{"legacy":true}');
    assert.equal(store.getItem("reworld.v01.meta"), '{"meta":true}');
    assert.equal(store.getItem("reworld.v01.backup"), '{"backup":true}');

    // Clearing v0.4.5 save leaves legacy keys intact
    clearSave(store);
    assert.equal(store.getItem("reworld.v045.save"), null);
    assert.equal(store.getItem("reworld.v01"), '{"legacy":true}');

    // Corrupted save is reported without overwriting
    store.setItem("reworld.v045.save", "{broken-json");
    const bad = loadGame(store);
    assert.equal(bad.ok, false);
    assert.equal(store.getItem("reworld.v045.save"), "{broken-json");
  });

  it("loads v0.2.0 saves seamlessly with default touchMode & quality and round-trips v0.2.1 settings", () => {
    const store = makeMemoryStorage();
    const legacyV020 = createNewGameState(5000);
    // Simulate a v0.2.0 save missing touchMode and quality
    const raw = JSON.parse(JSON.stringify(legacyV020));
    delete raw.settings.touchMode;
    delete raw.settings.quality;
    store.setItem(SAVE_KEY, JSON.stringify(raw));

    const loaded = loadGame(store);
    assert.equal(loaded.ok, true);
    if (loaded.ok && loaded.state) {
      assert.equal(loaded.state.settings.touchMode, "auto");
      assert.equal(loaded.state.settings.quality, "standard");
      loaded.state.settings.touchMode = "on";
      loaded.state.settings.quality = "smooth";
      loaded.state.settings.sensitivity = 1.6;
      saveGame(loaded.state, store);
    }

    const reloaded = loadGame(store);
    assert.equal(reloaded.ok, true);
    if (reloaded.ok && reloaded.state) {
      assert.equal(reloaded.state.settings.touchMode, "on");
      assert.equal(reloaded.state.settings.quality, "smooth");
      assert.equal(reloaded.state.settings.sensitivity, 1.6);
    }
  });
});

describe("Fullscreen API Helper & iOS Fallback", () => {
  it("enters/exits standard fullscreen and silently tolerates rejected orientation lock", async () => {
    let lockCalledWith = "";
    const fakeState = {
      fullscreenElement: null as Element | null,
      fullscreenEnabled: true,
      documentElement: {
        async requestFullscreen() {
          fakeState.fullscreenElement = {} as Element;
        },
      },
      async exitFullscreen() {
        fakeState.fullscreenElement = null;
      },
    };
    const fakeDoc = fakeState as unknown as Document;

    const fakeScreen = {
      orientation: {
        async lock(dir: string) {
          lockCalledWith = dir;
          throw new Error("orientation lock denied");
        },
      },
    };

    assert.equal(isFullscreenSupported(fakeDoc), true);
    const enter = await toggleFullscreen({ isTouch: true, doc: fakeDoc, screenObj: fakeScreen });
    assert.deepEqual(enter, { ok: true, active: true, iosFallback: false });
    assert.equal(lockCalledWith, "landscape");
    assert.equal(isFullscreenActive(fakeDoc), true);

    const exit = await toggleFullscreen({ isTouch: true, doc: fakeDoc, screenObj: fakeScreen });
    assert.deepEqual(exit, { ok: true, active: false, iosFallback: false });
    assert.equal(isFullscreenActive(fakeDoc), false);
  });

  it("supports webkit prefix fallback cleanly", async () => {
    const fakeState = {
      webkitFullscreenElement: null as Element | null,
      webkitFullscreenEnabled: true,
      documentElement: {
        async webkitRequestFullscreen() {
          fakeState.webkitFullscreenElement = {} as Element;
        },
      },
      async webkitExitFullscreen() {
        fakeState.webkitFullscreenElement = null;
      },
    };
    const fakeDoc = fakeState as unknown as Document;

    assert.equal(isFullscreenSupported(fakeDoc), true);
    const enter = await toggleFullscreen({ isTouch: false, doc: fakeDoc });
    assert.deepEqual(enter, { ok: true, active: true, iosFallback: false });
    const exit = await toggleFullscreen({ isTouch: false, doc: fakeDoc });
    assert.deepEqual(exit, { ok: true, active: false, iosFallback: false });
  });

  it("returns iosFallback without throwing when Fullscreen API is unavailable", async () => {
    const iosDoc = {
      fullscreenElement: null,
      fullscreenEnabled: false,
      webkitFullscreenEnabled: false,
      documentElement: {},
    } as unknown as Document;

    assert.equal(isFullscreenSupported(iosDoc), false);
    const res = await toggleFullscreen({ isTouch: true, doc: iosDoc });
    assert.deepEqual(res, { ok: false, active: false, iosFallback: true });
  });
});

describe("Branch Script (枝刻文) Integrity", () => {
  it("matches 35 roots, 24 ordered compounds, legacy 8 indices, and symmetric pairs", () => {
    assert.equal(BRANCH_GLYPHS.length, 35);
    assert.equal(BRANCH_COMPOUNDS.length, 24);
    assert.equal(CHAPTER1_NEW_GLYPH_IDS.length, 8);

    const legacyIndices = BRANCH_GLYPHS.filter((g) => g.legacyIndex !== undefined)
      .map((g) => g.legacyIndex!)
      .sort((a, b) => a - b);
    assert.deepEqual(legacyIndices, [0, 1, 2, 3, 4, 5, 6, 7]);

    const byId = new Map(BRANCH_GLYPHS.map((g) => [g.id, g]));
    for (const g of BRANCH_GLYPHS) {
      if (g.pair) {
        assert.equal(byId.get(g.pair)?.pair, g.id);
      }
    }

    // Order sensitivity: 聲匣 (24,19) vs 匣史 (19,24)
    assert.equal(lookupCompound(24, 19)?.name, "聲匣");
    assert.equal(lookupCompound(19, 24)?.name, "匣史");
    // Unregistered pair returns null ("尚未辨義")
    assert.equal(lookupCompound(6, 2), null);
    assert.equal(lookupCompound(2, 6)?.name, "留影");
  });
});

describe("Chapter 1《第十三道影子》Causal Verification & E0 Guard", () => {
  it("matches verify.py 4-beat truth table with unique solutions 影止 (K) and 水止 (F)", () => {
    const kCases: [
      "sun" | "shade" | "echo",
      "rise" | "fall",
      boolean,
      boolean,
    ][] = [
      ["sun", "rise", false, true],
      ["sun", "fall", true, false],
      ["shade", "rise", false, true],
      ["shade", "fall", true, true],
      ["echo", "rise", true, false],
      ["echo", "fall", true, false],
    ];
    for (const [sig, edge, expPrint, expHook] of kCases) {
      const r = simulateGate("K", sig, edge);
      assert.equal(r.printKept, expPrint, `K ${sig} ${edge} print`);
      assert.equal(r.hookCaught, expHook, `K ${sig} ${edge} hook`);
    }
    const fCases: ["shade" | "water", "rise" | "fall", boolean, boolean][] = [
      ["shade", "rise", false, true],
      ["shade", "fall", false, true],
      ["water", "rise", false, true],
      ["water", "fall", true, true],
    ];
    for (const [sig, edge, expPrint, expHook] of fCases) {
      const r = simulateGate("F", sig, edge);
      assert.equal(r.printKept, expPrint, `F ${sig} ${edge} print`);
      assert.equal(r.hookCaught, expHook, `F ${sig} ${edge} hook`);
    }
  });

  it("blocks E0 side door when rewound to n0 even after ending is globally reached", () => {
    const state = createNewGameState(1000);
    setSundialAngle(state, PUZZLE1_SUNDIAL_TARGET);
    setPrismShutter(state, true);
    setMirrorAngle(state, 0, PUZZLE2_MIRROR_A_TARGET);
    setMirrorAngle(state, 1, PUZZLE2_MIRROR_B_TARGET);
    setDrumGlyph(state, 0, PUZZLE3_TARGET_GLYPHS[0]);
    setDrumGlyph(state, 1, PUZZLE3_TARGET_GLYPHS[1]);
    setDrumGlyph(state, 2, PUZZLE3_TARGET_GLYPHS[2]);
    onEnterSanctum(state);
    setAstrolabeRing(state, 0, PUZZLE5_TARGET_INDICES[0]);
    setAstrolabeRing(state, 1, PUZZLE5_TARGET_INDICES[1]);
    setAstrolabeRing(state, 2, PUZZLE5_TARGET_INDICES[2]);
    activateAstrolabe(state);

    assert.equal(state.ended, true);
    assert.equal(canOpenE0SideDoor(state), true);

    // Rewind to n0: global ended is still true, but E0 MUST be blocked!
    rewindToNode(state, "n0-arrival");
    assert.equal(state.ended, true);
    assert.equal(state.world.astrolabeSolved, false);
    assert.equal(canOpenE0SideDoor(state), false);
    assert.equal(openE0SideDoor(state, true).solvedNow, false);
    assert.equal(state.world.e0SideDoorOpen, false);

    // Return to furthest (n5) -> E0 opens cleanly
    returnToFurthest(state);
    assert.equal(canOpenE0SideDoor(state), true);
    assert.equal(openE0SideDoor(state, true).solvedNow, true);
    assert.equal(state.world.e0SideDoorOpen, true);
  });

  it("completes full Chapter 1 P1..P7 -> 第十三格 with zero notes, dedup, diff, and both run orders", () => {
    const state = createNewGameState(1000);
    setSundialAngle(state, PUZZLE1_SUNDIAL_TARGET);
    setPrismShutter(state, true);
    setMirrorAngle(state, 0, PUZZLE2_MIRROR_A_TARGET);
    setMirrorAngle(state, 1, PUZZLE2_MIRROR_B_TARGET);
    setDrumGlyph(state, 0, PUZZLE3_TARGET_GLYPHS[0]);
    setDrumGlyph(state, 1, PUZZLE3_TARGET_GLYPHS[1]);
    setDrumGlyph(state, 2, PUZZLE3_TARGET_GLYPHS[2]);
    onEnterSanctum(state);
    setAstrolabeRing(state, 0, PUZZLE5_TARGET_INDICES[0]);
    setAstrolabeRing(state, 1, PUZZLE5_TARGET_INDICES[1]);
    setAstrolabeRing(state, 2, PUZZLE5_TARGET_INDICES[2]);
    activateAstrolabe(state);
    openE0SideDoor(state, true);

    // P1
    assert.equal(setP1MirrorState(state, true, false).solvedNow, false);
    assert.equal(setP1MirrorState(state, true, true).solvedNow, true);
    // P2: float above then below marks rise & fall -> creates K origin
    assert.equal(dragP2Float(state, true).solvedNow, false);
    assert.equal(dragP2Float(state, false).solvedNow, true);
    assert.ok(state.nodes.some((n) => n.nodeId === "c1-k-origin"));

    // Test echo-rise first, rewind to K, then sun-rise (order independence + dedup)
    runStationK(state, "echo", "rise");
    const countAfterEcho = state.nodes.length;
    runStationK(state, "echo", "rise"); // duplicate run must NOT add a node
    assert.equal(state.nodes.length, countAfterEcho);
    // Blocked from fall before inner ring unlock
    assert.equal(runStationK(state, "shade", "fall").changed, false);

    rewindToNode(state, "c1-k-origin");
    runStationK(state, "sun", "rise");
    const diff = compareSiblingNodes(state, "c1-k-sun-rise", "c1-k-echo-rise");
    assert.ok(diff);
    assert.equal(diff.earliestDiffBeat, 0);

    // P5 wrong overlap rejected
    assert.equal(verifyP5Calibration(state, "C01", 1, "C03", 1).solvedNow, false);
    assert.equal(verifyP5Calibration(state, "C02", 1, "C03", 2).solvedNow, false);
    assert.equal(verifyP5Calibration(state, "C01", 1, "C03", 2).solvedNow, true);
    assert.equal(state.knowledge.innerRingUnlocked, true);

    // P6: wrong edge fails, 影止 solves
    rewindToNode(state, "c1-k-origin");
    assert.equal(runStationK(state, "sun", "fall").solvedNow, false);
    assert.equal(runStationK(state, "shade", "fall").solvedNow, true);
    assert.equal(state.world.liftUnlocked, true);

    // P7: F reset & wrong attempts recover cleanly; 水止 solves
    assert.equal(runStationF(state, "shade", "fall").solvedNow, false);
    resetStationF(state);
    assert.equal(state.world.fHasRun, false);
    assert.equal(runStationF(state, "water", "fall").solvedNow, true);
    assert.equal(state.world.fSolved, true);

    // 13th slot ending
    assert.equal(openThirteenthSlot(state).solvedNow, true);
    assert.equal(state.chapter1Ended, true);
  });
});

describe("Independent Linked Notes Store & Non-Truncating Legacy Migration", () => {
  it("migrates >4500 char reworld.v02.save playerNotes without truncation or duplicate import", () => {
    const store = makeMemoryStorage();
    const longNote = "銀鏡紀錄-".repeat(950); // > 4750 chars
    assert.ok(longNote.length > 4500);

    const legacy = createNewGameState(123);
    (legacy as unknown as { schemaVersion: number }).schemaVersion = 1;
    legacy.knowledge.playerNotes = longNote;
    store.setItem(LEGACY_V02_SAVE_KEY, JSON.stringify(legacy));

    // Game save loader migrates read-only without changing reworld.v02.save
    const loadedGame = loadGame(store);
    assert.equal(loadedGame.ok, true);
    assert.equal(loadedGame.hasSave, true);
    if (loadedGame.ok && loadedGame.state) {
      assert.equal(loadedGame.state.knowledge.playerNotes.length, longNote.length);
    }

    // Notes store migrates exact full string once
    const notes = createEmptyNotesStore();
    const first = migrateLegacyV02Notes(notes, store, 2000);
    assert.equal(first.imported, true);
    assert.equal(first.page?.title, "銀鏡聖所・舊筆記");
    assert.equal(first.page?.body, longNote);
    assert.ok(store.getItem(NOTES_KEY));

    // Second migration does NOT duplicate
    const second = migrateLegacyV02Notes(notes, store, 3000);
    assert.equal(second.imported, false);
    assert.equal(notes.pages.length, 1);

    // Legacy save remains completely untouched
    const stillLegacy = JSON.parse(store.getItem(LEGACY_V02_SAVE_KEY)!);
    assert.equal(stillLegacy.schemaVersion, 1);
    assert.equal(stillLegacy.knowledge.playerNotes.length, longNote.length);
  });

  it("handles wikilinks, dedup, backlinks, exact rename, mutual links, export/import copy, and invalid JSON", () => {
    const data = createEmptyNotesStore();
    const a = createNotePage(data, "影子", "重複提到 [[回音管]] 與 [[回音管]]，還有 [[影子]]。");
    const b = createNotePage(data, "回音管", "晚了兩拍，參考 [[影子]]。");
    const c = createNotePage(data, "回音管二號", "相似標題不可被誤改。");
    assert.ok(a.ok && b.ok && c.ok);
    if (!a.ok || !b.ok || !c.ok) return;

    const gA = computeLinkGraph(data, a.page.id)!;
    assert.equal(gA.outgoing.length, 1, "Duplicate links must be deduped");
    assert.equal(gA.outgoing[0].title, "回音管");
    assert.equal(gA.backlinks.length, 1);
    assert.equal(gA.neighbors.length, 1, "Mutual link must stay 1-hop without recursion");

    // Exact rename updates [[回音管]] without touching 回音管二號
    const rn = renameNotePage(data, b.page.id, "長回音管");
    assert.ok(rn.ok);
    assert.equal(a.page.body, "重複提到 [[長回音管]] 與 [[長回音管]]，還有 [[影子]]。");
    assert.equal(c.page.title, "回音管二號");

    // Markdown export contains wikilinks
    assert.ok(exportPageMarkdown(a.page).includes("[[長回音管]]"));

    // JSON export & import creates linked copies while keeping originals
    const exported = exportNotesJSON(data);
    const imp = importNotesJSON(data, exported, 9000);
    assert.ok(imp.ok);
    assert.equal(imp.addedCount, 3);
    const copyA = data.pages.find((p) => p.title === "影子（匯入副本）");
    assert.ok(copyA);
    assert.ok(copyA.body.includes("[[長回音管（匯入副本）]]"));

    // Invalid JSON fails cleanly
    assert.equal(importNotesJSON(data, "{bad json").ok, false);

    // Save/load round-trip
    const store = makeMemoryStorage();
    assert.equal(saveNotesStore(data, store).ok, true);
    const reloaded = loadNotesStore(store);
    assert.equal(reloaded.data.pages.length, 6);
  });
});

// =========================================================================
// RE:WORLD v0.4.5-proto — 《光與影的觀測庭》 unit tests
// =========================================================================
import {
  QUICKTEST_NOTES_KEY,
  LEGACY_V04_NOTES_KEY,
  LEGACY_V04_SAVE_KEY,
} from "../src/notesStore";
import { QUICKTEST_SAVE_KEY } from "../src/save";
import {
  CHAIR_PROJECTION_MARK,
  MAIN_MIRROR_TARGET_PITCH,
  MAIN_MIRROR_TARGET_YAW,
  SMALL_MIRROR_TARGET_PITCH,
  SMALL_MIRROR_TARGET_YAW,
  applyHybridDetent,
  createQuickTestGameState,
  isCompoundC01Formed,
  isSmallMirrorTuned,
} from "../src/observatory/state";
import { evaluateOptics } from "../src/observatory/optics";
import {
  applyObservatoryDrag,
  beginObservatoryGrab,
  endObservatoryGrab,
  finalizeWallSequence,
  flipSlide,
  insertSlideIntoProjector,
  isObservatoryInteractableAllowed,
  pickupSlide,
  pickupTool,
  rotateSlide,
  triggerIrreversibleDoorSequence,
} from "../src/observatory/interaction";

describe("v0.4.5-proto Save & Quick-Test Namespace Isolation", () => {
  it("keeps formal, quicktest, v0.4, and v0.2 keys strictly isolated", () => {
    assert.equal(SAVE_KEY, "reworld.v045.save");
    assert.equal(NOTES_KEY, "reworld.v045.notes");
    assert.equal(QUICKTEST_SAVE_KEY, "reworld.v045.quicktest");
    assert.equal(QUICKTEST_NOTES_KEY, "reworld.v045.quicktest.notes");
    assert.notEqual(SAVE_KEY, LEGACY_V04_SAVE_KEY);
    assert.notEqual(NOTES_KEY, LEGACY_V04_NOTES_KEY);

    const store = makeMemoryStorage();
    store.setItem(LEGACY_V04_SAVE_KEY, '{"marker":"v04-untouched"}');
    store.setItem(LEGACY_V02_SAVE_KEY, '{"marker":"v02-untouched"}');

    const qtState = createQuickTestGameState(5000);
    assert.equal(canOpenE0SideDoor(qtState), true, "Quick test must legitimately pass E0 guard");
    assert.equal(saveGame(qtState, store, QUICKTEST_SAVE_KEY), true);
    const formalLoaded = loadGame(store, SAVE_KEY, false);
    assert.equal(formalLoaded.ok, true);
    if (formalLoaded.ok) assert.equal(formalLoaded.state, null, "Quick test must not populate formal save");

    const qtNotes = createEmptyNotesStore();
    createNotePage(qtNotes, "測試筆記", "僅存在快速測試空間");
    assert.equal(saveNotesStore(qtNotes, store, QUICKTEST_NOTES_KEY).ok, true);
    assert.equal(loadNotesStore(store, NOTES_KEY).data.pages.length, 0);

    // Quick-test mode must NEVER trigger legacy migration
    const mig = migrateLegacyV02Notes(qtNotes, store, 6000, QUICKTEST_NOTES_KEY);
    assert.equal(mig.imported, false);
    assert.equal(store.getItem(LEGACY_V04_SAVE_KEY), '{"marker":"v04-untouched"}');
    assert.equal(store.getItem(LEGACY_V02_SAVE_KEY), '{"marker":"v02-untouched"}');
  });
});

describe("v0.4.5-proto Continuous Optics & 12 Behaviors", () => {
  it("computes continuous mirror sweep, blinds extinction, chair/slide projections, flip/rotate, wrong slides & coupler", () => {
    const s = createQuickTestGameState(1000);
    const obs = s.world.observatory;

    // 1. Turning main mirror moves end spot continuously
    obs.mainMirrorYaw = -20;
    const o1 = evaluateOptics(obs);
    obs.mainMirrorYaw = 0;
    const o2 = evaluateOptics(obs);
    assert.notEqual(o1.mainBeam.end.z, o2.mainBeam.end.z);

    // 9. Fully closing blinds extinguishes Window 1 source completely
    obs.blindsOpen = 0;
    const closedOpt = evaluateOptics(obs);
    assert.equal(closedOpt.win1Beam.active, false);
    assert.equal(closedOpt.mainBeam.active, false);
    assert.equal(closedOpt.chairProjVisible, false);

    // 8. Half-open blinds restores beam & adjusts darkness
    obs.blindsOpen = 0.55;
    obs.wallProgress = 1.0;
    obs.mainMirrorYaw = MAIN_MIRROR_TARGET_YAW;
    obs.mainMirrorPitch = MAIN_MIRROR_TARGET_PITCH;
    obs.chairPos = CHAIR_PROJECTION_MARK;
    const midOpt = evaluateOptics(obs);
    assert.equal(midOpt.chairProjVisible, true);
    assert.ok(midOpt.indoorLightLevel > 0.2 && midOpt.indoorLightLevel < 0.8);

    // 4. Sliding chair away shifts/hides chair projection
    const prevZ = midOpt.chairProjPos.z;
    obs.chairPos = 0.95;
    const farOpt = evaluateOptics(obs);
    assert.ok(farOpt.chairProjPos.z !== prevZ);

    // 5. Wrong slide STILL projects its own glyph
    pickupSlide(s, "water");
    insertSlideIntoProjector(s, "water");
    const wrongSlideOpt = evaluateOptics(obs);
    assert.equal(wrongSlideOpt.slideProjVisible, true);
    assert.equal(wrongSlideOpt.slideProjGlyphId, "G04");
    assert.equal(wrongSlideOpt.c01Aligned, false);

    // 6 & 7. Print slide flips & rotates in sync, forms C01 only when upright & unflipped
    obs.chairPos = CHAIR_PROJECTION_MARK;
    pickupSlide(s, "print");
    insertSlideIntoProjector(s, "print");
    assert.equal(evaluateOptics(obs).slideProjFlipped, true, "Initial print slide starts flipped");
    assert.equal(isCompoundC01Formed(obs), false);
    flipSlide(s, "print");
    rotateSlide(s, "print", -1); // 1 -> 0 upright
    assert.equal(isCompoundC01Formed(obs), true);
    assert.equal(evaluateOptics(obs).c01Aligned, true);

    // 10. Ordinary surface hits react (desk ink / mural / ceiling / floor hole)
    obs.mainMirrorYaw = 0; obs.mainMirrorPitch = 52;
    assert.equal(evaluateOptics(obs).ceilingChainsRevealed, true);
    obs.mainMirrorYaw = -75.1; obs.mainMirrorPitch = -6.7;
    assert.equal(evaluateOptics(obs).deskInkRevealed, true);
    obs.mainMirrorYaw = -28.2; obs.mainMirrorPitch = 5.5;
    assert.equal(evaluateOptics(obs).muralLinesRevealed, true);
    obs.mainMirrorYaw = 38.7; obs.mainMirrorPitch = -48.5;
    assert.equal(evaluateOptics(obs).holeShaftLit, true);

    // 12. Handheld bronze coupler inside beam visibly bends secondary ray
    obs.mainMirrorYaw = 0; obs.mainMirrorPitch = -2;
    pickupTool(s, "coupler");
    const cpOpt = evaluateOptics(obs, { x: -10.0, y: 5.35, z: -45.2 });
    assert.equal(cpOpt.couplerInBeam, true);
    assert.equal(cpOpt.couplerBeam.active, true);
  });

  it("supports State A / B / 15-degree near-miss / first-try zero-prerequisite State C & hybrid damping", () => {
    // Hybrid C damping rests freely between 15° ticks
    const mid = applyHybridDetent(7.2, 15);
    assert.ok(Math.abs(mid.deg - 7.2) < 0.01);

    // First-ever North entry -> direct State C with ZERO prerequisites (no B, no mural, no C01, no notes!)
    const freshC = createQuickTestGameState(2000);
    const obsC = freshC.world.observatory;
    obsC.smallMirrorYaw = SMALL_MIRROR_TARGET_YAW;
    obsC.smallMirrorPitch = SMALL_MIRROR_TARGET_PITCH;
    assert.equal(isSmallMirrorTuned(obsC), "tuned");
    triggerIrreversibleDoorSequence(freshC, {
      onChainSequenceStart: () => {},
      onCaptureThumb: () => undefined,
    });
    assert.equal(obsC.wallOutcome, "tuned");
    obsC.wallProgress = 1.0;
    const cOpt = evaluateOptics(obsC);
    assert.equal(cOpt.undergroundChannelActive, true);
    assert.equal(cOpt.poolGoldenPointActive, true);
    // Closing observation lid does NOT cut State C main slot beam
    obsC.holeLidOpen = 0;
    assert.equal(evaluateOptics(obsC).poolGoldenPointActive, true);

    // Near-miss (15° off) produces skewed weak leak instead of silent identical failure
    const nearMiss = createQuickTestGameState(3000);
    nearMiss.world.observatory.smallMirrorYaw = 15;
    nearMiss.world.observatory.smallMirrorPitch = -30;
    assert.equal(isSmallMirrorTuned(nearMiss.world.observatory), "near-miss");
    triggerIrreversibleDoorSequence(nearMiss, {
      onChainSequenceStart: () => {},
      onCaptureThumb: () => undefined,
    });
    assert.equal(nearMiss.world.observatory.wallOutcome, "near-miss");
    nearMiss.world.observatory.wallProgress = 1.0;
    const nmOpt = evaluateOptics(nearMiss.world.observatory);
    assert.equal(nmOpt.nearMissLeakVisible, true);
    assert.equal(nmOpt.poolGoldenPointActive, false);

    // Rewinding restores item locations so future coupler cannot leak back into State A
    const rw = createQuickTestGameState(4000);
    const hooks = {
      onBronzeDetent: () => {},
      onChairSlide: () => {},
      onRopePull: () => {},
      onGlassSlot: () => {},
      onLocked: () => {},
      onChainSequenceStart: () => {},
      onCaptureThumb: () => undefined,
      onToast: () => {},
    };
    rw.world.x = -15.6; // Stand outside West Door to push it open (+dx)
    applyObservatoryDrag("obs-west-door", 120, 0, rw, hooks);
    rw.world.observatory.wallProgress = 1.0;
    finalizeWallSequence(rw);
    pickupTool(rw, "coupler");
    assert.equal(rw.world.observatory.couplerLocation, "hand");
    assert.equal(rewindToNode(rw, "obs-before-door"), true);
    assert.equal(rw.world.observatory.wallProgress, 0);
    assert.equal(rw.world.observatory.couplerLocation, "alcove");
    assert.equal(rw.world.observatory.heldTool, null);
    assert.equal(evaluateOptics(rw.world.observatory).poolGoldenPointActive, false);
  });
});

describe("v0.4.5-proto-fix Regressions (P0-00, P0-02, P0-05, P0-06, P0-07, P1-01, P1-05)", () => {
  const noopHooks = {
    onBronzeDetent: () => {},
    onChairSlide: () => {},
    onRopePull: () => {},
    onGlassSlot: () => {},
    onLocked: () => {},
    onChainSequenceStart: () => {},
    onCaptureThumb: () => undefined,
    onToast: () => {},
  };

  it("P0-00: blocks Small Mirror interaction after seal and freezes optical outcome immutably", () => {
    // Sealed State B cannot be turned into C after wall deploys
    const sB = createQuickTestGameState(10000);
    triggerIrreversibleDoorSequence(sB, noopHooks);
    sB.world.observatory.wallProgress = 1.0;
    assert.equal(isObservatoryInteractableAllowed("obs-small-mirror", sB), false);
    assert.equal(beginObservatoryGrab("obs-small-mirror", sB), null);
    assert.equal(applyObservatoryDrag("obs-small-mirror", 54, 120, sB, noopHooks), false);
    assert.equal(evaluateOptics(sB.world.observatory).poolGoldenPointActive, false);

    // Even if smallMirrorYaw/Pitch were mutated directly, evaluateOptics uses frozen sealed angles!
    sB.world.observatory.smallMirrorYaw = SMALL_MIRROR_TARGET_YAW;
    sB.world.observatory.smallMirrorPitch = SMALL_MIRROR_TARGET_PITCH;
    assert.equal(evaluateOptics(sB.world.observatory).poolGoldenPointActive, false);

    // Sealed State C cannot be broken back into B after wall deploys
    const sC = createQuickTestGameState(11000);
    sC.world.observatory.smallMirrorYaw = SMALL_MIRROR_TARGET_YAW;
    sC.world.observatory.smallMirrorPitch = SMALL_MIRROR_TARGET_PITCH;
    triggerIrreversibleDoorSequence(sC, noopHooks);
    sC.world.observatory.wallProgress = 1.0;
    assert.equal(applyObservatoryDrag("obs-small-mirror", -54, 0, sC, noopHooks), false);
    sC.world.observatory.smallMirrorYaw = 45;
    assert.equal(evaluateOptics(sC.world.observatory).poolGoldenPointActive, true);
  });

  it("P0-02: cumulative raw-delta drag is segment-invariant (1/6/18/36/108 steps) and reversible", () => {
    const segCounts = [1, 6, 18, 36, 108];
    const results: number[] = [];
    for (const segs of segCounts) {
      const s = createQuickTestGameState(12000 + segs);
      s.world.observatory.mainMirrorYaw = 0;
      const sess = beginObservatoryGrab("obs-main-mirror", s)!;
      assert.ok(sess);
      const stepDx = -108 / segs;
      for (let i = 0; i < segs; i++) {
        applyObservatoryDrag("obs-main-mirror", stepDx, 0, s, noopHooks, sess);
      }
      results.push(s.world.observatory.mainMirrorYaw);
      // Reverse drag restores exact 0°
      for (let i = 0; i < segs; i++) {
        applyObservatoryDrag("obs-main-mirror", -stepDx, 0, s, noopHooks, sess);
      }
      assert.ok(Math.abs(s.world.observatory.mainMirrorYaw) < 0.01, `Reverse drag failed for ${segs} segs`);
    }
    const minVal = Math.min(...results);
    const maxVal = Math.max(...results);
    assert.ok(maxVal - minVal < 0.05, `Segment drift too large: ${results.join(", ")}`);
    assert.ok(minVal > 28 && maxVal < 32, `Expected ~30°, got ${results.join(", ")}`);

    // Also verify chair & blinds accept tiny 1px steps without dropping deltas
    const s2 = createQuickTestGameState(13000);
    s2.world.observatory.chairPos = 0.2;
    const chairSess = beginObservatoryGrab("obs-chair", s2)!;
    for (let i = 0; i < 100; i++) applyObservatoryDrag("obs-chair", 0, 1, s2, noopHooks, chairSess);
    assert.ok(s2.world.observatory.chairPos > 0.35, `Slow chair drag stuck: ${s2.world.observatory.chairPos}`);
  });

  it("P0-05: active 3-tier hints after E0 stay strictly in v0.4.5 Observatory (zero v0.4.0 leaks)", () => {
    const s = createQuickTestGameState(14000);
    s.world.e0SideDoorOpen = true;
    const rooms = ["courtyard", "optics", "sunken", "echo"] as const;
    const forbidden = ["鏡框印版", "單鉚釘", "白陶浮尺", "銅盤", "四拍", "留影槽", "齒痕槽", "第十三格"];
    for (const r of rooms) {
      s.world.roomId = r;
      for (const tier of [1, 2, 3] as const) {
        const h = getHintForState(s, tier);
        for (const bad of forbidden) {
          assert.equal(h.text.includes(bad), false, `Hint leaked v0.4.0 term "${bad}" in ${r} tier ${tier}`);
        }
      }
    }
  });

  it("P0-06 & P1-01: pre-door snapshot keeps westDoorOpen=0 & live pose; West Door drags open and closed", () => {
    const s = createQuickTestGameState(15000);
    s.world.x = -15.6;
    s.world.y = 4.0;
    s.world.z = -49.0;
    s.world.roomId = "optics";
    let seqCount = 0;
    const hooks = { ...noopHooks, onChainSequenceStart: () => { seqCount++; } };

    // Grab from outside (-15.6 < -14.8 => doorSign = +1)
    const sess = beginObservatoryGrab("obs-west-door", s, { playerX: s.world.x })!;
    applyObservatoryDrag("obs-west-door", 240, 0, s, hooks, sess);
    assert.ok(s.world.observatory.westDoorOpen >= 0.99);
    assert.equal(seqCount, 1);

    // Reverse drag closes door back to 0 without re-triggering counterweight!
    applyObservatoryDrag("obs-west-door", -240, 0, s, hooks, sess);
    assert.equal(s.world.observatory.westDoorOpen, 0);
    assert.equal(seqCount, 1);

    // Re-open door again -> still only 1 trigger; finalize wall so activeNodeId advances
    applyObservatoryDrag("obs-west-door", 240, 0, s, hooks, sess);
    assert.ok(s.world.observatory.westDoorOpen >= 0.99);
    assert.equal(seqCount, 1);
    s.world.observatory.wallProgress = 1.0;
    finalizeWallSequence(s);

    // Rewind to pre-door snapshot -> westDoorOpen === 0 and exact pre-touch pose (-15.6, -49.0)!
    assert.equal(rewindToNode(s, "obs-before-door"), true);
    assert.equal(s.world.observatory.westDoorOpen, 0);
    assert.ok(Math.abs(s.world.x - -15.6) < 0.01);
    assert.ok(Math.abs(s.world.z - -49.0) < 0.01);
  });

  it("P0-07 & P1-05: near-miss retry preserves tuning point, updates activeNodeId, and links unique neutral titles", () => {
    const s = createQuickTestGameState(16000);
    // 1. Arrive in courtyard
    s.world.roomId = "courtyard";
    s.world.observatory.courtyardNodeCreated = true;
    const ctNode = s.nodes.find((n) => n.nodeId === "n5-awakened")!;
    assert.ok(ctNode);

    // 2. Ordinary West Door -> State B
    const d1 = beginObservatoryGrab("obs-west-door", s, { playerX: -15.6 })!;
    applyObservatoryDrag("obs-west-door", 200, 0, s, noopHooks, d1);
    s.world.observatory.wallProgress = 1.0;
    finalizeWallSequence(s);
    const nodeB = s.activeNodeId;
    assert.ok(nodeB.startsWith("obs-after-wall-"));

    // 3. Rewind to pre-door / n5, enter North route, tune Small Mirror to near-miss (15°, -30°)
    assert.equal(rewindToNode(s, "obs-before-door"), true);
    s.world.roomId = "optics";
    const sm1 = beginObservatoryGrab("obs-small-mirror", s)!;
    // Start is (15, 0); drag dy = 120 => pitch = -30° (near-miss!)
    applyObservatoryDrag("obs-small-mirror", 0, 120, s, noopHooks, sm1);
    endObservatoryGrab(sm1, s, noopHooks);
    const tuneNode1 = s.world.observatory.northAttemptNodeId!;
    assert.ok(tuneNode1 && tuneNode1.startsWith("obs-north-tune-"));
    assert.equal(s.activeNodeId, tuneNode1);

    // Push West Door -> near-miss post-wall node
    const d2 = beginObservatoryGrab("obs-west-door", s, { playerX: -13.5 })!;
    applyObservatoryDrag("obs-west-door", -200, 0, s, noopHooks, d2);
    s.world.observatory.wallProgress = 1.0;
    finalizeWallSequence(s);
    const nodeNearMiss = s.activeNodeId;
    assert.notEqual(nodeNearMiss, nodeB);
    assert.equal(s.world.observatory.wallOutcome, "near-miss");

    // 4. Rewind 1 click to tuneNode1 -> Small Mirror STILL at (15°, -30°)! Tweak yaw -> 0° -> State C!
    assert.equal(rewindToNode(s, tuneNode1), true);
    assert.ok(Math.abs(s.world.observatory.smallMirrorPitch - -30) < 1);
    const sm2 = beginObservatoryGrab("obs-small-mirror", s)!;
    applyObservatoryDrag("obs-small-mirror", 54, 0, s, noopHooks, sm2); // 15° -> ~0°
    endObservatoryGrab(sm2, s, noopHooks);
    const tuneNode2 = s.world.observatory.northAttemptNodeId!;
    assert.notEqual(tuneNode2, tuneNode1, "Branched tuning node must stay read-only!");

    const d3 = beginObservatoryGrab("obs-west-door", s, { playerX: -13.5 })!;
    applyObservatoryDrag("obs-west-door", -200, 0, s, noopHooks, d3);
    s.world.observatory.wallProgress = 1.0;
    finalizeWallSequence(s);
    const nodeC = s.activeNodeId;
    assert.ok(nodeC.startsWith("obs-after-wall-"));
    assert.equal(s.world.observatory.wallOutcome, "tuned");
    assert.equal(evaluateOptics(s.world.observatory).poolGoldenPointActive, true);

    // P1-05: Every Observatory node has a valid parent in state.nodes and distinct neutral titles!
    const wallNodes = s.nodes.filter((n) => n.nodeId.startsWith("obs-after-wall-"));
    assert.equal(wallNodes.length, 3);
    const titles = new Set(wallNodes.map((n) => n.title));
    assert.equal(titles.size, 3, `Duplicate wall node titles: ${wallNodes.map((n) => n.title).join(", ")}`);
    for (const n of s.nodes) {
      if (n.parentId) {
        assert.ok(s.nodes.some((p) => p.nodeId === n.parentId), `Disconnected parent ${n.parentId} on ${n.nodeId}`);
      }
    }
  });
});
