// Direct physical grab & manipulation rules for 《光與影的觀測庭》
// ZERO angle/direction/answer button panels — pointer/touch drag drives physical state directly!
// Fixes:
//   - P0-00: Hard guard blocking Small Mirror after counterweight trigger + frozen sealed angles
//   - P0-02: Cumulative raw-delta GrabDragSession (stateless output detent, ZERO feedback damping or delta drops)
//   - P0-06: Clean pre-door snapshot captured BEFORE westDoorOpen mutates + live pose sync
//   - P0-07: Persistent unbranched North tuning node for ANY adjustment + unique branch IDs + activeNodeId update
//   - P1-01: Signed bidirectional West Door drag (open 0->1 and close 1->0)

import { OBS } from "./coords";
import type { ObservatoryInteractId } from "./mechanisms";
import {
  addObservatoryNode,
  applyHybridDetent,
  CHAIR_PROJECTION_MARK,
  CHAIR_TOWER_MARK,
  computeWallOutcome,
  normalizeDeg180,
  OBSERVATORY_SLIDE_IDS,
  upsertUnbranchedObservatoryNode,
  type SlideId,
} from "./state";
import { cloneSnapshot, type GameState, type WorldSnapshot } from "../state";

export interface DragAudioHooks {
  onBronzeDetent(pitchOffset?: number): void;
  onChairSlide(): void;
  onRopePull(): void;
  onGlassSlot(): void;
  onLocked(dir: -1 | 1): void;
  onChainSequenceStart(): void;
  onCaptureThumb(): string | undefined;
  onToast(msg: string, duration?: number): void;
  onSyncPose?(): void;
  onCancelGrab?(id: ObservatoryInteractId): void;
}

export interface GrabGestureHint {
  desktop: string;
  touch: string;
}

export const GRAB_HINTS: Partial<Record<ObservatoryInteractId, GrabGestureHint>> = {
  "obs-main-mirror": { desktop: "拖曳空白處轉鏡 · E / Esc 放手", touch: "拖曳畫面轉動鏡面" },
  "obs-small-mirror": { desktop: "拖曳調整窗內小鏡 · E / Esc 放手", touch: "拖曳調整窗內小鏡" },
  "obs-chair": { desktop: "拖曳推拉椅子 · E / Esc 放手", touch: "拖曳推拉椅子" },
  "obs-blinds": { desktop: "上下拖曳拉繩 · E / Esc 放手", touch: "上下拖曳拉繩" },
  "obs-west-door": { desktop: "左右拖曳開關門板 · E / Esc 放手", touch: "左右拖曳開關門板" },
  "obs-hole-lid": { desktop: "上下拖曳開合蓋板 · E / Esc 放手", touch: "上下拖曳開合蓋板" },
  "obs-armillary-outer": { desktop: "拖曳轉動外層天文環 · E / Esc 放手", touch: "拖曳轉動外環" },
  "obs-armillary-locked": { desktop: "左右試推內層環 · E / Esc 放手", touch: "左右試推內環" },
  "obs-projector": { desktop: "左右拖曳旋轉 · 上下翻面 · 點下方插片", touch: "拖曳旋轉／翻面或點下方插片" },
  "obs-coupler": { desktop: "左右拖曳旋轉導光接頭 · E / Esc 放手", touch: "左右拖曳旋轉接頭" },
};

export interface GrabDragSession {
  id: ObservatoryInteractId;
  startA: number;
  startB: number;
  rawDeltaX: number;
  rawDeltaY: number;
  /** +1 when player stands West (outside) of West Door, -1 when East (inside) */
  doorSign: 1 | -1;
  /** Untouched pre-door snapshot captured BEFORE westDoorOpen changes (P0-06) */
  pendingPreDoorSnapshot?: WorldSnapshot;
  pendingPreDoorThumb?: string;
  /** Tracks whether small mirror was actually moved during this grab */
  smallMirrorMoved: boolean;
  /** Accumulator for projector slide drag rotation/flip steps */
  projStepX: number;
  projStepY: number;
}

const lastTickBucket = new Map<string, number>();

function checkDetentAudio(key: string, rawVal: number, step: number, cb: () => void): void {
  const b = Math.round(rawVal / step);
  if (lastTickBucket.get(key) !== b) {
    lastTickBucket.set(key, b);
    cb();
  }
}

function applyChairDetent(rawPos: number): number {
  let out = rawPos;
  for (const mark of [CHAIR_PROJECTION_MARK, CHAIR_TOWER_MARK]) {
    const dist = rawPos - mark;
    if (Math.abs(dist) < 0.032) {
      out = mark + dist * 0.38;
    }
  }
  return out;
}

/** P0-00: Hard mechanical gate shared by hover, grab, mouse drag, and touch drag. */
export function isObservatoryInteractableAllowed(
  id: ObservatoryInteractId,
  state: GameState,
): boolean {
  const obs = state.world.observatory;
  if (id === "obs-small-mirror") {
    if (obs.doorSequenceTriggered || obs.wallProgress > 0.05) return false;
  }
  return true;
}

/** Initializes a lossless cumulative-delta grab session (P0-02, P0-06, P1-01). */
export function beginObservatoryGrab(
  id: ObservatoryInteractId,
  state: GameState,
  ctx?: {
    playerX?: number;
    onSyncPose?: () => void;
    onCaptureThumb?: () => string | undefined;
  },
): GrabDragSession | null {
  if (!isObservatoryInteractableAllowed(id, state)) return null;
  const obs = state.world.observatory;
  let startA = 0;
  let startB = 0;
  if (id === "obs-main-mirror") {
    startA = obs.mainMirrorYaw;
    startB = obs.mainMirrorPitch;
  } else if (id === "obs-small-mirror") {
    startA = obs.smallMirrorYaw;
    startB = obs.smallMirrorPitch;
  } else if (id === "obs-chair") {
    startA = obs.chairPos;
  } else if (id === "obs-blinds") {
    startA = obs.blindsOpen;
  } else if (id === "obs-hole-lid") {
    startA = obs.holeLidOpen;
  } else if (id === "obs-armillary-outer") {
    startA = obs.armillaryOuterAngle;
  } else if (id === "obs-west-door") {
    startA = obs.westDoorOpen;
  } else if (id === "obs-coupler") {
    startA = obs.couplerYaw;
  }

  const playerX = ctx?.playerX ?? state.world.x;
  const doorSign: 1 | -1 = playerX < OBS.WEST_DOOR_X ? 1 : -1;

  let pendingPreDoorSnapshot: WorldSnapshot | undefined;
  let pendingPreDoorThumb: string | undefined;
  if (id === "obs-west-door" && !obs.doorSequenceTriggered) {
    ctx?.onSyncPose?.();
    pendingPreDoorSnapshot = cloneSnapshot(state.world);
    pendingPreDoorThumb = ctx?.onCaptureThumb?.();
  }

  return {
    id,
    startA,
    startB,
    rawDeltaX: 0,
    rawDeltaY: 0,
    doorSign,
    pendingPreDoorSnapshot,
    pendingPreDoorThumb,
    smallMirrorMoved: false,
    projStepX: 0,
    projStepY: 0,
  };
}

/**
 * Commits any end-of-grab history checkpoint (e.g., North Small Mirror tuning before door trigger — P0-07).
 * Treated identically for tuned, near-miss, and miss angles with strictly neutral wording!
 */
export function endObservatoryGrab(
  session: GrabDragSession | null,
  state: GameState,
  hooks: Pick<DragAudioHooks, "onSyncPose" | "onCaptureThumb">,
): void {
  if (!session) return;
  const obs = state.world.observatory;
  if (
    session.id === "obs-small-mirror" &&
    session.smallMirrorMoved &&
    !obs.doorSequenceTriggered
  ) {
    hooks.onSyncPose?.();
    obs.northTunedNodeCreated = true;
    const node = upsertUnbranchedObservatoryNode(state, obs.northAttemptNodeId, {
      nodeIdPrefix: "obs-north-tune",
      parentId: state.activeNodeId,
      titleBase: "北廊調鏡之後",
      summary: "正門與落錘尚未觸發，窗內小型導光鏡的角度已調整。",
      roomId: "optics",
      relPos: { x: 1.0, y: 0.64 },
      thumbnail: hooks.onCaptureThumb(),
      updateFurthest: false,
    });
    obs.northAttemptNodeId = node.nodeId;
    // Keep the stored snapshot's northAttemptNodeId pointing cleanly to itself
    node.worldSnapshot.observatory.northAttemptNodeId = node.nodeId;
  }
}

export function applyObservatoryDrag(
  id: ObservatoryInteractId,
  dx: number,
  dy: number,
  state: GameState,
  hooks: DragAudioHooks,
  session?: GrabDragSession | null,
): boolean {
  if (!isObservatoryInteractableAllowed(id, state)) return false;
  const obs = state.world.observatory;

  // Fallback ephemeral session for direct unit-test calls without explicit beginObservatoryGrab
  const s: GrabDragSession =
    session && session.id === id
      ? session
      : {
          id,
          startA:
            id === "obs-main-mirror"
              ? obs.mainMirrorYaw
              : id === "obs-small-mirror"
                ? obs.smallMirrorYaw
                : id === "obs-chair"
                  ? obs.chairPos
                  : id === "obs-blinds"
                    ? obs.blindsOpen
                    : id === "obs-hole-lid"
                      ? obs.holeLidOpen
                      : id === "obs-armillary-outer"
                        ? obs.armillaryOuterAngle
                        : id === "obs-west-door"
                          ? obs.westDoorOpen
                          : id === "obs-coupler"
                            ? obs.couplerYaw
                            : 0,
          startB:
            id === "obs-main-mirror"
              ? obs.mainMirrorPitch
              : id === "obs-small-mirror"
                ? obs.smallMirrorPitch
                : 0,
          rawDeltaX: 0,
          rawDeltaY: 0,
          doorSign: state.world.x < OBS.WEST_DOOR_X ? 1 : -1,
          smallMirrorMoved: false,
          projStepX: 0,
          projStepY: 0,
        };

  s.rawDeltaX += dx;
  s.rawDeltaY += dy;
  let changed = false;

  if (id === "obs-main-mirror") {
    const rawYaw = Math.max(-90, Math.min(90, s.startA - s.rawDeltaX * 0.28));
    const rawPitch = Math.max(-55, Math.min(60, s.startB - s.rawDeltaY * 0.22));
    obs.mainMirrorYaw = applyHybridDetent(rawYaw, 15).deg;
    obs.mainMirrorPitch = applyHybridDetent(rawPitch, 15).deg;
    checkDetentAudio("mm-y", rawYaw, 15, () => hooks.onBronzeDetent(0));
    checkDetentAudio("mm-p", rawPitch, 15, () => hooks.onBronzeDetent(120));
    changed = true;
  } else if (id === "obs-small-mirror") {
    const rawYaw = Math.max(-90, Math.min(90, s.startA - s.rawDeltaX * 0.28));
    const rawPitch = Math.max(-45, Math.min(45, s.startB - s.rawDeltaY * 0.25));
    obs.smallMirrorYaw = applyHybridDetent(rawYaw, 15).deg;
    obs.smallMirrorPitch = applyHybridDetent(rawPitch, 15).deg;
    checkDetentAudio("sm-y", rawYaw, 15, () => hooks.onBronzeDetent(180));
    checkDetentAudio("sm-p", rawPitch, 15, () => hooks.onBronzeDetent(220));
    if (Math.hypot(s.rawDeltaX, s.rawDeltaY) > 1.5) {
      s.smallMirrorMoved = true;
    }
    changed = true;
  } else if (id === "obs-chair") {
    const rawPos = Math.max(0, Math.min(1, s.startA + s.rawDeltaY * 0.0022 - s.rawDeltaX * 0.0014));
    obs.chairPos = applyChairDetent(rawPos);
    checkDetentAudio("chair", rawPos * 100, 14, hooks.onChairSlide);
    changed = true;
  } else if (id === "obs-blinds") {
    const rawOpen = Math.max(0, Math.min(1, s.startA - s.rawDeltaY * 0.0032));
    obs.blindsOpen = rawOpen;
    checkDetentAudio("blinds", rawOpen * 100, 18, hooks.onRopePull);
    changed = true;
  } else if (id === "obs-hole-lid") {
    const rawLid = Math.max(0, Math.min(1, s.startA - s.rawDeltaY * 0.0045));
    obs.holeLidOpen = rawLid;
    changed = true;
  } else if (id === "obs-armillary-outer") {
    const rawAngle = normalizeDeg180(s.startA + s.rawDeltaX * 0.35);
    obs.armillaryOuterAngle = applyHybridDetent(rawAngle, 15).deg;
    checkDetentAudio("arm-o", rawAngle, 15, () => hooks.onBronzeDetent(-160));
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
    // P1-01: Signed bidirectional drag!
    // Outside (doorSign = +1): dragging right (+dx) or pushing up (-dy) opens; reverse closes.
    // Inside  (doorSign = -1): dragging left (-dx) or pulling down (+dy) opens; reverse closes.
    const signedInput = (s.rawDeltaX - s.rawDeltaY * 0.55) * s.doorSign;
    const next = Math.max(0, Math.min(1, s.startA + signedInput * 0.0045));
    obs.westDoorOpen = next;
    // Pushing past threshold fires irreversible counterweight & stone wall sequence ONCE per branch
    if (!obs.doorSequenceTriggered && obs.westDoorOpen >= 0.34) {
      triggerIrreversibleDoorSequence(
        state,
        hooks,
        s.pendingPreDoorSnapshot,
        s.pendingPreDoorThumb,
      );
    }
    changed = true;
  } else if (id === "obs-projector") {
    // P1-04: Direct drag on projector canvas rotates (horizontal) or flips (vertical) inserted slide!
    if (obs.projectorSlideId) {
      s.projStepX += dx;
      s.projStepY += dy;
      if (Math.abs(s.projStepX) >= 48) {
        const dir = s.projStepX > 0 ? 1 : -1;
        s.projStepX = 0;
        rotateSlide(state, obs.projectorSlideId, dir);
        hooks.onGlassSlot();
        changed = true;
      }
      if (Math.abs(s.projStepY) >= 54) {
        s.projStepY = 0;
        flipSlide(state, obs.projectorSlideId);
        hooks.onGlassSlot();
        changed = true;
      }
    }
  } else if (id === "obs-coupler") {
    obs.couplerYaw = normalizeDeg180(s.startA + s.rawDeltaX * 0.4);
    checkDetentAudio("coupler", obs.couplerYaw, 15, () => hooks.onBronzeDetent(80));
    changed = true;
  }

  return changed;
}

/**
 * Fires the irreversible counterweight / sliding stone wall choreography for the current branch.
 * - P0-00: Freezes sealedSmallMirrorYaw/Pitch & cancels any active small-mirror grab.
 * - P0-06: Commits the exact untouched pre-door snapshot (westDoorOpen = 0, exact live pose).
 * - P0-07: Preserves North-entry attempt parent without teleporting player outside.
 */
export function triggerIrreversibleDoorSequence(
  state: GameState,
  hooks: Pick<
    DragAudioHooks,
    "onChainSequenceStart" | "onCaptureThumb" | "onSyncPose" | "onCancelGrab"
  >,
  preDoorSnapshot?: WorldSnapshot,
  preDoorThumb?: string,
): void {
  const obs = state.world.observatory;
  if (obs.doorSequenceTriggered) return;

  hooks.onSyncPose?.();
  hooks.onCancelGrab?.("obs-small-mirror");

  // If player came from North route and already created an unbranched tuning node, keep it as parent;
  // otherwise commit the clean untouched pre-door snapshot BEFORE mutating wall state!
  const hasNorthAttempt =
    Boolean(obs.northAttemptNodeId) &&
    state.nodes.some((n) => n.nodeId === obs.northAttemptNodeId);

  if (!hasNorthAttempt && !obs.beforeDoorNodeCreated) {
    obs.beforeDoorNodeCreated = true;
    const cleanSnap = cloneSnapshot(preDoorSnapshot ?? state.world);
    cleanSnap.observatory.westDoorOpen = 0;
    cleanSnap.observatory.doorSequenceTriggered = false;
    cleanSnap.observatory.wallProgress = 0;
    cleanSnap.observatory.wallOutcome = "none";
    const parentId = state.nodes.some((n) => n.nodeId === state.activeNodeId)
      ? state.activeNodeId
      : obs.courtyardNodeCreated && state.nodes.some((n) => n.nodeId === "obs-courtyard")
        ? "obs-courtyard"
        : state.nodes[state.nodes.length - 1]?.nodeId;
    const existingPreCount = state.nodes.filter((n) =>
      n.nodeId.startsWith("obs-before-door"),
    ).length;
    const nodeId = existingPreCount === 0 ? "obs-before-door" : `obs-before-door-${existingPreCount + 1}`;
    const created = addObservatoryNode(state, {
      nodeId,
      parentId,
      title: "正門未動之刻",
      summary: "西側正門與落錘尚未觸發。",
      roomId: cleanSnap.roomId,
      relPos: { x: 1.0, y: 0.48 },
      thumbnail: preDoorThumb ?? hooks.onCaptureThumb(),
      updateFurthest: true,
      worldSnapshotOverride: cleanSnap,
    });
    obs.beforeDoorNodeId = created ? created.nodeId : nodeId;
  }

  // P0-00: Freeze Small Mirror angles permanently for this branch!
  obs.sealedSmallMirrorYaw = obs.smallMirrorYaw;
  obs.sealedSmallMirrorPitch = obs.smallMirrorPitch;
  const outcome = computeWallOutcome(obs, true);
  obs.doorSequenceTriggered = true;
  obs.wallOutcome = outcome;
  obs.waterSoundPlayed = false;
  hooks.onChainSequenceStart();
}

/**
 * Called once wallProgress reaches 1.0 to record the branch-specific post-wall World Tree node.
 * - P0-07 & P1-05: Links cleanly to true parent, distinguishes multiple branches with neutral
 *   titles (NEVER spoiling right/wrong), and ALWAYS updates activeNodeId!
 */
export function finalizeWallSequence(
  state: GameState,
  thumbnail?: string,
  onSyncPose?: () => void,
): void {
  onSyncPose?.();
  const obs = state.world.observatory;
  const parentId =
    obs.northAttemptNodeId && state.nodes.some((n) => n.nodeId === obs.northAttemptNodeId)
      ? obs.northAttemptNodeId
      : obs.beforeDoorNodeId && state.nodes.some((n) => n.nodeId === obs.beforeDoorNodeId)
        ? obs.beforeDoorNodeId
        : state.nodes.some((n) => n.nodeId === "obs-before-door")
          ? "obs-before-door"
          : state.activeNodeId;

  // Reuse only if the EXACT same parent already has a child with the exact same outcome
  const existingSame = state.nodes.find(
    (n) =>
      n.parentId === parentId &&
      n.nodeId.startsWith("obs-after-wall-") &&
      n.worldSnapshot.observatory.wallOutcome === obs.wallOutcome,
  );
  if (existingSame) {
    if (thumbnail && !existingSame.thumbnail) existingSame.thumbnail = thumbnail;
    state.activeNodeId = existingSame.nodeId;
    state.recentNodeId = existingSame.nodeId;
    return;
  }

  const isNorthParent = parentId.startsWith("obs-north-tune");
  const allWallNodes = state.nodes.filter((n) => n.nodeId.startsWith("obs-after-wall-"));
  const northWallCount = allWallNodes.filter((n) => n.parentId?.startsWith("obs-north-tune")).length;
  const westWallCount = allWallNodes.length - northWallCount;
  const cn = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
  const title = isNorthParent
    ? `落錘之後（北入・${cn[northWallCount] ?? String(northWallCount + 1)}）`
    : westWallCount === 0
      ? "落錘之後（西門初入）"
      : `落錘之後（西門・${cn[westWallCount] ?? String(westWallCount + 1)}）`;
  const nodeId = `obs-after-wall-${allWallNodes.length + 1}`;

  addObservatoryNode(state, {
    nodeId,
    parentId,
    title,
    summary: isNorthParent
      ? "自北側進入後推開正門，配重落下，石牆遮住東側北窗。"
      : "推開西側正門後配重落下，石牆遮住東側北窗，北側夾層露出。",
    roomId: state.world.roomId,
    relPos: { x: 1.08, y: isNorthParent ? 0.65 : 0.35 },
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
    obs.handMirrorPos = [-9.9, 4.92, -40.9];
  } else if (obs.heldTool === "coupler") {
    obs.couplerLocation = "alcove";
    obs.couplerPos = [-10.8, 4.92, -51.6];
  }
  obs.heldTool = tool;
  if (tool === "handMirror") obs.handMirrorLocation = "hand";
  else obs.couplerLocation = "hand";
}
