// RE:WORLD v0.2.0 — Main game bootstrap, loop, inspection & UI orchestration
import * as THREE from "three";
import {
  playAwakeningChord,
  playChime,
  playClick,
  playFootstep,
  playRewindPulse,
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
  saveNotesStore,
} from "./notesStore";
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
import { clearSave, loadGame, saveGame } from "./save";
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

const loaded = loadGame();
let saveWarning = !loaded.ok ? loaded.reason : "";
let hasExistingSave = loaded.ok && loaded.hasSave && loaded.state !== null;
let state: GameState =
  loaded.ok && loaded.state ? loaded.state : createNewGameState();

// Independent multi-page linked notes store (reworld.v04.notes)
const notesLoaded = loadNotesStore();
const notesData = notesLoaded.data;
migrateLegacyV02Notes(notesData);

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
  pose.y = 1.65;
  pose.z = state.world.z;
  pose.yaw = state.world.yaw;
  pose.pitch = state.world.pitch;
}

function syncStateFromPose(): void {
  state.world.x = pose.x;
  state.world.y = 0;
  state.world.z = pose.z;
  state.world.yaw = pose.yaw;
  state.world.pitch = pose.pitch;
  state.world.roomId = detectRoomId(pose.x, pose.z);
}

function persist(): void {
  if (readonlySave) return;
  syncStateFromPose();
  saveGame(state);
}

function showToast(msg: string, duration = 3.2): void {
  toastText = msg;
  toastTimer = duration;
  if (mode === "explore" || mode === "inspect") renderHUD();
}

const player = new PlayerController(
  stage,
  canvas,
  () => mode === "explore",
  () => state.settings.sensitivity,
  () => playFootstep(),
  () => {
    if (!state.movedOnce) {
      state.movedOnce = true;
      if (mode === "explore") renderHUD();
    }
  },
);

setAudioSettings(state.settings.volume, state.settings.muted);
applyRuntimeQuality();

const touchCtrl = new TouchController({
  isActive: () => mode === "explore" && isTouchUIActive(),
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
  if (next !== "explore") {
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
  clearSave();
  readonlySave = false;
  saveWarning = "";
  hasExistingSave = false;
  state = createNewGameState();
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
  syncPoseFromState();
  setAudioSettings(state.settings.volume, state.settings.muted);
  setMode("explore");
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
    if (mode === "inspect") exitInspect();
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

  if (e.code === "KeyE" && mode === "explore" && hovered) {
    e.preventDefault();
    enterInspect(hovered);
  }
});

// Clicking canvas in explore mode: interact if hovering close OR request Pointer Lock (desktop mouse only)
canvas.addEventListener("click", (e) => {
  if (e.button !== 0 || isTouchUIActive()) return;
  unlockAudio();
  if (mode !== "explore") return;
  if (hovered && !player.pointerLocked) {
    player.requestPointerLockSafe();
  } else if (hovered && player.pointerLocked) {
    enterInspect(hovered);
  } else {
    player.requestPointerLockSafe();
  }
});

// Direct drag manipulation in Inspection Mode (Pointer Events: mouse + touch!)
canvas.addEventListener("pointerdown", (e) => {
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
function renderHUD(): void {
  const touchOn = isTouchUIActive();
  const rewound = isRewound(state);
  const fsActive = isFullscreenActive();
  const fsLabel = fsActive ? "退出全螢幕" : "全螢幕";
  const showOrient = isPortraitPhone() && !orientDismissed;

  // Keep touch DOM mounted during active multi-touch drags so pointer capture never breaks!
  const canPatchInPlace =
    touchOn && mountedHudTouch === true && Boolean(uiRoot.querySelector("#touch-pad"));

  const promptHtml =
    hovered && !touchOn
      ? `<div class="hud-prompt"><kbd>E</kbd>${hovered.label}</div>`
      : "";
  const toastHtml =
    toastTimer > 0 && toastText ? `<div class="hud-toast">${toastText}</div>` : "";
  const onboardHtml =
    !touchOn && !state.movedOnce && !hovered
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

  if (canPatchInPlace) {
    uiRoot.querySelector(".hud-reticle")?.classList.toggle("is-hover", Boolean(hovered));
    const toastSlot = uiRoot.querySelector("#hud-toast-slot");
    if (toastSlot) toastSlot.innerHTML = toastHtml;
    const orientSlot = uiRoot.querySelector("#hud-orient-slot");
    if (orientSlot) orientSlot.innerHTML = orientHtml;
    const iosSlot = uiRoot.querySelector("#hud-ios-slot");
    if (iosSlot) iosSlot.innerHTML = iosHintHtml;
    bindBanners();
    const interactBtn = uiRoot.querySelector<HTMLButtonElement>("[data-touch='interact']");
    if (interactBtn) {
      interactBtn.classList.toggle("is-ready", Boolean(hovered));
      interactBtn.textContent = hovered ? hovered.label.replace(/^檢視|^閱讀|^操作/, "互動 ") : "互動";
      interactBtn.disabled = !hovered;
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

  if (!touchOn) {
    touchCtrl.detach();
    uiRoot.innerHTML = `
      <div class="hud-reticle ${hovered ? "is-hover" : ""}"></div>
      <button class="hud-fs-btn ${fsActive ? "is-active" : ""}" data-action="fullscreen" aria-label="${fsLabel}">${fsLabel}</button>
      ${promptHtml}
      ${toastHtml}
      ${silverTagHtml}
      ${onboardHtml}
      ${orientHtml}
      ${iosHintHtml}
    `;
    uiRoot.querySelector("[data-action='fullscreen']")?.addEventListener("click", () => {
      void handleToggleFullscreen();
    });
    bindBanners();
    return;
  }

  uiRoot.innerHTML = `
    <div id="touch-pad" class="touch-pad" aria-hidden="true">
      <div id="joy-base" class="joy-base">
        <div id="joy-knob" class="joy-knob"></div>
      </div>
    </div>
    <div class="hud-reticle ${hovered ? "is-hover" : ""}"></div>
    <div id="hud-toast-slot">${toastHtml}</div>
    <div id="hud-orient-slot">${orientHtml}</div>
    <div id="hud-ios-slot">${iosHintHtml}</div>
    <div class="touch-utils">
      <button class="touch-btn touch-util ${silverSight ? "is-active" : ""}" data-touch="silver" style="${state.knowledge.silverSightAwakened ? "" : "display:none"}" aria-label="銀光視界">銀光</button>
      <button class="touch-btn touch-util ${rewound ? "is-rewound" : ""}" data-touch="tree" aria-label="世界樹">世界樹</button>
      <button class="touch-btn touch-util" data-touch="journal" aria-label="探索筆記">筆記</button>
      <button class="touch-btn touch-util ${fsActive ? "is-active" : ""}" data-touch="fullscreen" aria-label="${fsLabel}">${fsLabel}</button>
      <button class="touch-btn touch-util" data-touch="menu" aria-label="選單">選單</button>
    </div>
    <button class="touch-btn touch-interact ${hovered ? "is-ready" : ""}" data-touch="interact" ${hovered ? "" : "disabled"} aria-label="互動">${hovered ? hovered.label.replace(/^檢視|^閱讀|^操作/, "互動 ") : "互動"}</button>
  `;

  touchCtrl.attach(
    uiRoot.querySelector("#touch-pad"),
    uiRoot.querySelector("#joy-base"),
    uiRoot.querySelector("#joy-knob"),
  );

  uiRoot.querySelector("[data-touch='interact']")?.addEventListener("click", () => {
    if (hovered) enterInspect(hovered);
  });
  uiRoot.querySelector("[data-touch='silver']")?.addEventListener("click", () => {
    toggleSilverSight();
  });
  uiRoot.querySelector("[data-touch='tree']")?.addEventListener("click", () => {
    worldTreeView.resetSelection();
    setMode("tree");
  });
  uiRoot.querySelector("[data-touch='journal']")?.addEventListener("click", () => {
    journalView.prepareOpen();
    setMode("journal");
  });
  uiRoot.querySelector("[data-touch='fullscreen']")?.addEventListener("click", () => {
    void handleToggleFullscreen();
  });
  uiRoot.querySelector("[data-touch='menu']")?.addEventListener("click", () => {
    setMode("menu");
  });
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
        <p class="title-subtitle">銀鏡聖所</p>
        <div class="title-actions">
          ${hasExistingSave ? `<button class="btn-primary" data-title="continue">繼續探索</button>` : ""}
          <button class="${hasExistingSave ? "btn-ghost" : "btn-primary"}" data-title="start">開始探索</button>
          <button class="btn-ghost" data-title="help">操作說明</button>
        </div>
        ${saveWarning ? `<div class="title-warn">${saveWarning}</div>` : ""}
      </div>
    </div>
  `;
  uiRoot.querySelector("[data-title='start']")?.addEventListener("click", startNewGame);
  uiRoot.querySelector("[data-title='continue']")?.addEventListener("click", continueGame);
  uiRoot.querySelector("[data-title='help']")?.addEventListener("click", () => {
    showControlsHelp = true;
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
        saveNotesStore(notesData);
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

function detectHoveredInteractable(): InteractableDef | null {
  env.camera.getWorldDirection(camDir);
  let best: InteractableDef | null = null;
  let bestScore = -1;

  for (const item of mechs.items) {
    // Only allow inspecting forecourt gate directly when it's closed (or from close up)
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
  getHoveredId: () => hovered?.id ?? null,
  getInteractables: () =>
    mechs.items.map((it) => ({
      id: it.id,
      label: it.label,
      x: it.anchor.x,
      y: it.anchor.y,
      z: it.anchor.z,
      maxDist: it.maxDist,
    })),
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
  } else {
    player.update(dt, pose, arch.colliders);
    env.camera.position.set(pose.x, pose.y, pose.z);
    env.camera.rotation.order = "YXZ";
    env.camera.rotation.y = pose.yaw;
    env.camera.rotation.x = pose.pitch;

    // Detect Sanctum entry for Node 4 unlock
    const curRoom = detectRoomId(pose.x, pose.z);
    if (curRoom !== state.world.roomId) {
      state.world.roomId = curRoom;
      if (curRoom === "sanctum") {
        const n4 = onEnterSanctum(state, env.captureThumbnail());
        if (n4) {
          playChime(587.33, 1.0);
          showToast("已抵達銀樹聖壇 · 世界樹已記錄新節點", 4.0);
          persist();
        }
      }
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
      const nextHover = detectHoveredInteractable();
      if (nextHover?.id !== hovered?.id) {
        hovered = nextHover;
        renderHUD();
      }
    }
  }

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

  mechs.updateVisuals(dt, elapsed, state, silverBlend);
  env.renderer.render(env.scene, env.camera);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
