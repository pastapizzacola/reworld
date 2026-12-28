import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isFullscreenActive,
  isFullscreenSupported,
  toggleFullscreen,
} from "../src/fullscreen";
import { GLYPH_DEFS, GLYPH_ORDER, mirrorPairOf } from "../src/glyphs";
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
    assert.equal(SAVE_KEY, "reworld.v02.save");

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

    // Clearing v0.2 save leaves legacy keys intact
    clearSave(store);
    assert.equal(store.getItem("reworld.v02.save"), null);
    assert.equal(store.getItem("reworld.v01"), '{"legacy":true}');

    // Corrupted save is reported without overwriting
    store.setItem("reworld.v02.save", "{broken-json");
    const bad = loadGame(store);
    assert.equal(bad.ok, false);
    assert.equal(store.getItem("reworld.v02.save"), "{broken-json");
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
