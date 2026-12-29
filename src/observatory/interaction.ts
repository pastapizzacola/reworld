// Direct physical grab & manipulation rules for 《光與影的觀測庭》
// ZERO angle/direction/answer button panels — pointer/touch drag drives physical state directly!

import type { ObservatoryInteractId } from "./mechanisms";
import {
  addObservatoryNode,
  applyHybridDetent,
  CHAIR_PROJECTION_MARK,
  CHAIR_TOWER_MARK,
  computeWallOutcome,
  isSmallMirrorTuned,
  normalizeDeg180,
  OBSERVATORY_SLIDE_IDS,
  type SlideId,
} from "./state";
import type { GameState } from "../state";

export interface DragAudioHooks {
  onBronzeDetent(pitchOffset?: number): void;
  onChairSlide(): void;
  onRopePull(): void;
  onGlassSlot(): void;
  onLocked(dir: -1 | 1): void;
  onChainSequenceStart(): void;
  onCaptureThumb(): string | undefined;
  onToast(msg: string, duration?: number): void;
}

export interface GrabGestureHint {
  desktop: string;
  touch: string;
}

export const GRAB_HINTS: Partial<Record<ObservatoryInteractId, GrabGestureHint>> = {
  "obs-main-mirror": { desktop: "滑鼠拖曳轉動鏡面 · Esc 放手", touch: "按住拖曳轉動鏡面" },
  "obs-small-mirror": { desktop: "滑鼠拖曳調整小鏡 · Esc 放手", touch: "按住拖曳調整小鏡" },
  "obs-chair": { desktop: "前後拖曳推拉椅子 · Esc 放手", touch: "上下拖曳推拉椅子" },
  "obs-blinds": { desktop: "上下拖曳拉繩調整 · Esc 放手", touch: "上下拖曳拉繩調整" },
  "obs-west-door": { desktop: "拖曳門板推動 · Esc 放手", touch: "左右拖曳推動門板" },
  "obs-hole-lid": { desktop: "上下拖曳掀蓋 · Esc 放手", touch: "上下拖曳掀開蓋板" },
  "obs-armillary-outer": { desktop: "拖曳轉動外層天文環 · Esc 放手", touch: "拖曳轉動外環" },
  "obs-armillary-locked": { desktop: "左右試推內層環 · Esc 放手", touch: "左右試推內環" },
  "obs-projector": { desktop: "拖曳或點下方拔插刻片 · Esc 返回", touch: "點下方拔插或旋轉" },
  "obs-coupler": { desktop: "左右拖曳旋轉導光接頭 · Esc 放手", touch: "左右拖曳旋轉接頭" },
};

let lastTickBucket = new Map<string, number>();

function checkDetentAudio(key: string, deg: number, stepDeg: number, cb: () => void): void {
  const b = Math.round(deg / stepDeg);
  if (lastTickBucket.get(key) !== b) {
    lastTickBucket.set(key, b);
    cb();
  }
}

export function applyObservatoryDrag(
  id: ObservatoryInteractId,
  dx: number,
  dy: number,
  state: GameState,
  hooks: DragAudioHooks,
): boolean {
  const obs = state.world.observatory;
  let changed = false;

  if (id === "obs-main-mirror") {
    const rawYaw = Math.max(-90, Math.min(90, obs.mainMirrorYaw - dx * 0.28));
    const rawPitch = Math.max(-55, Math.min(60, obs.mainMirrorPitch - dy * 0.22));
    const yRes = applyHybridDetent(rawYaw, 15);
    const pRes = applyHybridDetent(rawPitch, 15);
    obs.mainMirrorYaw = yRes.deg;
    obs.mainMirrorPitch = pRes.deg;
    checkDetentAudio("mm-y", obs.mainMirrorYaw, 15, () => hooks.onBronzeDetent(0));
    checkDetentAudio("mm-p", obs.mainMirrorPitch, 15, () => hooks.onBronzeDetent(120));
    changed = true;
  } else if (id === "obs-small-mirror") {
    const rawYaw = Math.max(-90, Math.min(90, obs.smallMirrorYaw - dx * 0.28));
    const rawPitch = Math.max(-45, Math.min(45, obs.smallMirrorPitch - dy * 0.25));
    const yRes = applyHybridDetent(rawYaw, 15);
    const pRes = applyHybridDetent(rawPitch, 15);
    obs.smallMirrorYaw = yRes.deg;
    obs.smallMirrorPitch = pRes.deg;
    checkDetentAudio("sm-y", obs.smallMirrorYaw, 15, () => hooks.onBronzeDetent(180));
    checkDetentAudio("sm-p", obs.smallMirrorPitch, 15, () => hooks.onBronzeDetent(220));
    // Auto-capture pre-door tuned snapshot if adjusted BEFORE irreversible door trigger!
    if (
      !obs.doorSequenceTriggered &&
      !obs.northTunedNodeCreated &&
      isSmallMirrorTuned(obs) === "tuned"
    ) {
      obs.northTunedNodeCreated = true;
      addObservatoryNode(state, {
        nodeId: "obs-north-tuned",
        parentId: obs.beforeDoorNodeCreated ? "obs-before-door" : state.activeNodeId,
        title: "北入調鏡後",
        summary: "正門尚未觸發，窗內小鏡角度已重新調整。",
        roomId: "optics",
        relPos: { x: 1.0, y: 0.65 },
        thumbnail: hooks.onCaptureThumb(),
        updateFurthest: false,
      });
    }
    changed = true;
  } else if (id === "obs-chair") {
    const next = Math.max(0, Math.min(1, obs.chairPos + dy * 0.0022 - dx * 0.0014));
    // Soft detent near the two worn rail marks (0.38 projection, 0.78 White Tower)
    let damped = next;
    for (const mark of [CHAIR_PROJECTION_MARK, CHAIR_TOWER_MARK]) {
      const dist = next - mark;
      if (Math.abs(dist) < 0.032) {
        damped = mark + dist * 0.35;
      }
    }
    if (Math.abs(damped - obs.chairPos) > 0.002) {
      obs.chairPos = damped;
      checkDetentAudio("chair", obs.chairPos * 100, 14, hooks.onChairSlide);
      changed = true;
    }
  } else if (id === "obs-blinds") {
    const next = Math.max(0, Math.min(1, obs.blindsOpen - dy * 0.0032));
    if (Math.abs(next - obs.blindsOpen) > 0.002) {
      obs.blindsOpen = next;
      checkDetentAudio("blinds", obs.blindsOpen * 100, 18, hooks.onRopePull);
      changed = true;
    }
  } else if (id === "obs-hole-lid") {
    const next = Math.max(0, Math.min(1, obs.holeLidOpen - dy * 0.0045));
    if (Math.abs(next - obs.holeLidOpen) > 0.003) {
      obs.holeLidOpen = next;
      changed = true;
    }
  } else if (id === "obs-armillary-outer") {
    const raw = normalizeDeg180(obs.armillaryOuterAngle + dx * 0.35);
    const res = applyHybridDetent(raw, 15);
    obs.armillaryOuterAngle = res.deg;
    checkDetentAudio("arm-o", obs.armillaryOuterAngle, 15, () => hooks.onBronzeDetent(-160));
    changed = true;
  } else if (id === "obs-armillary-locked") {
    if (Math.abs(dx) > 6) {
      const dir: -1 | 1 = dx > 0 ? 1 : -1;
      obs.armillaryLockImpulse = 1.0;
      obs.armillaryLastLockDir = dir;
      hooks.onLocked(dir);
      changed = true;
    }
  } else if (id === "obs-west-door") {
    const next = Math.max(0, Math.min(1, obs.westDoorOpen + Math.abs(dx) * 0.004 + (dx > 0 ? 0.006 : -0.006)));
    obs.westDoorOpen = next;
    // Pushing past threshold fires irreversible counterweight & stone wall sequence ONCE per branch
    if (!obs.doorSequenceTriggered && obs.westDoorOpen >= 0.34) {
      triggerIrreversibleDoorSequence(state, hooks);
    }
    changed = true;
  } else if (id === "obs-coupler") {
    obs.couplerYaw = normalizeDeg180(obs.couplerYaw + dx * 0.4);
    checkDetentAudio("coupler", obs.couplerYaw, 15, () => hooks.onBronzeDetent(80));
    changed = true;
  }

  return changed;
}

/**
 * Fires the irreversible counterweight / sliding stone wall choreography for the current branch.
 * Guarantees a pre-door snapshot exists BEFORE mutation, then computes A/B/C purely from physical geometry.
 */
export function triggerIrreversibleDoorSequence(
  state: GameState,
  hooks: Pick<DragAudioHooks, "onChainSequenceStart" | "onCaptureThumb">,
): void {
  const obs = state.world.observatory;
  if (obs.doorSequenceTriggered) return;

  // Save pre-door node BEFORE mutating door/wall state so player can always rewind cleanly!
  if (!obs.beforeDoorNodeCreated) {
    obs.beforeDoorNodeCreated = true;
    addObservatoryNode(state, {
      nodeId: "obs-before-door",
      parentId: obs.courtyardNodeCreated ? "obs-courtyard" : state.activeNodeId,
      title: "正門未動之刻",
      summary: "西側正門與落錘尚未觸發。",
      roomId: state.world.roomId,
      relPos: { x: 1.0, y: 0.48 },
      thumbnail: hooks.onCaptureThumb(),
      updateFurthest: true,
    });
  }

  const outcome = computeWallOutcome(obs);
  obs.doorSequenceTriggered = true;
  obs.wallOutcome = outcome;
  obs.waterSoundPlayed = false;
  hooks.onChainSequenceStart();
}

/** Called once wallProgress reaches 1.0 to record the branch-specific post-wall World Tree node. */
export function finalizeWallSequence(
  state: GameState,
  thumbnail?: string,
): void {
  const obs = state.world.observatory;
  const parentId =
    obs.northTunedNodeCreated && state.nodes.some((n) => n.nodeId === "obs-north-tuned")
      ? "obs-north-tuned"
      : obs.beforeDoorNodeCreated
        ? "obs-before-door"
        : state.activeNodeId;
  const suffix = parentId === "obs-north-tuned" ? "b" : "a";
  addObservatoryNode(state, {
    nodeId: `obs-after-wall-${suffix}`,
    parentId,
    title: "配重落井之後",
    summary: "石牆落位遮住東側北窗，北側夾層露出。",
    roomId: state.world.roomId,
    relPos: { x: 1.08, y: suffix === "b" ? 0.65 : 0.35 },
    thumbnail,
    updateFurthest: true,
  });
}

export function slideIdFromInteractable(id: ObservatoryInteractId): SlideId | null {
  if (!id.startsWith("obs-slide-")) return null;
  const s = id.slice("obs-slide-".length) as SlideId;
  return OBSERVATORY_SLIDE_IDS.includes(s) ? s : null;
}

/** Safely picks up a slide into the player's pocket (never duplicates). */
export function pickupSlide(state: GameState, sid: SlideId): void {
  const obs = state.world.observatory;
  if (obs.projectorSlideId === sid) obs.projectorSlideId = null;
  obs.slides[sid].location = "pocket";
}

/** Inserts a slide into the Projector Frame slot (swaps any previous slide safely to pocket). */
export function insertSlideIntoProjector(state: GameState, sid: SlideId): void {
  const obs = state.world.observatory;
  if (obs.projectorSlideId && obs.projectorSlideId !== sid) {
    obs.slides[obs.projectorSlideId].location = "pocket";
  }
  obs.projectorSlideId = sid;
  obs.slides[sid].location = "projector";
}

/** Rotates held or inserted slide by 90° clockwise. */
export function rotateSlide(state: GameState, sid: SlideId, delta = 1): void {
  const s = state.world.observatory.slides[sid];
  s.rotation = ((s.rotation + delta) % 4 + 4) % 4;
}

/** Flips held or inserted slide horizontally (mirrors left/right immediately). */
export function flipSlide(state: GameState, sid: SlideId): void {
  const s = state.world.observatory.slides[sid];
  s.flipped = !s.flipped;
}

/** Safely drops/places current handheld tool in front of player (never clips into void or duplicates). */
export function placeHeldTool(
  state: GameState,
  x: number,
  floorY: number,
  z: number,
): boolean {
  const obs = state.world.observatory;
  if (!obs.heldTool) return false;
  const clampedX = Math.max(-52, Math.min(10, x));
  const clampedZ = Math.max(-62, Math.min(14, z));
  if (obs.heldTool === "handMirror") {
    obs.handMirrorLocation = "placed";
    obs.handMirrorPos = [clampedX, floorY + 0.14, clampedZ];
  } else {
    obs.couplerLocation = "placed";
    obs.couplerPos = [clampedX, floorY + 0.08, clampedZ];
  }
  obs.heldTool = null;
  return true;
}

/** Picks up handheld mirror or bronze coupler (if holding another, swaps safely onto old spot!). */
export function pickupTool(state: GameState, tool: "handMirror" | "coupler"): void {
  const obs = state.world.observatory;
  if (obs.heldTool === tool) return;
  if (obs.heldTool === "handMirror") {
    obs.handMirrorLocation = "table";
    obs.handMirrorPos = [-10.1, 4.92, -41.7];
  } else if (obs.heldTool === "coupler") {
    obs.couplerLocation = "alcove";
    obs.couplerPos = [-11.4, 4.92, -50.6];
  }
  obs.heldTool = tool;
  if (tool === "handMirror") obs.handMirrorLocation = "hand";
  else obs.couplerLocation = "hand";
}
