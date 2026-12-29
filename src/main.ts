// RE:WORLD v0.2.0 — Main game bootstrap, loop, inspection & UI orchestration
import * as THREE from "three";
import {
  playAwakeningChord,
  playBronzeDetent,
  playChainTension,
  playChairSlide,
  playChime,
  playClick,
  playCounterweightDrop,
  playDistantWaterChannel,
  playFootstep,
  playGlassSlot,
  playHeavyWallGrind,
  playLockedMechanism,
  playRewindPulse,
  playRopePull,
  playSilverSightToggle,
  playStoneSlide,
  setAudioSettings,
  unlockAudio,
} from "./audio";
import {
  canOpenE0SideDoor,
  dragP2Float,
  openE0SideDoor,
  openThirteenthSlot,
  resetStationF,
  runStationF,
  runStationK,
  setP1MirrorState,
  simulateGate,
  verifyP5Calibration,
  type GateEdge,
  type GateSignal,
} from "./chapter1";
import {
  IOS_FULLSCREEN_HINT,
  isFullscreenActive,
  onFullscreenChange,
  toggleFullscreen,
} from "./fullscreen";
import { GLYPH_DEFS, glyphByIndex, renderGlyphSVG } from "./glyphs";
import { JournalView } from "./journal";
import {
  loadNotesStore,
  migrateLegacyV02Notes,
  NOTES_KEY,
  QUICKTEST_NOTES_KEY,
  saveNotesStore,
} from "./notesStore";
import { getBranchGlyph, renderCompoundSVG } from "./branchScript";
import { buildObservatoryArchitecture } from "./observatory/architecture";
import { OBS } from "./observatory/coords";
import {
  applyObservatoryDrag,
  beginObservatoryGrab,
  endObservatoryGrab,
  finalizeWallSequence,
  flipSlide,
  GRAB_HINTS,
  insertSlideIntoProjector,
  isObservatoryInteractableAllowed,
  pickupSlide,
  pickupTool,
  placeHeldTool,
  rotateSlide,
  slideIdFromInteractable,
  triggerIrreversibleDoorSequence,
  type GrabDragSession,
} from "./observatory/interaction";
import {
  buildObservatoryMechanisms,
  getTowerSightlineAngles,
  type ObservatoryInteractable,
  type ObservatoryInteractId,
} from "./observatory/mechanisms";
import { evaluateOptics, type OpticalEvaluation } from "./observatory/optics";
import {
  addObservatoryNode,
  createQuickTestGameState,
  getChairRailZ,
  OBSERVATORY_SLIDE_IDS,
  type SlideId,
} from "./observatory/state";
import { PlayerController, isTypingInField } from "./player";
import {
  activateAstrolabe,
  cycleDrumGlyph,
  getHintForState,
  inspectClosedForecourtGate,
  isRewound,
  onEnterSanctum,
  returnToFurthest,
  rewindToNode,
  setAstrolabeRing,
  setMirrorAngle,
  setPrismShutter,
  setSundialAngle,
} from "./puzzles";
import { clearSave, loadGame, QUICKTEST_SAVE_KEY, SAVE_KEY, saveGame } from "./save";
import { buildArchitecture } from "./scene/architecture";
import {
  buildMechanisms,
  type InteractableDef,
  type InteractableId,
} from "./scene/mechanisms";
import { createSceneEnv } from "./scene/renderer";
import {
  createNewGameState,
  detectRoomId,
  discoverGlyph,
  formatPlayTime,
  getSafeSpawnForRoom,
  upsertEntry,
  type GameMode,
  type GameState,
} from "./state";
import { createTextures } from "./textures";
import { WorldTreeView } from "./timeline";
import { TouchController, resolveTouchEnabled } from "./touch";
import "./style.css";

const canvas = document.getElementById("world-canvas") as HTMLCanvasElement;
const stage = document.getElementById("game-stage") as HTMLElement;
const uiRoot = document.getElementById("ui-root") as HTMLElement;
const silverVignette = document.getElementById("silver-vignette") as HTMLElement;

const tex = createTextures();
const env = createSceneEnv(canvas);
const arch = buildArchitecture(env.scene, tex);
const mechs = buildMechanisms(env.scene, tex, arch.colliders);
const obsArch = buildObservatoryArchitecture(env.scene, tex, arch.colliders);
const obsMechs = buildObservatoryMechanisms(env.scene, tex, arch.colliders);

let activeSaveKey = SAVE_KEY;
let activeNotesKey = NOTES_KEY;

const loaded = loadGame(undefined, SAVE_KEY, true);
const quickLoaded = loadGame(undefined, QUICKTEST_SAVE_KEY, false);
let hasQuickTestSave = quickLoaded.ok && quickLoaded.hasSave && quickLoaded.state !== null;
let saveWarning = !loaded.ok ? loaded.reason : "";
let hasExistingSave = loaded.ok && loaded.hasSave && loaded.state !== null;
let state: GameState =
  loaded.ok && loaded.state ? loaded.state : createNewGameState();

// Independent multi-page linked notes store (reworld.v045.notes or reworld.v045.quicktest.notes)
let notesData = loadNotesStore(undefined, activeNotesKey).data;
migrateLegacyV02Notes(notesData, undefined, Date.now(), activeNotesKey);

// Chapter 1 UI transient selection state (does not mutate game progress until player confirms)
let kUiSignal: GateSignal = state.world.kSignal;
let kUiEdge: GateEdge = state.world.kEdge;
let fUiSignal: "shade" | "water" = state.world.fSignal;
let fUiEdge: GateEdge = state.world.fEdge;
let p5PrintCompound = "C01";
let p5PrintBeat = 1;
let p5HookCompound = "C03";
let p5HookBeat = 2;

let mode: GameMode = "title";
let silverSight = false;
let silverBlend = 0;
let hovered: InteractableDef | null = null;
let hoveredObs: ObservatoryInteractable | null = null;
let grabbingObsId: ObservatoryInteractId | null = null;
let grabSession: GrabDragSession | null = null;
let grabCamSavedPose: { x: number; y: number; z: number; yaw: number; pitch: number } | null = null;
let grabCamViewSide: "south" | "north" = "south";
let periscopeViewActive = false;
let inspectingHeld: { kind: "slide"; id: SlideId } | { kind: "rubbing" } | null = null;
let mountedGrabId: ObservatoryInteractId | null = null;
let grabDragPointerId: number | null = null;
let grabDragLastX = 0;
let grabDragLastY = 0;
let grabDragActive = false;
let obsSeqTimer = 0;
let obsWaterDelayTimer = 0;
let lastOptics: OpticalEvaluation = evaluateOptics(state.world.observatory);
let inspected: InteractableDef | null = null;
let inspectZoomOffset = 0;
let selectedAstrolabeRing: 0 | 1 | 2 = 0;
let inspectDragActive = false;
let inspectPointerId: number | null = null;
let inspectDragX = 0;
let toastText = "";
let toastTimer = 0;
let hintTierShown = 0;
let showControlsHelp = false;
let orientDismissed = false;
let iosHintVisible = false;
let readonlySave = !loaded.ok;
let autoSaveTimer = 0;
let mountedHudTouch: boolean | null = null;
let obsFpsFrames = 0;
let obsFpsAccum = 0;
let measuredFps = 0;

const worldTreeView = new WorldTreeView();
const journalView = new JournalView();

const isTouchUIActive = (): boolean => resolveTouchEnabled(state.settings.touchMode);
const isPortraitPhone = (): boolean =>
  window.innerHeight > window.innerWidth && window.innerWidth < 680;

const applyRuntimeQuality = (): void => {
  env.setQuality(state.settings.quality, isTouchUIActive());
};

const pose = {
  x: state.world.x,
  y: 1.65,
  z: state.world.z,
  yaw: state.world.yaw,
  pitch: state.world.pitch,
};

function syncPoseFromState(): void {
  pose.x = state.world.x;
  pose.y = (state.world.y ?? 0) + 1.65;
  pose.z = state.world.z;
  pose.yaw = state.world.yaw;
  pose.pitch = state.world.pitch;
}

function syncStateFromPose(): void {
  state.world.x = pose.x;
  state.world.y = Math.max(-12, pose.y - 1.65);
  state.world.z = pose.z;
  state.world.yaw = pose.yaw;
  state.world.pitch = pose.pitch;
  state.world.roomId = detectRoomId(pose.x, pose.z);
}

function persist(): void {
  if (readonlySave) return;
  syncStateFromPose();
  saveGame(state, undefined, activeSaveKey);
}

function showToast(msg: string, duration = 3.2): void {
  toastText = msg;
  toastTimer = duration;
  if (mode === "explore" || mode === "inspect") renderHUD();
}

const player = new PlayerController(
  stage,
  canvas,
  () => mode === "explore" && !grabbingObsId && !periscopeViewActive && !state.world.observatory.seatedInChair,
  () => state.settings.sensitivity,
  () => playFootstep(),
  () => {
    if (!state.movedOnce) {
      state.movedOnce = true;
      if (mode === "explore") renderHUD();
    }
  },
  // P1-02: Allow free camera look even while seated in Observation Chair!
  () => mode === "explore" && !grabbingObsId && !periscopeViewActive,
);

setAudioSettings(state.settings.volume, state.settings.muted);
applyRuntimeQuality();

const touchCtrl = new TouchController({
  isActive: () =>
    mode === "explore" &&
    isTouchUIActive() &&
    !grabbingObsId &&
    !periscopeViewActive,
  canMove: () => !state.world.observatory.seatedInChair,
  getSensitivity: () => state.settings.sensitivity,
  onMove: (forward, strafe, sprint) => {
    player.setVirtualMove(forward, strafe, sprint);
  },
  onLook: (yawDelta, pitchDelta) => {
    player.addLookDelta(yawDelta, pitchDelta);
  },
  onFirstGesture: () => {
    unlockAudio();
  },
});

// Reliable iOS Safari Web Audio unlock on first touch/pointer gesture
const unlockOnce = () => {
  unlockAudio();
};
window.addEventListener("touchstart", unlockOnce, { once: true, passive: true });
window.addEventListener("pointerdown", unlockOnce, { once: true, passive: true });
window.addEventListener("orientationchange", () => {
  setTimeout(() => {
    applyRuntimeQuality();
    if (mode === "explore") renderHUD();
  }, 120);
});
window.addEventListener("resize", () => {
  if (mode === "explore") renderHUD();
});

async function handleToggleFullscreen(): Promise<void> {
  unlockAudio();
  const res = await toggleFullscreen({ isTouch: isTouchUIActive() });
  if (res.iosFallback) {
    iosHintVisible = true;
    renderUI();
    return;
  }
  iosHintVisible = false;
  applyRuntimeQuality();
  renderUI();
}

onFullscreenChange(() => {
  if (isFullscreenActive()) {
    iosHintVisible = false;
  }
  applyRuntimeQuality();
  if (mode === "explore" || mode === "menu") {
    renderUI();
  }
});

// ---------------------------------------------------------------------------
// Mode Transitions
// ---------------------------------------------------------------------------
function setMode(next: GameMode): void {
  mode = next;
  player.clearInputs();
  touchCtrl.detach();
  mountedHudTouch = null;
  mountedGrabId = null;
  if (next !== "explore") {
    periscopeViewActive = false;
    player.releasePointerLock();
  }
  if (next === "menu") {
    hintTierShown = 0;
    showControlsHelp = false;
  }
  renderUI();
}

function startNewGame(): void {
  unlockAudio();
  activeSaveKey = SAVE_KEY;
  activeNotesKey = NOTES_KEY;
  clearSave(undefined, SAVE_KEY);
  readonlySave = false;
  saveWarning = "";
  hasExistingSave = false;
  grabbingObsId = null;
  state = createNewGameState();
  notesData = loadNotesStore(undefined, activeNotesKey).data;
  migrateLegacyV02Notes(notesData, undefined, Date.now(), activeNotesKey);
  silverSight = false;
  silverBlend = 0;
  inspected = null;
  worldTreeView.resetSelection();
  syncPoseFromState();
  setAudioSettings(state.settings.volume, state.settings.muted);
  setMode("explore");
  persist();
}

function continueGame(): void {
  unlockAudio();
  activeSaveKey = SAVE_KEY;
  activeNotesKey = NOTES_KEY;
  const fresh = loadGame(undefined, SAVE_KEY, true);
  if (fresh.ok && fresh.state) state = fresh.state;
  notesData = loadNotesStore(undefined, activeNotesKey).data;
  grabbingObsId = null;
  syncPoseFromState();
  setAudioSettings(state.settings.volume, state.settings.muted);
  setMode("explore");
}

function startQuickTest(reset = false): void {
  unlockAudio();
  activeSaveKey = QUICKTEST_SAVE_KEY;
  activeNotesKey = QUICKTEST_NOTES_KEY;
  readonlySave = false;
  saveWarning = "";
  grabbingObsId = null;
  inspected = null;
  if (reset) {
    clearSave(undefined, QUICKTEST_SAVE_KEY);
    state = createQuickTestGameState();
    saveGame(state, undefined, QUICKTEST_SAVE_KEY);
    hasQuickTestSave = true;
  } else {
    const qt = loadGame(undefined, QUICKTEST_SAVE_KEY, false);
    if (qt.ok && qt.state) {
      state = qt.state;
    } else {
      state = createQuickTestGameState();
      saveGame(state, undefined, QUICKTEST_SAVE_KEY);
      hasQuickTestSave = true;
    }
  }
  notesData = loadNotesStore(undefined, activeNotesKey).data;
  silverSight = false;
  silverBlend = 0;
  worldTreeView.resetSelection();
  syncPoseFromState();
  setAudioSettings(state.settings.volume, state.settings.muted);
  setMode("explore");
  showToast("觀測庭原型測試（獨立存檔）· 可推開眼前西牆接縫", 4.0);
}

function toggleSilverSight(): void {
  if (!state.knowledge.silverSightAwakened) {
    showToast("尚無銀光共鳴，無法切換特殊視界");
    return;
  }
  silverSight = !silverSight;
  playSilverSightToggle(silverSight);
  silverVignette.classList.toggle("is-active", silverSight);
  // If player is already inspecting the closed gate when turning ON Silver Sight, record immediately!
  if (silverSight && mode === "inspect" && inspected?.id === "forecourt-gate") {
    const res = inspectClosedForecourtGate(state, true);
    showToast(res.toast, 4.0);
    if (res.newlyRecorded) playChime(660, 0.9);
    persist();
    renderUI();
    return;
  }
  if (mode === "explore" || mode === "inspect") renderUI();
}

function handleSteleInspect(id: InteractableId): void {
  const now = Date.now();
  if (id === "stele-1") {
    discoverGlyph(state, "sol", "晨光前庭・石碑 I", now);
    upsertEntry(
      state,
      {
        id: "stele-forecourt-1",
        category: "observation",
        title: "前庭石碑 I",
        fact: "石碑繪有太陽與相同的「右向日弧」字紋，箭頭指向轉盤指標與分裂的石門，門扉之間刻著一隻銀眼。",
        source: "晨光前庭・石碑 I",
        status: "observed",
        relatedIds: ["lead-gate"],
      },
      now,
    );
    showToast("已記錄：前庭石碑 I（按 J 檢視）");
    playChime(520, 0.4);
  } else if (id === "stele-2") {
    for (const g of ["sol", "umb", "now", "past", "open", "seal", "origin", "mirror"] as const) {
      discoverGlyph(state, g, "鏡影迴廊・鏡像文法石碑 II", now);
    }
    upsertEntry(
      state,
      {
        id: "stele-mirror-grammar",
        category: "observation",
        title: "鏡像文法石碑 II",
        fact: "石碑左右並列四組字紋，中央以對稱軸隔開——右側每個字紋皆為左側的水平鏡像翻轉，對應「源↔鏡」法則。",
        source: "鏡影迴廊・石碑 II",
        status: "observed",
        relatedIds: ["place-scriptorium"],
      },
      now,
    );
    showToast("已記錄：鏡像文法石碑 II（收錄全部字紋輪廓）");
    playChime(587, 0.5);
  } else if (id === "tablet-light") {
    discoverGlyph(state, "sol", "星環書庫・光影石板", now);
    discoverGlyph(state, "umb", "星環書庫・光影石板", now);
    upsertEntry(
      state,
      {
        id: "tab-light",
        category: "observation",
        title: "圖示石板：日與弦影",
        fact: "左圖為明亮圓日（I-正），右圖為晦暗弦影（I-鏡），兩者字紋互為左右鏡像。",
        source: "星環書庫・石板 I",
        status: "observed",
        relatedIds: ["stele-mirror-grammar"],
      },
      now,
    );
    showToast("已記錄：圖示石板（光與影）");
    playChime(490, 0.35);
  } else if (id === "tablet-gate") {
    discoverGlyph(state, "open", "星環書庫・啟封石板", now);
    discoverGlyph(state, "seal", "星環書庫・啟封石板", now);
    upsertEntry(
      state,
      {
        id: "tab-gate",
        category: "observation",
        title: "圖示石板：敞門與鎖門",
        fact: "左圖為敞開拱門（III-正），右圖為橫閂閉鎖之門（III-鏡），兩者字紋互為左右鏡像。",
        source: "星環書庫・石板 II",
        status: "observed",
        relatedIds: ["stele-mirror-grammar"],
      },
      now,
    );
    showToast("已記錄：圖示石板（啟與封）");
    playChime(490, 0.35);
  } else if (id === "tablet-mirror") {
    discoverGlyph(state, "origin", "星環書庫・源鏡石板", now);
    discoverGlyph(state, "mirror", "星環書庫・源鏡石板", now);
    upsertEntry(
      state,
      {
        id: "tab-mirror",
        category: "observation",
        title: "圖示石板：本相與鏡像",
        fact: "左圖為實體圓盤（IV-正），右圖為方框倒影（IV-鏡），兩者字紋互為左右鏡像。",
        source: "星環書庫・石板 III",
        status: "observed",
        relatedIds: ["stele-mirror-grammar"],
      },
      now,
    );
    showToast("已記錄：圖示石板（源與鏡）");
    playChime(490, 0.35);
  } else if (id === "sanctum-mural") {
    discoverGlyph(state, "past", "銀樹聖壇・壁畫", now);
    upsertEntry(
      state,
      {
        id: "obs-sanctum-mural",
        category: "observation",
        title: "聖壇壁畫",
        fact: "壁畫左側繪有向左延伸的世界樹與「回溯」字紋，中央畫著尚未分裂的閉合前庭石門與三個虛線圓印，右側則標記著銀眼與鏡像對稱符號。",
        source: "銀樹聖壇・壁畫",
        status: "observed",
        relatedIds: ["lead-past-gate", "obs-silver-sight"],
      },
      now,
    );
    showToast("已記錄：聖壇壁畫（或許需要回溯至早期節點）");
    playChime(554, 0.6);
  } else if (id === "forecourt-gate") {
    const res = inspectClosedForecourtGate(state, silverSight);
    showToast(res.toast, 4.0);
    if (res.newlyRecorded) playChime(660, 0.9);
  }
  persist();
}

function enterInspect(target: InteractableDef): void {
  unlockAudio();
  inspected = target;
  inspectZoomOffset = 0;
  setMode("inspect");
  if (
    target.id === "stele-1" ||
    target.id === "stele-2" ||
    target.id === "tablet-light" ||
    target.id === "tablet-gate" ||
    target.id === "tablet-mirror" ||
    target.id === "sanctum-mural" ||
    target.id === "forecourt-gate"
  ) {
    handleSteleInspect(target.id);
    renderUI();
  }
}

function exitInspect(): void {
  inspected = null;
  inspectDragActive = false;
  setMode("explore");
}

function applySundialStep(delta: number): void {
  const thumb = state.world.forecourtGateOpen ? undefined : env.captureThumbnail();
  const res = setSundialAngle(state, state.world.sundialAngle + delta, thumb);
  playClick(420 + state.world.sundialAngle * 26);
  if (res.solvedNow) {
    playStoneSlide();
    playChime(587.33, 1.1);
    showToast(res.toast ?? "鏡紋石門已開啟", 4.5);
  }
  persist();
  renderUI();
}

function applyMirrorStep(idx: 0 | 1, delta: number): void {
  const thumb = state.world.lightBeamSolved ? undefined : env.captureThumbnail();
  const res = setMirrorAngle(state, idx, state.world.mirrorAngles[idx] + delta, thumb);
  playClick(480 + state.world.mirrorAngles[idx] * 22);
  if (res.solvedNow) {
    playStoneSlide();
    playChime(659.25, 1.2);
    showToast(res.toast ?? "光路貫通", 4.5);
  }
  persist();
  renderUI();
}

function applyDrumStep(idx: 0 | 1 | 2, delta: number): void {
  const thumb = state.world.sanctumDoorOpen ? undefined : env.captureThumbnail();
  const res = cycleDrumGlyph(state, idx, delta, thumb);
  playClick(340 + idx * 45);
  if (res.solvedNow) {
    playStoneSlide();
    playChime(740, 1.2);
    showToast(res.toast ?? "古文驗證成功", 4.5);
  }
  persist();
  renderUI();
}

function applyAstrolabeStep(delta: number): void {
  const cur = state.world.astrolabeRings[selectedAstrolabeRing];
  setAstrolabeRing(state, selectedAstrolabeRing, cur + delta);
  playClick(520 + selectedAstrolabeRing * 40);
  persist();
  renderUI();
}

function triggerAstrolabeActivate(): void {
  const thumb = env.captureThumbnail();
  const res = activateAstrolabe(state, thumb);
  if (res.solvedNow) {
    playAwakeningChord();
    showToast(res.toast ?? "銀枝重明", 5.0);
    persist();
    setTimeout(() => {
      if (state.ended) setMode("ending");
    }, 900);
  } else {
    playClick(200);
    showToast(res.toast ?? "三環未能共振");
  }
  renderUI();
}

// ---------------------------------------------------------------------------
// Input Bindings (Global Hotkeys + Inspection Direct Drag/Wheel)
// ---------------------------------------------------------------------------
window.addEventListener("keydown", (e) => {
  if (isTypingInField()) return;
  if (e.repeat) return;

  if (mode === "title") return;

  if (e.code === "Escape") {
    e.preventDefault();
    if (periscopeViewActive) {
      periscopeViewActive = false;
      renderHUD();
    } else if (inspectingHeld) {
      inspectingHeld = null;
      renderHUD();
    } else if (grabbingObsId) {
      exitGrab();
    } else if (state.world.observatory.seatedInChair) {
      state.world.observatory.seatedInChair = false;
      pose.x = OBS.CHAIR_RAIL_X + 0.85;
      pose.y = OBS.OPT_FLOOR_Y + 1.65;
      renderHUD();
    } else if (mode === "inspect") exitInspect();
    else if (mode === "tree" || mode === "journal" || mode === "menu") setMode("explore");
    else if (mode === "explore") setMode("menu");
    else if (mode === "ending") setMode("explore");
    return;
  }

  if (e.code === "KeyT") {
    if (mode === "explore" || mode === "inspect" || mode === "journal" || mode === "ending") {
      e.preventDefault();
      if (mode === "inspect") inspected = null;
      worldTreeView.resetSelection();
      setMode("tree");
    } else if (mode === "tree") {
      e.preventDefault();
      setMode("explore");
    }
    return;
  }

  if (e.code === "KeyJ") {
    if (mode === "explore" || mode === "inspect" || mode === "tree" || mode === "ending") {
      e.preventDefault();
      if (mode === "inspect") inspected = null;
      journalView.prepareOpen();
      setMode("journal");
    } else if (mode === "journal") {
      e.preventDefault();
      setMode("explore");
    }
    return;
  }

  if (e.code === "KeyF" && (mode === "explore" || mode === "inspect")) {
    e.preventDefault();
    toggleSilverSight();
    return;
  }

  if (e.code === "KeyE" && mode === "explore") {
    if (periscopeViewActive) {
      e.preventDefault();
      periscopeViewActive = false;
      renderHUD();
      return;
    }
    if (grabbingObsId) {
      e.preventDefault();
      exitGrab();
      return;
    }
    if (hoveredObs) {
      e.preventDefault();
      interactObservatory(hoveredObs);
      return;
    }
    if (hovered) {
      e.preventDefault();
      enterInspect(hovered);
      return;
    }
  }

  if (e.code === "KeyQ" && mode === "explore") {
    const obs = state.world.observatory;
    if (obs.projectorSlideId) {
      e.preventDefault();
      flipSlide(state, obs.projectorSlideId);
      playGlassSlot();
      persist();
      renderHUD();
    }
  }
});

function enterGrab(id: ObservatoryInteractId): void {
  if (!isObservatoryInteractableAllowed(id, state)) return;
  const session = beginObservatoryGrab(id, state, {
    playerX: pose.x,
    onSyncPose: syncStateFromPose,
    onCaptureThumb: () => env.captureThumbnail(),
  });
  if (!session) return;
  grabbingObsId = id;
  grabSession = session;
  grabDragActive = false;
  grabDragPointerId = null;
  inspectingHeld = null;
  if (
    id === "obs-main-mirror" ||
    id === "obs-small-mirror" ||
    id === "obs-chair" ||
    id === "obs-projector"
  ) {
    grabCamSavedPose = { ...pose };
    grabCamViewSide = "south";
  } else {
    grabCamSavedPose = null;
  }
  player.releasePointerLock();
  renderHUD();
}

function exitGrab(): void {
  if (!grabbingObsId) return;
  const prevSession = grabSession;
  grabbingObsId = null;
  grabSession = null;
  grabDragActive = false;
  grabDragPointerId = null;
  if (grabCamSavedPose) {
    pose.x = grabCamSavedPose.x;
    pose.y = grabCamSavedPose.y;
    pose.z = grabCamSavedPose.z;
    pose.yaw = grabCamSavedPose.yaw;
    pose.pitch = grabCamSavedPose.pitch;
    grabCamSavedPose = null;
  }
  endObservatoryGrab(prevSession, state, {
    onSyncPose: syncStateFromPose,
    onCaptureThumb: () => env.captureThumbnail(),
  });
  persist();
  renderHUD();
}

// Clear stuck drag pointers on window blur or tab switch (P2-02)
window.addEventListener("blur", () => {
  grabDragActive = false;
  grabDragPointerId = null;
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    grabDragActive = false;
    grabDragPointerId = null;
  }
});

const obsDragHooks = {
  onBronzeDetent: (p = 0) => playBronzeDetent(p),
  onChairSlide: () => playChairSlide(),
  onRopePull: () => playRopePull(),
  onGlassSlot: () => playGlassSlot(),
  onLocked: (dir: -1 | 1) => playLockedMechanism(dir),
  onChainSequenceStart: () => {
    obsSeqTimer = 0.01;
    playChainTension();
    setTimeout(() => playCounterweightDrop(), 520);
    setTimeout(() => playHeavyWallGrind(), 980);
  },
  onCaptureThumb: () => env.captureThumbnail(),
  onToast: (msg: string, dur = 3.2) => showToast(msg, dur),
  onSyncPose: () => syncStateFromPose(),
  onCancelGrab: (id: ObservatoryInteractId) => {
    if (grabbingObsId === id) exitGrab();
  },
};

function interactObservatory(target: ObservatoryInteractable): void {
  unlockAudio();
  if (!isObservatoryInteractableAllowed(target.id, state)) return;
  const obs = state.world.observatory;
  const sid = slideIdFromInteractable(target.id);
  if (sid) {
    pickupSlide(state, sid);
    playGlassSlot();
    showToast("已收起刻片（點擊右下刻片圖示可舉起檢視或翻轉）");
    persist();
    renderHUD();
    return;
  }
  if (target.id === "obs-rubbing") {
    obs.rubbingTaken = true;
    playGlassSlot();
    showToast("已收起臨摹拓本（點擊右下「拓本」可隨時展開對照）");
    persist();
    renderHUD();
    return;
  }
  if (target.id === "obs-hand-mirror") {
    if (obs.handMirrorLocation === "periscope" && obs.holeLidOpen > 0.45) {
      periscopeViewActive = !periscopeViewActive;
      playGlassSlot();
      renderHUD();
      return;
    }
    pickupTool(state, "handMirror");
    playGlassSlot();
    showToast("已拿起手持鏡");
    persist();
    renderHUD();
    return;
  }
  if (target.id === "obs-coupler") {
    pickupTool(state, "coupler");
    playBronzeDetent(100);
    showToast("已拿起青銅導光接頭");
    persist();
    renderHUD();
    return;
  }
  if (target.id === "obs-north-latch") {
    obs.northLatchUnlocked = true;
    obs.northDoorOpen = obs.northDoorOpen > 0.5 ? 0 : 1;
    playStoneSlide();
    showToast(obs.northDoorOpen > 0.5 ? "北側門閂已開" : "北側維修門已合");
    persist();
    renderHUD();
    return;
  }
  if (target.id === "obs-mural") {
    showToast("壁畫《觀測者的合影》", 2.8);
    return;
  }
  if (target.id === "obs-armillary-lens") {
    pose.pitch = 0.72;
    showToast("透過透鏡仰望高空", 2.6);
    return;
  }
  // Direct grab mode for continuous physical mechanisms!
  if (grabbingObsId === target.id) {
    exitGrab();
    return;
  }
  enterGrab(target.id);
}

// Clicking canvas in explore mode: interact if hovering close OR request Pointer Lock (desktop mouse only)
canvas.addEventListener("click", (e) => {
  if (e.button !== 0 || isTouchUIActive()) return;
  unlockAudio();
  if (mode !== "explore" || grabbingObsId) return;
  if (hovered && !player.pointerLocked) {
    player.requestPointerLockSafe();
  } else if (hovered && player.pointerLocked) {
    enterInspect(hovered);
  } else {
    player.requestPointerLockSafe();
  }
});

// Direct drag manipulation in Observatory Grab Mode OR Inspection Mode (mouse + touch!)
canvas.addEventListener("pointerdown", (e) => {
  if (mode === "explore" && grabbingObsId) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    unlockAudio();
    grabDragActive = true;
    grabDragPointerId = e.pointerId;
    grabDragLastX = e.clientX;
    grabDragLastY = e.clientY;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    return;
  }
  if (mode !== "inspect" || !inspected) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  e.preventDefault();
  unlockAudio();
  inspectDragActive = true;
  inspectPointerId = e.pointerId;
  inspectDragX = e.clientX;
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // ignore
  }
});

window.addEventListener("pointermove", (e) => {
  if (grabDragActive && grabbingObsId && mode === "explore") {
    if (grabDragPointerId !== null && e.pointerId !== grabDragPointerId) return;
    e.preventDefault();
    const dx = e.clientX - grabDragLastX;
    const dy = e.clientY - grabDragLastY;
    grabDragLastX = e.clientX;
    grabDragLastY = e.clientY;
    applyObservatoryDrag(grabbingObsId, dx, dy, state, obsDragHooks, grabSession);
    return;
  }
  if (!inspectDragActive || mode !== "inspect" || !inspected) return;
  if (inspectPointerId !== null && e.pointerId !== inspectPointerId) return;
  const dx = e.clientX - inspectDragX;
  if (Math.abs(dx) >= 28) {
    e.preventDefault();
    const step = dx > 0 ? 1 : -1;
    inspectDragX = e.clientX;
    if (inspected.id === "sundial") applySundialStep(step);
    else if (inspected.id === "mirror-a") applyMirrorStep(0, step);
    else if (inspected.id === "mirror-b") applyMirrorStep(1, step);
    else if (inspected.id === "astrolabe") applyAstrolabeStep(step);
  }
});

const endInspectDrag = (e: PointerEvent) => {
  if (grabDragPointerId !== null && e.pointerId === grabDragPointerId) {
    grabDragActive = false;
    grabDragPointerId = null;
    persist();
  }
  if (inspectPointerId !== null && e.pointerId !== inspectPointerId) return;
  inspectDragActive = false;
  inspectPointerId = null;
};
window.addEventListener("pointerup", endInspectDrag);
window.addEventListener("pointercancel", endInspectDrag);

canvas.addEventListener(
  "wheel",
  (e) => {
    if (mode !== "inspect") return;
    e.preventDefault();
    inspectZoomOffset = Math.max(-0.9, Math.min(1.4, inspectZoomOffset + (e.deltaY > 0 ? 0.16 : -0.16)));
  },
  { passive: false },
);

// ---------------------------------------------------------------------------
// UI Rendering
// ---------------------------------------------------------------------------
function renderSlideGlyphSvg(
  glyphId: string,
  rotation: number,
  flipped: boolean,
  size = 22,
  color = "#e8edf2",
): string {
  const g = getBranchGlyph(glyphId);
  const path = g ? g.path : "";
  const xf = `scaleX(${flipped ? -1 : 1}) rotate(${rotation * 90}deg)`;
  return `<svg viewBox="0 0 40 40" width="${size}" height="${size}" style="display:block;transform:${xf}" aria-hidden="true"><path d="${path}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function renderHUD(): void {
  const touchOn = isTouchUIActive();
  const rewound = isRewound(state);
  const fsActive = isFullscreenActive();
  const fsLabel = fsActive ? "退出全螢幕" : "全螢幕";
  const showOrient = isPortraitPhone() && !orientDismissed;
  const obs = state.world.observatory;
  const activePromptItem = hoveredObs ?? hovered;

  // Compact physical grab overlay (ZERO answer/angle/direction button windows!)
  const grabHintObj = grabbingObsId ? GRAB_HINTS[grabbingObsId] : undefined;
  const grabHintText = grabHintObj ? (touchOn ? grabHintObj.touch : grabHintObj.desktop) : "";
  const pocketSlides = OBSERVATORY_SLIDE_IDS.filter((sid) => obs.slides[sid].location === "pocket");

  let grabActionsHtml = "";
  if (periscopeViewActive) {
    grabActionsHtml += `<button class="btn-primary" data-obs-act="exit-periscope">離開潛望鏡</button>`;
  } else if (grabbingObsId) {
    if (grabbingObsId === "obs-main-mirror") {
      grabActionsHtml += `<button class="btn-ghost" data-obs-act="flip-cam">${grabCamViewSide === "south" ? "換北側視角" : "換南側視角"}</button>`;
    } else if (grabbingObsId === "obs-chair") {
      grabActionsHtml += `<button class="btn-ghost" data-obs-act="sit-toggle">${obs.seatedInChair ? "起身" : "坐下觀察"}</button>`;
    } else if (grabbingObsId === "obs-blinds") {
      grabActionsHtml += `<button class="btn-ghost" data-obs-act="blinds-latch">${obs.blindsLatched ? "鬆開繩扣" : "扣住繩扣"}</button>`;
    } else if (grabbingObsId === "obs-projector") {
      if (obs.projectorSlideId) {
        grabActionsHtml += `<button class="btn-ghost" data-obs-act="slide-rot">旋轉 90°</button>`;
        grabActionsHtml += `<button class="btn-ghost" data-obs-act="slide-flip">翻面</button>`;
        grabActionsHtml += `<button class="btn-ghost" data-obs-act="slide-eject">拔出</button>`;
      }
      for (const ps of pocketSlides) {
        const st = obs.slides[ps];
        grabActionsHtml += `<button class="btn-ghost obs-slide-btn" data-obs-insert="${ps}" title="點選或拖曳至投影架插入">${renderSlideGlyphSvg(st.glyphId, st.rotation, st.flipped, 26, "#f5e8c8")}</button>`;
      }
    } else if (grabbingObsId === "obs-hole-lid") {
      if (obs.heldTool === "handMirror") {
        grabActionsHtml += `<button class="btn-ghost" data-obs-act="insert-periscope">插入手持鏡</button>`;
      }
      if (obs.handMirrorLocation === "periscope" && obs.holeLidOpen > 0.45) {
        grabActionsHtml += `<button class="btn-ghost" data-obs-act="view-periscope">透過潛望鏡查看</button>`;
      }
    }
    grabActionsHtml += `<button class="btn-primary" data-obs-act="release">放手</button>`;
  } else if (obs.seatedInChair) {
    grabActionsHtml += `<button class="btn-primary" data-obs-act="sit-toggle">起身</button>`;
  }

  // P1-04: Interactive held-item chips with REAL Branch Script glyph SVGs & clickable rubbing!
  const slideChipsHtml = pocketSlides
    .map((sid) => {
      const st = obs.slides[sid];
      const active = inspectingHeld?.kind === "slide" && inspectingHeld.id === sid;
      return `<button class="chip-btn ${active ? "is-active" : ""}" data-inspect-slide="${sid}" aria-label="舉起刻片檢視">${renderSlideGlyphSvg(st.glyphId, st.rotation, st.flipped, 18, "#f3e8d0")}</button>`;
    })
    .join("");
  const heldChipHtml =
    obs.heldTool || pocketSlides.length || obs.rubbingTaken
      ? `<div class="obs-held-chip">
          ${obs.heldTool ? `<span>手持：${obs.heldTool === "handMirror" ? "手持鏡" : "導光接頭"}</span><button class="chip-btn" data-obs-act="place-tool">放置</button>` : ""}
          ${obs.heldTool === "coupler" ? `<button class="chip-btn" data-obs-act="rot-coupler">轉</button>` : ""}
          ${slideChipsHtml}
          ${obs.rubbingTaken ? `<button class="chip-btn ${inspectingHeld?.kind === "rubbing" ? "is-active" : ""}" data-obs-act="toggle-rubbing">拓本</button>` : ""}
        </div>`
      : "";

  // P1-04: Non-blocking in-hand glass slide / rubbing comparison viewer (works in ANY room!)
  let inHandHtml = "";
  if (inspectingHeld?.kind === "slide") {
    const st = obs.slides[inspectingHeld.id];
    if (st.location === "pocket") {
      const nearProj =
        Math.hypot(pose.x - OBS.PROJECTOR.x, pose.z - OBS.PROJECTOR.z) < 3.4 &&
        Math.abs(pose.y - 1.65 - OBS.OPT_FLOOR_Y) < 1.5;
      inHandHtml = `
        <div class="obs-inhand-card" role="region" aria-label="舉起刻片檢視">
          <div class="obs-inhand-glass">${renderSlideGlyphSvg(st.glyphId, st.rotation, st.flipped, 84, "#1c333d")}</div>
          <div class="obs-inhand-actions">
            <button class="btn-ghost" data-inhand="rot">旋轉 90°</button>
            <button class="btn-ghost" data-inhand="flip">翻面</button>
            ${nearProj ? `<button class="btn-primary" data-inhand="insert">插入投影架</button>` : ""}
            <button class="btn-ghost" data-inhand="close">收起</button>
          </div>
        </div>
      `;
    } else {
      inspectingHeld = null;
    }
  } else if (inspectingHeld?.kind === "rubbing" && obs.rubbingTaken) {
    inHandHtml = `
      <div class="obs-inhand-card" role="region" aria-label="臨摹拓本對照">
        <div class="obs-inhand-rubbing">${renderCompoundSVG(2, 6, { width: 176, color: "#4e493d", frameColor: "#5e5648" })}</div>
        <div class="obs-inhand-actions">
          <button class="btn-ghost" data-inhand="close">收起拓本</button>
        </div>
      </div>
    `;
  }

  const grabBarHtml =
    periscopeViewActive || grabbingObsId || obs.seatedInChair
      ? `<div class="obs-grab-bar">${grabHintText && !periscopeViewActive ? `<span class="obs-grab-hint">${grabHintText}</span>` : ""}<div class="obs-grab-btns">${grabActionsHtml}</div></div>`
      : "";

  // P2-02: Patch slots in place while grabbing (or during active touch) so `.obs-grab-bar` is NEVER destroyed mid-tap!
  const canPatchWhileGrabbing =
    Boolean(grabbingObsId) &&
    mountedGrabId === grabbingObsId &&
    mountedHudTouch === touchOn &&
    Boolean(uiRoot.querySelector(".obs-grab-bar")) &&
    grabbingObsId !== "obs-projector" &&
    grabbingObsId !== "obs-chair" &&
    grabbingObsId !== "obs-blinds" &&
    grabbingObsId !== "obs-hole-lid";

  const canPatchTouchIdle =
    touchOn &&
    !grabbingObsId &&
    !periscopeViewActive &&
    !obs.seatedInChair &&
    mountedHudTouch === true &&
    mountedGrabId === null &&
    Boolean(uiRoot.querySelector("#touch-pad"));

  const promptHtml =
    activePromptItem && !touchOn && !grabbingObsId && !periscopeViewActive && !obs.seatedInChair
      ? `<div class="hud-prompt"><kbd>E</kbd>${activePromptItem.label}</div>`
      : "";
  const toastHtml =
    toastTimer > 0 && toastText ? `<div class="hud-toast">${toastText}</div>` : "";
  const onboardHtml =
    !touchOn && !state.movedOnce && !activePromptItem
      ? `<div class="hud-onboard">WASD 移動 · 滑鼠或右鍵拖曳轉視角 · E 互動</div>`
      : "";
  const silverTagHtml =
    !touchOn && silverSight
      ? `<div class="hud-silver-tag">銀光視界</div>`
      : !touchOn && rewound
        ? `<div class="hud-silver-tag" style="color:var(--gold)">歷史回溯中 · T 返回</div>`
        : "";
  const orientHtml = showOrient
    ? `<div class="orient-banner" role="status"><span>建議橫放手機以獲得最佳體驗</span><button class="orient-close" data-orient-dismiss="1" aria-label="收起提示">✕</button></div>`
    : "";
  const iosHintHtml = iosHintVisible
    ? `<div class="ios-fs-banner" role="status"><span>${IOS_FULLSCREEN_HINT}</span><button class="orient-close" data-ios-hint-close="1" aria-label="關閉提示">✕</button></div>`
    : "";

  const bindObsHudActions = () => {
    // P2-02: Bind release on pointerdown (preventing canvas capture steal) AND click fallback!
    const releaseBtn = uiRoot.querySelector<HTMLButtonElement>("[data-obs-act='release']");
    if (releaseBtn) {
      let released = false;
      const doRelease = (ev: Event) => {
        ev.stopPropagation();
        if (released) return;
        released = true;
        exitGrab();
      };
      releaseBtn.addEventListener("pointerdown", doRelease);
      releaseBtn.addEventListener("click", doRelease);
    }
    uiRoot.querySelector("[data-obs-act='flip-cam']")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      grabCamViewSide = grabCamViewSide === "south" ? "north" : "south";
      mountedGrabId = null;
      renderHUD();
    });
    uiRoot.querySelector("[data-obs-act='exit-periscope']")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      periscopeViewActive = false;
      renderHUD();
    });
    uiRoot.querySelector("[data-obs-act='view-periscope']")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      exitGrab();
      periscopeViewActive = true;
      renderHUD();
    });
    uiRoot.querySelector("[data-obs-act='sit-toggle']")?.addEventListener("click", () => {
      obs.seatedInChair = !obs.seatedInChair;
      if (obs.seatedInChair) {
        grabbingObsId = null;
        grabSession = null;
        grabCamSavedPose = null;
        pose.x = OBS.CHAIR_RAIL_X;
        pose.y = OBS.OPT_FLOOR_Y + 1.28;
        pose.z = getChairRailZ(obs.chairPos);
        // P1-02: Face straight along true 3D White Tower sightline through dual bronze rings!
        const ang = getTowerSightlineAngles();
        pose.yaw = ang.yaw;
        pose.pitch = ang.pitch;
      } else {
        pose.x = OBS.CHAIR_RAIL_X + 0.9;
        pose.y = OBS.OPT_FLOOR_Y + 1.65;
      }
      persist();
      renderHUD();
    });
    uiRoot.querySelector("[data-obs-act='blinds-latch']")?.addEventListener("click", () => {
      obs.blindsLatched = !obs.blindsLatched;
      playRopePull();
      persist();
      renderHUD();
    });
    uiRoot.querySelector("[data-obs-act='slide-rot']")?.addEventListener("click", () => {
      if (obs.projectorSlideId) {
        rotateSlide(state, obs.projectorSlideId, 1);
        playGlassSlot();
        persist();
        renderHUD();
      }
    });
    uiRoot.querySelector("[data-obs-act='slide-flip']")?.addEventListener("click", () => {
      if (obs.projectorSlideId) {
        flipSlide(state, obs.projectorSlideId);
        playGlassSlot();
        persist();
        renderHUD();
      }
    });
    uiRoot.querySelector("[data-obs-act='slide-eject']")?.addEventListener("click", () => {
      if (obs.projectorSlideId) {
        pickupSlide(state, obs.projectorSlideId);
        playGlassSlot();
        persist();
        renderHUD();
      }
    });
    // P1-04: Both tap-to-insert AND drag-up-into-projector-slot work smoothly!
    uiRoot.querySelectorAll<HTMLButtonElement>("[data-obs-insert]").forEach((btn) => {
      const sid = btn.getAttribute("data-obs-insert") as SlideId;
      let startY = 0;
      let insertedByDrag = false;
      btn.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
        startY = ev.clientY;
        insertedByDrag = false;
      });
      btn.addEventListener("pointerup", (ev) => {
        if (startY - ev.clientY > 28) {
          insertedByDrag = true;
          insertSlideIntoProjector(state, sid);
          playGlassSlot();
          persist();
          renderHUD();
        }
      });
      btn.addEventListener("click", () => {
        if (insertedByDrag) return;
        insertSlideIntoProjector(state, sid);
        playGlassSlot();
        persist();
        renderHUD();
      });
    });
    uiRoot.querySelector("[data-obs-act='insert-periscope']")?.addEventListener("click", () => {
      obs.handMirrorLocation = "periscope";
      obs.heldTool = null;
      playBronzeDetent(200);
      showToast("手持鏡已插入潛望槽（可點「透過潛望鏡查看」）", 3.0);
      persist();
      renderHUD();
    });
    uiRoot.querySelector("[data-obs-act='place-tool']")?.addEventListener("click", () => {
      const fx = pose.x - Math.sin(pose.yaw) * 1.1;
      const fz = pose.z - Math.cos(pose.yaw) * 1.1;
      const floorY = Math.max(-3.0, pose.y - 1.65);
      placeHeldTool(state, fx, floorY, fz);
      playGlassSlot();
      persist();
      renderHUD();
    });
    uiRoot.querySelector("[data-obs-act='rot-coupler']")?.addEventListener("click", () => {
      obs.couplerYaw = (obs.couplerYaw + 30) % 360;
      playBronzeDetent(90);
      persist();
    });
    // P1-04: Clickable held slide chips & rubbing toggle
    uiRoot.querySelectorAll<HTMLButtonElement>("[data-inspect-slide]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const sid = btn.getAttribute("data-inspect-slide") as SlideId;
        if (inspectingHeld?.kind === "slide" && inspectingHeld.id === sid) {
          inspectingHeld = null;
        } else {
          inspectingHeld = { kind: "slide", id: sid };
        }
        renderHUD();
      });
    });
    uiRoot.querySelector("[data-obs-act='toggle-rubbing']")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      inspectingHeld = inspectingHeld?.kind === "rubbing" ? null : { kind: "rubbing" };
      renderHUD();
    });
    uiRoot.querySelector("[data-inhand='rot']")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (inspectingHeld?.kind === "slide") {
        rotateSlide(state, inspectingHeld.id, 1);
        playGlassSlot();
        persist();
        renderHUD();
      }
    });
    uiRoot.querySelector("[data-inhand='flip']")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (inspectingHeld?.kind === "slide") {
        flipSlide(state, inspectingHeld.id);
        playGlassSlot();
        persist();
        renderHUD();
      }
    });
    uiRoot.querySelector("[data-inhand='insert']")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (inspectingHeld?.kind === "slide") {
        insertSlideIntoProjector(state, inspectingHeld.id);
        inspectingHeld = null;
        playGlassSlot();
        persist();
        renderHUD();
      }
    });
    uiRoot.querySelector("[data-inhand='close']")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      inspectingHeld = null;
      renderHUD();
    });
  };

  const bindBanners = () => {
    uiRoot.querySelector("[data-orient-dismiss]")?.addEventListener("click", () => {
      orientDismissed = true;
      renderHUD();
    });
    uiRoot.querySelector("[data-ios-hint-close]")?.addEventListener("click", () => {
      iosHintVisible = false;
      renderHUD();
    });
  };

  if (canPatchWhileGrabbing) {
    const toastSlot = uiRoot.querySelector("#hud-toast-slot");
    if (toastSlot) toastSlot.innerHTML = toastHtml;
    const heldSlot = uiRoot.querySelector("#hud-held-slot");
    if (heldSlot) heldSlot.innerHTML = heldChipHtml;
    const inHandSlot = uiRoot.querySelector("#hud-inhand-slot");
    if (inHandSlot) inHandSlot.innerHTML = inHandHtml;
    return;
  }

  if (canPatchTouchIdle) {
    uiRoot.querySelector(".hud-reticle")?.classList.toggle("is-hover", Boolean(activePromptItem));
    const toastSlot = uiRoot.querySelector("#hud-toast-slot");
    if (toastSlot) toastSlot.innerHTML = toastHtml;
    const orientSlot = uiRoot.querySelector("#hud-orient-slot");
    if (orientSlot) orientSlot.innerHTML = orientHtml;
    const iosSlot = uiRoot.querySelector("#hud-ios-slot");
    if (iosSlot) iosSlot.innerHTML = iosHintHtml;
    const heldSlot = uiRoot.querySelector("#hud-held-slot");
    if (heldSlot) heldSlot.innerHTML = heldChipHtml;
    const inHandSlot = uiRoot.querySelector("#hud-inhand-slot");
    if (inHandSlot) inHandSlot.innerHTML = inHandHtml;
    bindBanners();
    bindObsHudActions();
    const interactBtn = uiRoot.querySelector<HTMLButtonElement>("[data-touch='interact']");
    if (interactBtn) {
      interactBtn.classList.toggle("is-ready", Boolean(activePromptItem));
      interactBtn.textContent = activePromptItem
        ? activePromptItem.label.replace(/^檢視|^閱讀|^操作|^抓住|^拿起|^推拉或坐上/, "互動 ")
        : "互動";
      interactBtn.disabled = !activePromptItem;
    }
    const silverBtn = uiRoot.querySelector<HTMLButtonElement>("[data-touch='silver']");
    if (silverBtn) {
      silverBtn.style.display = state.knowledge.silverSightAwakened ? "" : "none";
      silverBtn.classList.toggle("is-active", silverSight);
    }
    const treeBtn = uiRoot.querySelector<HTMLButtonElement>("[data-touch='tree']");
    if (treeBtn) {
      treeBtn.classList.toggle("is-rewound", rewound);
    }
    const fsBtn = uiRoot.querySelector<HTMLButtonElement>("[data-touch='fullscreen']");
    if (fsBtn) {
      fsBtn.textContent = fsLabel;
      fsBtn.classList.toggle("is-active", fsActive);
    }
    return;
  }

  mountedHudTouch = touchOn;
  mountedGrabId = grabbingObsId;

  if (!touchOn) {
    touchCtrl.detach();
    uiRoot.innerHTML = `
      <div class="hud-reticle ${activePromptItem ? "is-hover" : ""}"></div>
      <button class="hud-fs-btn ${fsActive ? "is-active" : ""}" data-action="fullscreen" aria-label="${fsLabel}">${fsLabel}</button>
      ${promptHtml}
      <div id="hud-toast-slot">${toastHtml}</div>
      ${silverTagHtml}
      ${onboardHtml}
      ${grabBarHtml}
      <div id="hud-held-slot">${heldChipHtml}</div>
      <div id="hud-inhand-slot">${inHandHtml}</div>
      ${orientHtml}
      ${iosHintHtml}
    `;
    uiRoot.querySelector("[data-action='fullscreen']")?.addEventListener("click", () => {
      void handleToggleFullscreen();
    });
    bindObsHudActions();
    bindBanners();
    return;
  }

  uiRoot.innerHTML = `
    ${grabbingObsId || periscopeViewActive ? "" : `<div id="touch-pad" class="touch-pad" aria-hidden="true"><div id="joy-base" class="joy-base"><div id="joy-knob" class="joy-knob"></div></div></div>`}
    <div class="hud-reticle ${activePromptItem ? "is-hover" : ""}"></div>
    <div id="hud-toast-slot">${toastHtml}</div>
    <div id="hud-orient-slot">${orientHtml}</div>
    <div id="hud-ios-slot">${iosHintHtml}</div>
    <div id="hud-held-slot">${heldChipHtml}</div>
    <div id="hud-inhand-slot">${inHandHtml}</div>
    ${grabBarHtml}
    <div class="touch-utils">
      <button class="touch-btn touch-util ${silverSight ? "is-active" : ""}" data-touch="silver" style="${state.knowledge.silverSightAwakened ? "" : "display:none"}" aria-label="銀光視界">F</button>
      <button class="touch-btn touch-util ${rewound ? "is-rewound" : ""}" data-touch="tree" aria-label="世界樹">T</button>
      <button class="touch-btn touch-util" data-touch="journal" aria-label="探索筆記">J</button>
      <button class="touch-btn touch-util ${fsActive ? "is-active" : ""}" data-touch="fullscreen" aria-label="${fsLabel}">${fsActive ? "縮" : "全"}</button>
      <button class="touch-btn touch-util" data-touch="menu" aria-label="選單">設</button>
    </div>
    ${
      grabbingObsId || periscopeViewActive
        ? ""
        : `<button class="touch-btn touch-interact ${activePromptItem ? "is-ready" : ""}" data-touch="interact" ${activePromptItem ? "" : "disabled"} aria-label="互動">${activePromptItem ? activePromptItem.label.replace(/^檢視|^閱讀|^操作|^抓住|^拿起|^推拉或坐上/, "互動 ") : "互動"}</button>`
    }
  `;

  if (!grabbingObsId && !periscopeViewActive) {
    touchCtrl.attach(
      uiRoot.querySelector("#touch-pad"),
      uiRoot.querySelector("#joy-base"),
      uiRoot.querySelector("#joy-knob"),
    );
  }

  uiRoot.querySelector("[data-touch='interact']")?.addEventListener("click", () => {
    if (hoveredObs) interactObservatory(hoveredObs);
    else if (hovered) enterInspect(hovered);
  });
  uiRoot.querySelector("[data-touch='silver']")?.addEventListener("click", () => {
    toggleSilverSight();
  });
  uiRoot.querySelector("[data-touch='tree']")?.addEventListener("click", () => {
    exitGrab();
    worldTreeView.resetSelection();
    setMode("tree");
  });
  uiRoot.querySelector("[data-touch='journal']")?.addEventListener("click", () => {
    exitGrab();
    journalView.prepareOpen();
    setMode("journal");
  });
  uiRoot.querySelector("[data-touch='fullscreen']")?.addEventListener("click", () => {
    void handleToggleFullscreen();
  });
  uiRoot.querySelector("[data-touch='menu']")?.addEventListener("click", () => {
    exitGrab();
    setMode("menu");
  });
  bindObsHudActions();
  bindBanners();
}

function renderInspectUI(): void {
  if (!inspected) return;
  const id = inspected.id;
  let controls = "";

  if (id === "sundial") {
    controls = `
      <span class="inspect-label">日晷指針</span>
      <button class="btn-ghost" data-ins="sd-prev">◀</button>
      <span class="inspect-value">${state.world.sundialAngle} / 7</span>
      <button class="btn-ghost" data-ins="sd-next">▶</button>
    `;
  } else if (id === "prism-shutter") {
    controls = `
      <span class="inspect-label">天窗遮光銅閘</span>
      <button class="btn-primary" data-ins="shutter-toggle">${state.world.shutterOpen ? "閉合銅閘" : "拉開銅閘"}</button>
    `;
  } else if (id === "mirror-a" || id === "mirror-b") {
    const idx = id === "mirror-a" ? 0 : 1;
    const deg = state.world.mirrorAngles[idx] * 45;
    controls = `
      <span class="inspect-label">${idx === 0 ? "鏡柱 A" : "鏡柱 B"}</span>
      <button class="btn-ghost" data-ins="m-prev">◀</button>
      <span class="inspect-value">${state.world.mirrorAngles[idx]} (${deg}°)</span>
      <button class="btn-ghost" data-ins="m-next">▶</button>
    `;
  } else if (id === "glyph-lock") {
    controls = [0, 1, 2]
      .map((i) => {
        const g = state.world.drumGlyphs[i];
        return `
          <div class="drum-ctl">
            <button class="btn-ghost" data-drum="${i}" data-delta="-1">◀</button>
            <span class="drum-glyph" title="${GLYPH_DEFS[g].neutralCode}">${renderGlyphSVG(g, { size: 26, color: "#DCEBFF" })}</span>
            <button class="btn-ghost" data-drum="${i}" data-delta="1">▶</button>
          </div>
        `;
      })
      .join("");
  } else if (id === "astrolabe") {
    const names = ["外環", "中環", "內環"];
    const selG = glyphByIndex(state.world.astrolabeRings[selectedAstrolabeRing]);
    controls = `
      ${names
        .map(
          (nm, i) =>
            `<button class="btn-ghost ring-tab ${selectedAstrolabeRing === i ? "is-active" : ""}" data-ring="${i}">${nm}</button>`,
        )
        .join("")}
      <button class="btn-ghost" data-ins="ast-prev">◀</button>
      <span class="drum-glyph">${renderGlyphSVG(selG, { size: 26, color: "#DCEBFF" })}</span>
      <button class="btn-ghost" data-ins="ast-next">▶</button>
      <button class="btn-accent" data-ins="ast-activate">啟動啟明鎖栓</button>
    `;
  } else if (id === "forecourt-gate") {
    controls = `
      <span class="inspect-label">${state.world.forecourtGateOpen ? "鏡紋石門（已開啟）" : "鏡紋石門（完整閉合）"}</span>
      ${
        state.knowledge.silverSightAwakened
          ? `<button class="btn-ghost" data-ins="toggle-silver">${silverSight ? "關閉銀光視界" : "開啟銀光視界 (F)"}</button>`
          : ""
      }
    `;
  } else if (id === "e0-side-door") {
    const canOpen = canOpenE0SideDoor(state);
    controls = `
      <span class="inspect-label">西側石牆接縫</span>
      <button class="btn-primary" data-ins="e0-open">${state.world.e0SideDoorOpen ? "側門已開啟" : canOpen ? "推開續篇側門" : "檢視牆縫"}</button>
      ${state.knowledge.silverSightAwakened ? `<button class="btn-ghost" data-ins="toggle-silver">${silverSight ? "關閉銀光" : "銀光視界 (F)"}</button>` : ""}
    `;
  } else if (id === "p1-mirror-frame") {
    controls = `
      <span class="inspect-label">鏡框印版（P1）</span>
      <button class="btn-ghost ${state.world.p1RivetLeft ? "is-selected" : ""}" data-ins="p1-rivet">${state.world.p1RivetLeft ? "單鉚釘：左側" : "單鉚釘：右側"}</button>
      <button class="btn-ghost ${state.world.p1NotchUp ? "is-selected" : ""}" data-ins="p1-notch">${state.world.p1NotchUp ? "缺口：朝天" : "缺口：朝下"}</button>
      <span class="inspect-value">${state.world.p1Solved ? "已校正" : "待對齊"}</span>
    `;
  } else if (id === "p2-float-gauge") {
    controls = `
      <span class="inspect-label">白陶浮尺（P2）</span>
      <button class="btn-ghost" data-ins="p2-up">推至基準線上（始）</button>
      <button class="btn-ghost" data-ins="p2-down">壓至基準線下（止）</button>
      <span class="inspect-value">始 ${state.world.p2RiseMarked ? "✓" : "○"} · 止 ${state.world.p2FallMarked ? "✓" : "○"}</span>
    `;
  } else if (id === "p3-copper-disc") {
    const unlocked = state.knowledge.innerRingUnlocked;
    const sim = state.world.kHasRun ? simulateGate("K", state.world.kSignal, state.world.kEdge) : null;
    controls = `
      <div class="c1-console">
        <div class="c1-row">
          <span class="inspect-label">銅盤 K${unlocked ? "（內圈已解鎖）" : "（僅始）"}</span>
          <button class="btn-ghost ${kUiSignal === "sun" ? "is-selected" : ""}" data-k-sig="sun">光</button>
          <button class="btn-ghost ${kUiSignal === "echo" ? "is-selected" : ""}" data-k-sig="echo">回音</button>
          <button class="btn-ghost ${kUiSignal === "shade" ? "is-selected" : ""}" data-k-sig="shade" ${unlocked ? "" : "disabled"}>影</button>
          <span class="c1-sep">|</span>
          <button class="btn-ghost ${kUiEdge === "rise" ? "is-selected" : ""}" data-k-edge="rise">始</button>
          <button class="btn-ghost ${kUiEdge === "fall" ? "is-selected" : ""}" data-k-edge="fall" ${unlocked ? "" : "disabled"}>止</button>
          <button class="btn-primary" data-ins="k-run">壓柄執行</button>
        </div>
        ${
          sim
            ? `<div class="c1-beats">${sim.beats
                .map(
                  (b) =>
                    `<span class="c1-beat ${b.gateOpen ? "is-open" : ""}"><b>${b.beat}</b> ${b.value} · ${b.eventLabel}</span>`,
                )
                .join("")}</div>`
            : ""
        }
      </div>
    `;
  } else if (id === "p5-dev-rack") {
    controls = `
      <div class="c1-console">
        <div class="c1-row">
          <span class="inspect-label">留影槽</span>
          <select id="p5-print-c">
            <option value="C01" ${p5PrintCompound === "C01" ? "selected" : ""}>C01 留影</option>
            <option value="C02" ${p5PrintCompound === "C02" ? "selected" : ""}>C02 光痕</option>
          </select>
          <select id="p5-print-b">
            ${[0, 1, 2, 3].map((b) => `<option value="${b}" ${p5PrintBeat === b ? "selected" : ""}>第 ${b} 拍</option>`).join("")}
          </select>
          <span class="inspect-label">齒痕槽</span>
          <select id="p5-hook-c">
            <option value="C03" ${p5HookCompound === "C03" ? "selected" : ""}>C03 齒痕</option>
            <option value="C02" ${p5HookCompound === "C02" ? "selected" : ""}>C02 光痕</option>
          </select>
          <select id="p5-hook-b">
            ${[0, 1, 2, 3].map((b) => `<option value="${b}" ${p5HookBeat === b ? "selected" : ""}>第 ${b} 拍</option>`).join("")}
          </select>
          <button class="btn-primary" data-ins="p5-verify">校準雙孔</button>
        </div>
      </div>
    `;
  } else if (id === "p7-well-gate") {
    const sim = state.world.fHasRun ? simulateGate("F", state.world.fSignal, state.world.fEdge) : null;
    controls = `
      <div class="c1-console">
        <div class="c1-row">
          <span class="inspect-label">浮井閘門 F</span>
          <button class="btn-ghost ${fUiSignal === "shade" ? "is-selected" : ""}" data-f-sig="shade">影</button>
          <button class="btn-ghost ${fUiSignal === "water" ? "is-selected" : ""}" data-f-sig="water">水</button>
          <span class="c1-sep">|</span>
          <button class="btn-ghost ${fUiEdge === "rise" ? "is-selected" : ""}" data-f-edge="rise">始</button>
          <button class="btn-ghost ${fUiEdge === "fall" ? "is-selected" : ""}" data-f-edge="fall">止</button>
          <button class="btn-primary" data-ins="f-run">壓柄執行</button>
          <button class="btn-ghost" data-ins="f-reset">重置</button>
        </div>
        ${
          sim
            ? `<div class="c1-beats">${sim.beats
                .map(
                  (b) =>
                    `<span class="c1-beat ${b.gateOpen ? "is-open" : ""}"><b>${b.beat}</b> ${b.value} · ${b.eventLabel}</span>`,
                )
                .join("")}</div>`
            : ""
        }
      </div>
    `;
  } else if (id === "p7-thirteenth-slot") {
    controls = `
      <span class="inspect-label">第十三格暗槽</span>
      <button class="btn-accent" data-ins="open-13th">${state.world.thirteenthOpened ? "檢視空名牌" : "將手對準凹痕"}</button>
    `;
  } else {
    controls = `<span class="inspect-label">${inspected.label}</span>`;
  }

  const toast =
    toastTimer > 0 && toastText ? `<div class="hud-toast">${toastText}</div>` : "";

  uiRoot.innerHTML = `
    ${toast}
    <div class="inspect-bar">
      <div class="inspect-controls">
        ${controls}
        <button class="btn-ghost" data-ins="close">返回</button>
      </div>
      <div class="inspect-caption">拖曳旋轉 · 滾輪縮放${state.knowledge.silverSightAwakened ? " · F 銀光視界" : ""} · Esc 返回</div>
    </div>
  `;

  uiRoot.querySelector("[data-ins='close']")?.addEventListener("click", exitInspect);
  uiRoot.querySelector("[data-ins='sd-prev']")?.addEventListener("click", () => applySundialStep(-1));
  uiRoot.querySelector("[data-ins='sd-next']")?.addEventListener("click", () => applySundialStep(1));
  uiRoot.querySelector("[data-ins='shutter-toggle']")?.addEventListener("click", () => {
    const thumb = state.world.lightBeamSolved ? undefined : env.captureThumbnail();
    const res = setPrismShutter(state, !state.world.shutterOpen, thumb);
    playClick(state.world.shutterOpen ? 560 : 320);
    if (res.solvedNow) {
      playStoneSlide();
      playChime(659.25, 1.2);
      showToast(res.toast ?? "光路貫通", 4.5);
    }
    persist();
    renderUI();
  });
  uiRoot.querySelector("[data-ins='m-prev']")?.addEventListener("click", () => {
    applyMirrorStep(inspected?.id === "mirror-a" ? 0 : 1, -1);
  });
  uiRoot.querySelector("[data-ins='m-next']")?.addEventListener("click", () => {
    applyMirrorStep(inspected?.id === "mirror-a" ? 0 : 1, 1);
  });
  uiRoot.querySelectorAll<HTMLButtonElement>("[data-drum]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-drum")) as 0 | 1 | 2;
      const delta = Number(btn.getAttribute("data-delta"));
      applyDrumStep(idx, delta);
    });
  });
  uiRoot.querySelectorAll<HTMLButtonElement>("[data-ring]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedAstrolabeRing = Number(btn.getAttribute("data-ring")) as 0 | 1 | 2;
      renderInspectUI();
    });
  });
  uiRoot.querySelector("[data-ins='ast-prev']")?.addEventListener("click", () => applyAstrolabeStep(-1));
  uiRoot.querySelector("[data-ins='ast-next']")?.addEventListener("click", () => applyAstrolabeStep(1));
  uiRoot.querySelector("[data-ins='ast-activate']")?.addEventListener("click", triggerAstrolabeActivate);
  uiRoot.querySelector("[data-ins='toggle-silver']")?.addEventListener("click", toggleSilverSight);

  // Chapter 1 inspect bindings
  uiRoot.querySelector("[data-ins='e0-open']")?.addEventListener("click", () => {
    const res = openE0SideDoor(state, silverSight);
    showToast(res.toast, 4.0);
    if (res.solvedNow) playStoneSlide();
    persist();
    renderUI();
  });
  uiRoot.querySelector("[data-ins='p1-rivet']")?.addEventListener("click", () => {
    const res = setP1MirrorState(state, !state.world.p1RivetLeft, state.world.p1NotchUp);
    playClick(460);
    showToast(res.toast, 3.6);
    if (res.solvedNow) playChime(587, 0.8);
    persist();
    renderUI();
  });
  uiRoot.querySelector("[data-ins='p1-notch']")?.addEventListener("click", () => {
    const res = setP1MirrorState(state, state.world.p1RivetLeft, !state.world.p1NotchUp);
    playClick(500);
    showToast(res.toast, 3.6);
    if (res.solvedNow) playChime(587, 0.8);
    persist();
    renderUI();
  });
  uiRoot.querySelector("[data-ins='p2-up']")?.addEventListener("click", () => {
    const res = dragP2Float(state, true, env.captureThumbnail());
    playClick(520);
    showToast(res.toast, 3.8);
    if (res.solvedNow) playChime(659, 0.9);
    persist();
    renderUI();
  });
  uiRoot.querySelector("[data-ins='p2-down']")?.addEventListener("click", () => {
    const res = dragP2Float(state, false, env.captureThumbnail());
    playClick(340);
    showToast(res.toast, 3.8);
    if (res.solvedNow) playChime(659, 0.9);
    persist();
    renderUI();
  });
  uiRoot.querySelectorAll<HTMLButtonElement>("[data-k-sig]").forEach((b) => {
    b.addEventListener("click", () => {
      kUiSignal = b.getAttribute("data-k-sig") as GateSignal;
      renderInspectUI();
    });
  });
  uiRoot.querySelectorAll<HTMLButtonElement>("[data-k-edge]").forEach((b) => {
    b.addEventListener("click", () => {
      kUiEdge = b.getAttribute("data-k-edge") as GateEdge;
      renderInspectUI();
    });
  });
  uiRoot.querySelector("[data-ins='k-run']")?.addEventListener("click", () => {
    const res = runStationK(state, kUiSignal, kUiEdge, env.captureThumbnail());
    playClick(res.solvedNow ? 660 : 310);
    if (res.solvedNow) playChime(740, 1.1);
    showToast(res.toast, 4.4);
    persist();
    renderUI();
  });
  uiRoot.querySelector<HTMLSelectElement>("#p5-print-c")?.addEventListener("change", (e) => {
    p5PrintCompound = (e.target as HTMLSelectElement).value;
  });
  uiRoot.querySelector<HTMLSelectElement>("#p5-print-b")?.addEventListener("change", (e) => {
    p5PrintBeat = Number((e.target as HTMLSelectElement).value);
  });
  uiRoot.querySelector<HTMLSelectElement>("#p5-hook-c")?.addEventListener("change", (e) => {
    p5HookCompound = (e.target as HTMLSelectElement).value;
  });
  uiRoot.querySelector<HTMLSelectElement>("#p5-hook-b")?.addEventListener("change", (e) => {
    p5HookBeat = Number((e.target as HTMLSelectElement).value);
  });
  uiRoot.querySelector("[data-ins='p5-verify']")?.addEventListener("click", () => {
    const res = verifyP5Calibration(state, p5PrintCompound, p5PrintBeat, p5HookCompound, p5HookBeat);
    if (res.solvedNow) playChime(698, 1.0);
    else playClick(280);
    showToast(res.toast, 4.2);
    persist();
    renderUI();
  });
  uiRoot.querySelectorAll<HTMLButtonElement>("[data-f-sig]").forEach((b) => {
    b.addEventListener("click", () => {
      fUiSignal = b.getAttribute("data-f-sig") as "shade" | "water";
      renderInspectUI();
    });
  });
  uiRoot.querySelectorAll<HTMLButtonElement>("[data-f-edge]").forEach((b) => {
    b.addEventListener("click", () => {
      fUiEdge = b.getAttribute("data-f-edge") as GateEdge;
      renderInspectUI();
    });
  });
  uiRoot.querySelector("[data-ins='f-run']")?.addEventListener("click", () => {
    const res = runStationF(state, fUiSignal, fUiEdge, env.captureThumbnail());
    playClick(res.solvedNow ? 660 : 310);
    if (res.solvedNow) playChime(784, 1.1);
    showToast(res.toast, 4.4);
    persist();
    renderUI();
  });
  uiRoot.querySelector("[data-ins='f-reset']")?.addEventListener("click", () => {
    resetStationF(state);
    playClick(300);
    persist();
    renderUI();
  });
  uiRoot.querySelector("[data-ins='open-13th']")?.addEventListener("click", () => {
    const res = openThirteenthSlot(state, env.captureThumbnail());
    playAwakeningChord();
    showToast(res.toast, 5.0);
    persist();
    setTimeout(() => {
      if (state.chapter1Ended) setMode("ending");
    }, 600);
  });
}

function renderTitleUI(): void {
  uiRoot.innerHTML = `
    <div class="title-screen">
      <div class="title-center">
        <h1 class="title-logo">RE:WORLD</h1>
        <p class="title-subtitle">銀鏡聖所 · 光與影的觀測庭</p>
        <div class="title-actions">
          ${hasExistingSave ? `<button class="btn-primary" data-title="continue">繼續旅程</button>` : ""}
          <button class="${hasExistingSave ? "btn-ghost" : "btn-primary"}" data-title="start">開始新旅程</button>
          <button class="btn-accent" data-title="quicktest">觀測庭原型測試</button>
          ${hasQuickTestSave ? `<button class="btn-ghost" data-title="quicktest-reset">重置測試歷史</button>` : ""}
          <button class="btn-ghost" data-title="help">操作說明</button>
          <button class="btn-ghost" data-title="settings">設定</button>
        </div>
        ${saveWarning ? `<div class="title-warn">${saveWarning}</div>` : ""}
      </div>
    </div>
  `;
  uiRoot.querySelector("[data-title='start']")?.addEventListener("click", startNewGame);
  uiRoot.querySelector("[data-title='continue']")?.addEventListener("click", continueGame);
  uiRoot.querySelector("[data-title='quicktest']")?.addEventListener("click", () => startQuickTest(false));
  uiRoot.querySelector("[data-title='quicktest-reset']")?.addEventListener("click", () => startQuickTest(true));
  uiRoot.querySelector("[data-title='help']")?.addEventListener("click", () => {
    showControlsHelp = true;
    setMode("menu");
  });
  uiRoot.querySelector("[data-title='settings']")?.addEventListener("click", () => {
    showControlsHelp = false;
    setMode("menu");
  });
}

function renderMenuUI(): void {
  const hintHtml =
    hintTierShown > 0
      ? [1, 2, 3]
          .filter((t) => t <= hintTierShown)
          .map((t) => {
            const h = getHintForState(state, t as 1 | 2 | 3);
            const label = t === 1 ? "觀察方向" : t === 2 ? "相關線索" : "具體操作";
            return `<div class="hint-box"><strong>第 ${t} 級｜${label}</strong><br/>${h.text}</div>`;
          })
          .join("")
      : "";

  uiRoot.innerHTML = `
    <div class="menu-overlay" role="dialog" aria-label="設定與選單">
      <div class="menu-sheet">
        <h2 class="menu-title">選單與設定</h2>

        <div class="menu-buttons" style="margin-top:0;margin-bottom:10px">
          <button class="btn-primary" data-menu="resume">${hasExistingSave || state.movedOnce ? "繼續探索" : "回到畫面"}</button>
          <button class="btn-ghost" data-menu="controls">${showControlsHelp ? "隱藏操作說明" : "操作說明"}</button>
        </div>

        ${
          showControlsHelp
            ? `
          <div class="menu-section">
            <div class="menu-section-label">基本操作</div>
            <div class="key-grid">
              <kbd>W A S D</kbd><span>移動（Shift 加速）</span>
              <kbd>滑鼠移動</kbd><span>轉動視角（點擊畫面鎖定游標）</span>
              <kbd>右鍵拖曳 / 方向鍵</kbd><span>免鎖定備援轉動視角</span>
              <kbd>E / 左鍵</kbd><span>檢視與操作機關</span>
              <kbd>拖曳 / 滾輪</kbd><span>觀察模式中旋轉機關與縮放</span>
              <kbd>F</kbd><span>切換銀光視界（喚醒後可用）</span>
              <kbd>T</kbd><span>開啟世界樹（歷史回溯）</span>
              <kbd>J</kbd><span>開啟探索筆記（知識紀錄）</span>
              <kbd>Esc</kbd><span>返回上一層 / 選單</span>
            </div>
          </div>
        `
            : ""
        }

        <div class="menu-section">
          <div class="menu-section-label">三級提示（主動開啟）</div>
          <div class="menu-buttons">
            <button class="btn-ghost" data-hint="1">第 1 級：方向</button>
            <button class="btn-ghost" data-hint="2">第 2 級：線索</button>
            <button class="btn-ghost" data-hint="3">第 3 級：操作</button>
          </div>
          ${hintHtml}
        </div>

        <div class="menu-section">
          <div class="menu-section-label">操作與效能設定</div>
          <div class="menu-row">
            <span>觸控介面</span>
            <div class="menu-seg">
              <button class="btn-ghost ${state.settings.touchMode === "auto" ? "is-selected" : ""}" data-touch-mode="auto">自動</button>
              <button class="btn-ghost ${state.settings.touchMode === "on" ? "is-selected" : ""}" data-touch-mode="on">開啟</button>
              <button class="btn-ghost ${state.settings.touchMode === "off" ? "is-selected" : ""}" data-touch-mode="off">關閉</button>
            </div>
          </div>
          <div class="menu-row">
            <span>視角靈敏度</span>
            <input type="range" id="sens-slider" min="0.5" max="2.0" step="0.1" value="${state.settings.sensitivity}" />
            <span id="sens-val">${state.settings.sensitivity.toFixed(1)}×</span>
          </div>
          <div class="menu-row">
            <span>畫質模式</span>
            <div class="menu-seg">
              <button class="btn-ghost ${state.settings.quality === "standard" ? "is-selected" : ""}" data-quality="standard">標準</button>
              <button class="btn-ghost ${state.settings.quality === "smooth" ? "is-selected" : ""}" data-quality="smooth">流暢</button>
            </div>
          </div>
          <div class="menu-row">
            <span>顯示模式</span>
            <button class="btn-ghost" data-menu="fullscreen">${isFullscreenActive() ? "退出全螢幕" : "進入全螢幕"}</button>
          </div>
        </div>
        ${
          iosHintVisible
            ? `<div class="ios-fs-banner in-menu" role="status"><span>${IOS_FULLSCREEN_HINT}</span><button class="orient-close" data-ios-hint-close="1" aria-label="關閉提示">✕</button></div>`
            : ""
        }

        <div class="menu-section">
          <div class="menu-section-label">音效設定</div>
          <div class="menu-row">
            <span>主音量</span>
            <input type="range" id="vol-slider" min="0" max="1" step="0.05" value="${state.settings.volume}" />
            <span id="vol-val">${Math.round(state.settings.volume * 100)}%</span>
          </div>
          <div class="menu-row">
            <span>靜音狀態</span>
            <button class="btn-ghost" data-menu="mute">${state.settings.muted ? "已靜音（點擊開啟）" : "開啟中（點擊靜音）"}</button>
          </div>
        </div>

        <div class="menu-section">
          <div class="menu-buttons">
            <button class="btn-ghost" data-menu="unstuck">回到安全位置</button>
            <button class="btn-ghost" data-menu="restart">重新開始</button>
          </div>
        </div>
      </div>
    </div>
  `;

  uiRoot.querySelector("[data-menu='resume']")?.addEventListener("click", () => {
    setMode(hasExistingSave || state.movedOnce ? "explore" : "title");
  });
  uiRoot.querySelector("[data-menu='controls']")?.addEventListener("click", () => {
    showControlsHelp = !showControlsHelp;
    renderMenuUI();
  });
  uiRoot.querySelectorAll<HTMLButtonElement>("[data-hint]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const t = Number(btn.getAttribute("data-hint"));
      hintTierShown = Math.max(hintTierShown, t);
      const h = getHintForState(state, t as 1 | 2 | 3);
      state.hintTiersUsed[h.milestoneId] = Math.max(
        state.hintTiersUsed[h.milestoneId] ?? 0,
        t,
      );
      persist();
      renderMenuUI();
    });
  });
  uiRoot.querySelectorAll<HTMLButtonElement>("[data-touch-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.touchMode = btn.getAttribute("data-touch-mode") as "auto" | "on" | "off";
      applyRuntimeQuality();
      persist();
      renderMenuUI();
    });
  });
  uiRoot.querySelector<HTMLInputElement>("#sens-slider")?.addEventListener("input", (e) => {
    state.settings.sensitivity = Number((e.target as HTMLInputElement).value);
    const val = uiRoot.querySelector("#sens-val");
    if (val) val.textContent = `${state.settings.sensitivity.toFixed(1)}×`;
    persist();
  });
  uiRoot.querySelectorAll<HTMLButtonElement>("[data-quality]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.quality = btn.getAttribute("data-quality") as "standard" | "smooth";
      applyRuntimeQuality();
      persist();
      renderMenuUI();
    });
  });
  uiRoot.querySelector("[data-menu='fullscreen']")?.addEventListener("click", () => {
    void handleToggleFullscreen();
  });
  uiRoot.querySelector("[data-ios-hint-close]")?.addEventListener("click", () => {
    iosHintVisible = false;
    renderMenuUI();
  });
  uiRoot.querySelector<HTMLInputElement>("#vol-slider")?.addEventListener("input", (e) => {
    state.settings.volume = Number((e.target as HTMLInputElement).value);
    const val = uiRoot.querySelector("#vol-val");
    if (val) val.textContent = `${Math.round(state.settings.volume * 100)}%`;
    setAudioSettings(state.settings.volume, state.settings.muted);
    persist();
  });
  uiRoot.querySelector("[data-menu='mute']")?.addEventListener("click", () => {
    state.settings.muted = !state.settings.muted;
    setAudioSettings(state.settings.volume, state.settings.muted);
    persist();
    renderMenuUI();
  });
  uiRoot.querySelector("[data-menu='unstuck']")?.addEventListener("click", () => {
    const sp = getSafeSpawnForRoom(state.world.roomId);
    pose.x = sp.x;
    pose.y = (sp.y ?? 0) + 1.65;
    pose.z = sp.z;
    pose.yaw = sp.yaw;
    pose.pitch = 0;
    persist();
    setMode("explore");
    showToast("已返回目前空間的安全位置");
  });
  uiRoot.querySelector("[data-menu='restart']")?.addEventListener("click", () => {
    startNewGame();
  });
}

function renderEndingUI(): void {
  const isCh1 = state.chapter1Ended;
  uiRoot.innerHTML = `
    <div class="ending-overlay" role="dialog" aria-label="結局">
      <div class="ending-card">
        <h2>${isCh1 ? "第十三道影子" : "銀枝重明"}</h2>
        <p>${
          isCh1
            ? "梯廂停下，十三格藏書口緩緩滑開。<br/>前十二格皆有署名，唯有最後一格的名牌從內側被取走了。<br/>本篇回答了照片為何少了一個人；真正的旅程才正要開始。"
            : "當「昔」的銀紋再次映成「今」的正像，<br/>沉睡於穹頂之下的銀樹緩緩甦醒。<br/>陽光穿透石拱，時間的枝條仍在向遠方靜靜延伸。"
        }</p>
        <div class="ending-time">本次探索時間：${formatPlayTime(state.playTimeSec)}</div>
        <div class="title-actions">
          <button class="btn-primary" data-end="explore">繼續自由漫遊</button>
          <button class="btn-ghost" data-end="tree">回顧世界樹</button>
          <button class="btn-ghost" data-end="restart">重新開始</button>
        </div>
      </div>
    </div>
  `;
  uiRoot.querySelector("[data-end='explore']")?.addEventListener("click", () => setMode("explore"));
  uiRoot.querySelector("[data-end='tree']")?.addEventListener("click", () => {
    worldTreeView.resetSelection();
    setMode("tree");
  });
  uiRoot.querySelector("[data-end='restart']")?.addEventListener("click", startNewGame);
}

function renderUI(): void {
  if (mode === "title") {
    renderTitleUI();
  } else if (mode === "explore") {
    renderHUD();
  } else if (mode === "inspect") {
    renderInspectUI();
  } else if (mode === "tree") {
    worldTreeView.render(uiRoot, state, {
      onClose: () => setMode("explore"),
      onConfirmRewind: (nodeId) => {
        if (rewindToNode(state, nodeId)) {
          syncPoseFromState();
          playRewindPulse();
          persist();
          showToast("已回溯至歷史節點 · 知識與銀光視界完整保留", 4.0);
        }
        setMode("explore");
      },
      onReturnFurthest: () => {
        if (returnToFurthest(state)) {
          syncPoseFromState();
          playRewindPulse();
          persist();
          showToast("已返回最遠進度", 3.2);
        }
        setMode("explore");
      },
    });
  } else if (mode === "journal") {
    journalView.render(uiRoot, state, notesData, {
      onClose: () => {
        saveNotesStore(notesData, undefined, activeNotesKey);
        setMode("explore");
      },
      onSave: () => persist(),
      onJumpNode: (nodeId) => {
        worldTreeView.focusNode(nodeId);
        setMode("tree");
      },
    });
  } else if (mode === "menu") {
    renderMenuUI();
  } else if (mode === "ending") {
    renderEndingUI();
  }
}

// ---------------------------------------------------------------------------
// Hover Detection (Ray / Aim Alignment)
// ---------------------------------------------------------------------------
const camDir = new THREE.Vector3();
const toItem = new THREE.Vector3();
const obsRaycaster = new THREE.Raycaster();
const allObsOccluders: THREE.Object3D[] = [
  ...obsArch.occluderMeshes,
  ...obsMechs.occluderMeshes,
];

function isOccludedBySolid(origin: THREE.Vector3, target: THREE.Vector3, itemId: ObservatoryInteractId): boolean {
  const dir = target.clone().sub(origin);
  const dist = dir.length();
  if (dist < 0.25) return false;
  dir.divideScalar(dist);
  obsRaycaster.set(origin, dir);
  obsRaycaster.near = 0.08;
  obsRaycaster.far = Math.max(0.1, dist - 0.16);
  const hits = obsRaycaster.intersectObjects(allObsOccluders, false);
  for (const h of hits) {
    if (!h.object.visible) continue;
    if (h.object.userData?.obsInteractId === itemId) continue;
    return true;
  }
  return false;
}

function detectHoveredInteractable(): InteractableDef | null {
  env.camera.getWorldDirection(camDir);
  let best: InteractableDef | null = null;
  let bestScore = -1;

  for (const item of mechs.items) {
    toItem.copy(item.anchor).sub(env.camera.position);
    const dist = toItem.length();
    if (dist > item.maxDist) continue;
    const dot = toItem.normalize().dot(camDir);
    if (dot < 0.84) continue;
    const score = dot - dist * 0.04;
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

function detectHoveredObservatory(): ObservatoryInteractable | null {
  env.camera.getWorldDirection(camDir);
  let best: ObservatoryInteractable | null = null;
  let bestScore = -1;
  const curFloor = pose.y - 1.65;

  for (const item of obsMechs.items) {
    if (item.anchor.y < -50) continue;
    if (!isObservatoryInteractableAllowed(item.id, state)) continue;
    if (item.floorHint !== undefined && Math.abs(curFloor - item.floorHint) > 2.8) continue;
    toItem.copy(item.anchor).sub(env.camera.position);
    const dist = toItem.length();
    if (dist > item.maxDist) continue;
    const dot = toItem.normalize().dot(camDir);
    if (dot < 0.78) continue;
    // P0-00, P0-03, P0-04: Real 3D occlusion check against walls, boards, closed doors & sliding stone wall!
    if (isOccludedBySolid(env.camera.position, item.anchor, item.id)) continue;
    const score = dot - dist * 0.04;
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Read-only test inspection handle (NO mutation methods — strictly read-only!)
// ---------------------------------------------------------------------------
(window as unknown as { __REWORLD_DEBUG__?: unknown }).__REWORLD_DEBUG__ = {
  getMode: () => mode,
  getSilverSight: () => silverSight,
  isTouchEnabled: () => isTouchUIActive(),
  isFullscreen: () => isFullscreenActive(),
  getState: () => JSON.parse(JSON.stringify(state)),
  getPlayerPose: () => ({ ...pose }),
  getHoveredId: () => hoveredObs?.id ?? hovered?.id ?? null,
  getGrabbingId: () => grabbingObsId,
  getOptics: () => lastOptics,
  getFps: () => measuredFps,
  getActiveKeys: () => ({ saveKey: activeSaveKey, notesKey: activeNotesKey }),
  getInteractables: () => [
    ...mechs.items.map((it) => ({
      id: it.id,
      label: it.label,
      x: it.anchor.x,
      y: it.anchor.y,
      z: it.anchor.z,
      maxDist: it.maxDist,
    })),
    ...obsMechs.items.map((it) => ({
      id: it.id,
      label: it.label,
      x: it.anchor.x,
      y: it.anchor.y,
      z: it.anchor.z,
      maxDist: it.maxDist,
    })),
  ],
};

// ---------------------------------------------------------------------------
// Main Render Loop
// ---------------------------------------------------------------------------
let lastTs = performance.now();
let elapsed = 0;
const inspectTargetPos = new THREE.Vector3();
const inspectLookAt = new THREE.Vector3();

renderUI();

function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  elapsed += dt;

  if (mode === "explore" || mode === "inspect") {
    state.playTimeSec += dt;
    autoSaveTimer += dt;
    if (autoSaveTimer > 6) {
      autoSaveTimer = 0;
      persist();
    }
  }

  if (toastTimer > 0) {
    toastTimer = Math.max(0, toastTimer - dt);
    if (toastTimer === 0 && (mode === "explore" || mode === "inspect")) {
      renderUI();
    }
  }

  obsFpsFrames++;
  obsFpsAccum += dt;
  if (obsFpsAccum >= 0.5) {
    measuredFps = Math.round(obsFpsFrames / obsFpsAccum);
    obsFpsFrames = 0;
    obsFpsAccum = 0;
  }

  // Observatory unlatched blinds slowly raise via counterweight
  const obs = state.world.observatory;
  if (!obs.blindsLatched && obs.blindsOpen < 1.0 && grabbingObsId !== "obs-blinds") {
    obs.blindsOpen = Math.min(1.0, obs.blindsOpen + dt * 0.28);
  }
  // Armillary lock jitter impulse decays smoothly
  if (obs.armillaryLockImpulse > 0) {
    obs.armillaryLockImpulse = Math.max(0, obs.armillaryLockImpulse - dt * 2.6);
  }
  // Irreversible counterweight & stone wall animation sequence (~2.2s)
  if (obs.doorSequenceTriggered && obs.wallProgress < 1.0) {
    obsSeqTimer += dt;
    obs.wallProgress = Math.min(1.0, obs.wallProgress + dt * 0.48);
    if (obs.wallProgress >= 1.0) {
      finalizeWallSequence(state, env.captureThumbnail(), syncStateFromPose);
      if (obs.wallOutcome === "tuned") {
        obsWaterDelayTimer = 2.1;
      }
      persist();
    }
  }
  // Distant underground water resonance a few seconds after State C light channel completes!
  if (obsWaterDelayTimer > 0) {
    obsWaterDelayTimer -= dt;
    if (obsWaterDelayTimer <= 0 && !obs.waterSoundPlayed) {
      obs.waterSoundPlayed = true;
      playDistantWaterChannel();
    }
  }

  // Smooth Silver Sight blend
  const targetBlend = silverSight ? 1 : 0;
  silverBlend += (targetBlend - silverBlend) * Math.min(1, dt * 6);
  env.setSilverBlend(silverBlend);
  env.updateAtmosphere(elapsed);

  if (mode === "title") {
    // Gentle sunlit establishing view sweeping subtly across the Forecourt & Sundial
    const sway = Math.sin(elapsed * 0.22) * 1.1;
    env.camera.position.set(sway, 2.5, 14.3);
    env.camera.lookAt(0, 1.55, 6.2);
  } else if (mode === "ending") {
    // Heroic upward framing showcasing the blooming crystalline Silver Tree & oculus shaft
    env.camera.position.set(Math.sin(elapsed * 0.18) * 0.8, 2.25, -14.1);
    env.camera.lookAt(0, 3.85, -22.2);
  } else if (mode === "inspect" && inspected) {
    // Smooth close-up framing around target mechanism
    inspectLookAt.copy(inspected.inspectTarget);
    const dir = inspected.inspectCamPos.clone().sub(inspected.inspectTarget).normalize();
    const baseDist = inspected.inspectCamPos.distanceTo(inspected.inspectTarget);
    const targetDist = Math.max(1.25, Math.min(6.0, baseDist + inspectZoomOffset));
    inspectTargetPos.copy(inspected.inspectTarget).addScaledVector(dir, targetDist);
    env.camera.position.lerp(inspectTargetPos, Math.min(1, dt * 7));
    env.camera.lookAt(inspectLookAt);
  } else if (mode === "explore" && periscopeViewActive) {
    // P0-08: Periscope view looking straight West along the -12m underground light channel!
    const pPos = new THREE.Vector3(OBS.CHANNEL_EAST_X - 0.35, OBS.CHANNEL_Y + 0.85, OBS.CHANNEL_Z);
    const pLook = new THREE.Vector3(OBS.CHANNEL_WEST_X, OBS.CHANNEL_Y + 0.9, OBS.CHANNEL_Z);
    env.camera.position.lerp(pPos, Math.min(1, dt * 8));
    env.camera.lookAt(pLook);
  } else if (
    mode === "explore" &&
    (grabbingObsId === "obs-main-mirror" ||
      grabbingObsId === "obs-small-mirror" ||
      grabbingObsId === "obs-chair" ||
      grabbingObsId === "obs-projector")
  ) {
    // P0-01 & P1-03: Dynamic anchor-derived observation cameras while manipulating optical mechanisms!
    const targetCam = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    if (grabbingObsId === "obs-main-mirror") {
      // Derived from room & mechanism anchors (matching REWORLD-mirror-view.png: right Main Mirror, center Chair/Projector, left carved frame & mural!)
      const midX = (OBS.MAIN_MIRROR.x + OBS.CHAIR_RAIL_X) * 0.5;
      const camZ = grabCamViewSide === "south" ? OBS.OPT_MAX_Z - 0.85 : OBS.OPT_MIN_Z + 4.0;
      targetCam.set(midX, OBS.OPT_FLOOR_Y + 5.5, camZ);
      targetLook.set(
        (OBS.PROJ_WALL_X + OBS.MAIN_MIRROR.x) * 0.52,
        OBS.OPT_FLOOR_Y + 1.55,
        (OBS.PROJ_WALL_Z + OBS.MAIN_MIRROR.z) * 0.5,
      );
      // Gently bias lookAt toward beam hit point if spot leaves current FOV (ceiling/table/hole!)
      if (lastOptics.mainBeam.active) {
        const spot = new THREE.Vector3(
          lastOptics.mainBeam.end.x,
          lastOptics.mainBeam.end.y,
          lastOptics.mainBeam.end.z,
        );
        const projSpot = spot.clone().project(env.camera);
        if (Math.abs(projSpot.x) > 0.78 || Math.abs(projSpot.y) > 0.78 || projSpot.z > 1) {
          targetLook.lerp(spot, 0.42);
        }
      }
    } else if (grabbingObsId === "obs-small-mirror") {
      // Close-up framing Window 2 sill, Small Mirror notch & incoming beam spot
      targetCam.set(OBS.SMALL_MIRROR.x - 1.65, OBS.SMALL_MIRROR.y + 0.35, OBS.SMALL_MIRROR.z + 1.35);
      targetLook.set(OBS.SMALL_MIRROR.x - 0.15, OBS.SMALL_MIRROR.y - 0.2, OBS.SMALL_MIRROR.z);
    } else if (grabbingObsId === "obs-chair") {
      // Keep both Chair rail and West Projection Wall clearly readable
      targetCam.set(OBS.CHAIR_RAIL_X + 2.35, OBS.OPT_FLOOR_Y + 2.15, OBS.PROJ_WALL_Z + 2.2);
      targetLook.set(OBS.PROJ_WALL_X + 0.5, OBS.OPT_FLOOR_Y + 1.95, OBS.PROJ_WALL_Z);
    } else {
      // obs-projector: clear view of Projector slot AND full West Projection Wall glyphs (P1-03)
      targetCam.set(OBS.PROJECTOR.x + 2.1, OBS.OPT_FLOOR_Y + 1.95, OBS.PROJECTOR.z + 1.55);
      targetLook.set(OBS.PROJ_WALL_X + 0.2, OBS.OPT_FLOOR_Y + 2.0, OBS.PROJ_WALL_Z);
    }
    env.camera.position.lerp(targetCam, Math.min(1, dt * 7.5));
    env.camera.lookAt(targetLook);
  } else {
    player.update(dt, pose, arch.colliders, obsArch.floorZones);
    // P1-01: Safe player clearance if West Door closes while player stands inside doorframe
    if (
      obs.westDoorOpen < 0.45 &&
      Math.abs(pose.y - 1.65 - OBS.OPT_FLOOR_Y) < 1.2 &&
      Math.abs(pose.x - OBS.WEST_DOOR_X) < 0.72 &&
      Math.abs(pose.z - OBS.WEST_DOOR_Z) < 1.35
    ) {
      pose.x = pose.x < OBS.WEST_DOOR_X ? OBS.WEST_DOOR_X - 0.78 : OBS.WEST_DOOR_X + 0.78;
    }
    env.camera.position.set(pose.x, pose.y, pose.z);
    env.camera.rotation.order = "YXZ";
    env.camera.rotation.y = pose.yaw;
    env.camera.rotation.x = pose.pitch;

    // Detect Sanctum & Courtyard entry for World Tree nodes (P0-06: sync live pose BEFORE creating node!)
    const curRoom = detectRoomId(pose.x, pose.z);
    if (curRoom !== state.world.roomId) {
      state.world.roomId = curRoom;
      if (curRoom === "sanctum") {
        syncStateFromPose();
        const n4 = onEnterSanctum(state, env.captureThumbnail());
        if (n4) {
          playChime(587.33, 1.0);
          showToast("已抵達銀樹聖壇 · 世界樹已記錄新節點", 4.0);
          persist();
        }
      }
    }
    if (curRoom === "courtyard" && pose.z < -35.8 && !obs.courtyardNodeCreated) {
      obs.courtyardNodeCreated = true;
      syncStateFromPose();
      addObservatoryNode(state, {
        nodeId: "obs-courtyard",
        parentId: state.nodes.some((n) => n.nodeId === "n5-awakened")
          ? "n5-awakened"
          : state.activeNodeId,
        title: "初抵中央觀測庭",
        summary: "穿過石廊，抵達下沉的中央觀測庭。",
        roomId: "courtyard",
        relPos: { x: 0.96, y: 0.48 },
        thumbnail: env.captureThumbnail(),
      });
      persist();
    }

    if (mode === "explore") {
      if (!state.nodes[0].thumbnail && elapsed > 0.35) {
        env.renderer.render(env.scene, env.camera);
        const t = env.captureThumbnail();
        if (t) {
          state.nodes[0].thumbnail = t;
          persist();
        }
      }
      // P2-02: Never let hover flicker trigger HUD re-renders while actively grabbing a mechanism!
      if (!grabbingObsId) {
        const nextHover = detectHoveredInteractable();
        const nextObsHover = detectHoveredObservatory();
        if (nextHover?.id !== hovered?.id || nextObsHover?.id !== hoveredObs?.id) {
          hovered = nextHover;
          hoveredObs = nextObsHover;
          renderHUD();
        }
      }
    }
  }

  // Compute handheld tool world position (slightly lower right-hand offset so it doesn't block wall projections — P1-03)
  const handPos = new THREE.Vector3(0.36, -0.34, -0.62).applyMatrix4(env.camera.matrixWorld);
  lastOptics = evaluateOptics(obs, { x: handPos.x, y: handPos.y, z: handPos.z });

  arch.updateDynamic(dt, elapsed, {
    forecourtGateOpen: state.world.forecourtGateOpen,
    scriptoriumDoorOpen: state.world.scriptoriumDoorOpen,
    sanctumDoorOpen: state.world.sanctumDoorOpen,
    lightBeamSolved: state.world.lightBeamSolved,
    silverSightAwakened: state.knowledge.silverSightAwakened,
    astrolabeSolved: state.world.astrolabeSolved,
    e0SideDoorOpen: state.world.e0SideDoorOpen,
    canOpenE0: canOpenE0SideDoor(state),
    liftUnlocked: state.world.liftUnlocked,
    silverBlend,
  });

  obsArch.updateDynamic(dt, elapsed, {
    indoorLightLevel: lastOptics.indoorLightLevel,
    undergroundChannelActive: lastOptics.undergroundChannelActive,
    poolGoldenPointActive: lastOptics.poolGoldenPointActive,
    holeShaftLit: lastOptics.holeShaftLit,
  });

  obsMechs.updateVisuals(dt, elapsed, obs, lastOptics, handPos, grabbingObsId);
  mechs.updateVisuals(dt, elapsed, state, silverBlend);
  env.renderer.render(env.scene, env.camera);
  requestAnimationFrame(frame);
}

void triggerIrreversibleDoorSequence;
requestAnimationFrame(frame);
