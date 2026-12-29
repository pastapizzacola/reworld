// RE:WORLD v0.4.5-proto — 《光與影的觀測庭》 pure state schema, snapshot helpers & constants
// Zero Three.js dependencies so unit tests can exercise every rule directly.

import {
  addTimelineNode,
  cloneSnapshot,
  createNewGameState,
  upsertEntry,
  type GameState,
  type TimelineNode,
} from "../state";

export type SlideId = "print" | "sun" | "water" | "gate" | "mirror";
export type ToolId = "handMirror" | "coupler";
export type ItemLocation =
  | "table"
  | "pocket"
  | "projector"
  | "alcove"
  | "hand"
  | "periscope"
  | "placed";

export interface SlideState {
  id: SlideId;
  glyphId: "G06" | "G01" | "G04" | "G05" | "G08";
  location: ItemLocation;
  /** 0..3 (quarter-turn 90° steps) */
  rotation: number;
  /** true = horizontally mirrored (initial "print" starts flipped to echo v0.2 mirror rule) */
  flipped: boolean;
  /** Safe placed world coordinates when location === "placed" */
  px: number;
  py: number;
  pz: number;
}

export interface ObservatorySnapshot {
  // Doors & Locks
  westDoorOpen: number; // 0..1 (closed..open)
  northLatchUnlocked: boolean;
  northDoorOpen: number; // 0..1

  // Irreversible counterweight / sliding stone wall choreography (per branch)
  doorSequenceTriggered: boolean;
  /** 0 = State A (retracted in north alcove, Window 2 open), 1 = deployed over Window 2 (State B/C) */
  wallProgress: number;
  /** "none" = not triggered, "sealed" = State B, "tuned" = State C, "near-miss" = failed pre-tune */
  wallOutcome: "none" | "sealed" | "tuned" | "near-miss";
  /** True once distant underground water resonance sound has been queued/played for this C branch */
  waterSoundPlayed: boolean;

  // 01 Main Bronze Mirror (continuous degrees, soft 15° detents)
  mainMirrorYaw: number; // degrees, -90..90 relative to west-facing center
  mainMirrorPitch: number; // degrees, -45..45

  // 02 Hollow Observation Chair ("影" G02 cutout)
  chairPos: number; // 0..1 along rail (0.38 = projection mark, 0.78 = white tower sightline mark)
  seatedInChair: boolean;

  // 03 Wooden Venetian Blinds (Window 1)
  blindsOpen: number; // 0 = closed, 1 = fully open
  blindsLatched: boolean;

  // 04 Projector Frame & 5 Translucent Glass Slides
  slides: Record<SlideId, SlideState>;
  projectorSlideId: SlideId | null;

  // 06 Window 2 Hidden Guide Mirror (small bronze mirror)
  smallMirrorYaw: number; // degrees relative to default (-90..90)
  smallMirrorPitch: number; // degrees (-45..45)
  northTunedNodeCreated: boolean;

  // 07 Floor Observation Hole
  holeLidOpen: number; // 0..1

  // Carryable Tools (Option B: 1 handheld tool max + pocket slides & rubbing)
  heldTool: ToolId | null;
  handMirrorLocation: "table" | "hand" | "periscope" | "placed";
  handMirrorPos: [number, number, number];
  couplerLocation: "alcove" | "hand" | "placed";
  couplerYaw: number; // degrees
  couplerPos: [number, number, number];
  rubbingTaken: boolean;

  // Central Bronze Armillary (Courtyard 0m)
  armillaryOuterAngle: number; // degrees (continuous, 15° detents)
  armillaryLockImpulse: number; // transient visual jitter tracker (not persisted long)
  armillaryLastLockDir: -1 | 0 | 1;

  // One-time pre-door snapshot markers
  courtyardNodeCreated: boolean;
  beforeDoorNodeCreated: boolean;
}

// Target geometric constants (derived from exact room geometry — single source of truth)
// Optics Lab main floor is y = +4.0, x: -16.5..-6.5, z: -52..-40.
// Window 1 at East wall (-6.5, 6.8, -43.2) -> sunlight hits Main Mirror at (-9.6, 5.45, -45.6).
// From Main Mirror (-9.6, 5.45, -45.6) aiming slightly west-northwest across Chair (-12.8, 5.15, -44.6)
// and Projector Frame (-12.8, 5.15, -46.6) onto Sealed Projection Surface (x = -15.9, z = -47.0..-43.8):
export const MAIN_MIRROR_TARGET_YAW = 0; // degrees (points straight West -X toward -15.9 wall)
export const MAIN_MIRROR_TARGET_PITCH = -4; // degrees (slightly downward)
export const MAIN_MIRROR_ALIGN_TOL = 11; // comfortable for mobile & mouse

// Chair rail runs North-South at x = -10.8, z: -42.6 (0) -> -48.8 (1)
// z = -44.96 is rail 0.38 (left of projector at -46.4, facing sealed projection wall at x=-13.95)
// z = -47.44 is rail 0.78 (aligns seated view through dual bronze rings toward distant White Tower!)
export const CHAIR_PROJECTION_MARK = 0.38;
export const CHAIR_TOWER_MARK = 0.78;
export const CHAIR_ALIGN_TOL = 0.12;

// Window 2 Small Mirror target angle into hidden wall-back duct -> floor slot -> shaft -> 45° mirror
// 0° default points straight West into room; -30° pitches downward into recessed wall-back duct
export const SMALL_MIRROR_TARGET_YAW = 0;
export const SMALL_MIRROR_TARGET_PITCH = -30; // pitched downward 30° into the recessed wall-back duct
export const SMALL_MIRROR_TARGET_TOL = 9; // exact detent = -30° (±9° passes)
export const SMALL_MIRROR_NEARMISS_TOL = 24; // 15° off triggers skewed weak light leak beside slot!

export function createInitialSlides(): Record<SlideId, SlideState> {
  return {
    print: {
      id: "print",
      glyphId: "G06",
      location: "table",
      rotation: 1, // Starts rotated 90° and flipped horizontally (echoes v0.2 mirror rule)
      flipped: true,
      px: -9.7,
      py: 4.92,
      pz: -41.4,
    },
    sun: {
      id: "sun",
      glyphId: "G01",
      location: "table",
      rotation: 0,
      flipped: false,
      px: -9.35,
      py: 4.92,
      pz: -41.4,
    },
    water: {
      id: "water",
      glyphId: "G04",
      location: "table",
      rotation: 0,
      flipped: false,
      px: -9.0,
      py: 4.92,
      pz: -41.4,
    },
    gate: {
      id: "gate",
      glyphId: "G05",
      location: "table",
      rotation: 0,
      flipped: false,
      px: -8.65,
      py: 4.92,
      pz: -41.4,
    },
    mirror: {
      id: "mirror",
      glyphId: "G08",
      location: "table",
      rotation: 0,
      flipped: false,
      px: -8.3,
      py: 4.92,
      pz: -41.4,
    },
  };
}

export function createInitialObservatorySnapshot(): ObservatorySnapshot {
  return {
    westDoorOpen: 0,
    northLatchUnlocked: false,
    northDoorOpen: 0,
    doorSequenceTriggered: false,
    wallProgress: 0,
    wallOutcome: "none",
    waterSoundPlayed: false,
    mainMirrorYaw: -30, // Initially aimed away toward north-east wall for inviting experimentation
    mainMirrorPitch: 0,
    chairPos: 0.14,
    seatedInChair: false,
    blindsOpen: 0.85,
    blindsLatched: true,
    slides: createInitialSlides(),
    projectorSlideId: null,
    smallMirrorYaw: 15, // Starts angled slightly aside (not pre-tuned)
    smallMirrorPitch: 0,
    northTunedNodeCreated: false,
    holeLidOpen: 0,
    heldTool: null,
    handMirrorLocation: "table",
    handMirrorPos: [-10.1, 4.92, -41.7],
    couplerLocation: "alcove",
    couplerYaw: 0,
    couplerPos: [-11.4, 4.92, -51.15],
    rubbingTaken: false,
    armillaryOuterAngle: 0,
    armillaryLockImpulse: 0,
    armillaryLastLockDir: 0,
    courtyardNodeCreated: false,
    beforeDoorNodeCreated: false,
  };
}

export function cloneObservatorySnapshot(src: ObservatorySnapshot): ObservatorySnapshot {
  const slides = {} as Record<SlideId, SlideState>;
  for (const k of ["print", "sun", "water", "gate", "mirror"] as SlideId[]) {
    const s = src.slides[k];
    slides[k] = {
      id: s.id,
      glyphId: s.glyphId,
      location: s.location,
      rotation: s.rotation,
      flipped: s.flipped,
      px: s.px,
      py: s.py,
      pz: s.pz,
    };
  }
  return {
    ...src,
    slides,
    handMirrorPos: [src.handMirrorPos[0], src.handMirrorPos[1], src.handMirrorPos[2]],
    couplerPos: [src.couplerPos[0], src.couplerPos[1], src.couplerPos[2]],
  };
}

export function normalizeDeg180(d: number): number {
  let out = d;
  while (out > 180) out -= 360;
  while (out < -180) out += 360;
  return out;
}

/**
 * Hybrid C damping detent helper:
 * Applies soft tactile resistance around every 15° tick while still letting
 * the object rest freely between ticks (NEVER snaps only to answer angles).
 */
export function applyHybridDetent(rawDeg: number, stepDeg = 15): {
  deg: number;
  crossedTick: boolean;
} {
  const nearest = Math.round(rawDeg / stepDeg) * stepDeg;
  const dist = rawDeg - nearest;
  // Soft pull within ±3.2° of every 15° notch
  const damped = Math.abs(dist) < 3.2 ? nearest + dist * 0.42 : rawDeg;
  return { deg: damped, crossedTick: Math.abs(dist) < 1.2 };
}

export function isSmallMirrorTuned(obs: ObservatorySnapshot): "tuned" | "near-miss" | "miss" {
  const dy = Math.abs(normalizeDeg180(obs.smallMirrorYaw - SMALL_MIRROR_TARGET_YAW));
  const dp = Math.abs(obs.smallMirrorPitch - SMALL_MIRROR_TARGET_PITCH);
  const err = Math.hypot(dy, dp);
  if (err <= SMALL_MIRROR_TARGET_TOL) return "tuned";
  if (err <= SMALL_MIRROR_NEARMISS_TOL) return "near-miss";
  return "miss";
}

export function isMainMirrorAlignedForWall(obs: ObservatorySnapshot): boolean {
  const dy = Math.abs(normalizeDeg180(obs.mainMirrorYaw - MAIN_MIRROR_TARGET_YAW));
  const dp = Math.abs(obs.mainMirrorPitch - MAIN_MIRROR_TARGET_PITCH);
  return dy <= MAIN_MIRROR_ALIGN_TOL && dp <= MAIN_MIRROR_ALIGN_TOL;
}

export function isCompoundC01Formed(obs: ObservatorySnapshot): boolean {
  const wallDeployed = obs.wallProgress >= 0.92;
  const blindsOk = obs.blindsOpen >= 0.22 && obs.blindsOpen <= 0.85;
  const mirrorOk = isMainMirrorAlignedForWall(obs);
  const chairOk = Math.abs(obs.chairPos - CHAIR_PROJECTION_MARK) <= CHAIR_ALIGN_TOL;
  const slideOk =
    obs.projectorSlideId === "print" &&
    obs.slides.print.location === "projector" &&
    ((obs.slides.print.rotation % 4) + 4) % 4 === 0 &&
    !obs.slides.print.flipped;
  return wallDeployed && blindsOk && mirrorOk && chairOk && slideOk;
}

export function computeWallOutcome(obs: ObservatorySnapshot): "sealed" | "tuned" | "near-miss" {
  const tune = isSmallMirrorTuned(obs);
  if (tune === "tuned") return "tuned";
  if (tune === "near-miss") return "near-miss";
  return "sealed";
}

export function getChairRailZ(chairPos: number): number {
  // Rail extends along x = -10.8, from z = -42.6 (0) to z = -48.8 (1)
  return -42.6 - Math.max(0, Math.min(1, chairPos)) * 6.2;
}

/**
 * Adds a World Tree node specifically for Observatory events, linking cleanly
 * to the player's actual active parent node with STRICTLY NEUTRAL labels.
 */
export function addObservatoryNode(
  state: GameState,
  spec: {
    nodeId: string;
    parentId?: string;
    title: string;
    summary: string;
    roomId: TimelineNode["roomId"];
    relPos: { x: number; y: number };
    thumbnail?: string;
    updateFurthest?: boolean;
  },
  now = Date.now(),
): TimelineNode | null {
  const existing = state.nodes.find((n) => n.nodeId === spec.nodeId);
  if (existing) {
    if (spec.thumbnail && !existing.thumbnail) existing.thumbnail = spec.thumbnail;
    return null;
  }
  const parentId = spec.parentId ?? state.activeNodeId;
  const node: TimelineNode = {
    nodeId: spec.nodeId,
    parentId,
    order: state.nodes.length,
    relPos: spec.relPos,
    title: spec.title,
    summary: spec.summary,
    roomId: spec.roomId,
    timestamp: now,
    thumbnail: spec.thumbnail,
    worldSnapshot: cloneSnapshot(state.world),
  };
  state.nodes.push(node);
  state.activeNodeId = node.nodeId;
  state.recentNodeId = node.nodeId;
  if (spec.updateFurthest !== false) {
    state.furthestNodeId = node.nodeId;
    state.furthestSnapshot = cloneSnapshot(state.world);
  }
  return node;
}

/**
 * Creates a completely legal Quick-Test GameState (`reworld.v045.quicktest`)
 * that legitimately completed n0..n5 and solved the Sanctum Astrolabe,
 * spawning in front of the Sanctum E0 side door (never bypassing canOpenE0SideDoor).
 */
export function createQuickTestGameState(now = Date.now()): GameState {
  const base = createNewGameState(now);
  base.isQuickTest = true;
  base.movedOnce = true;
  base.ended = true;
  base.knowledge.silverSightAwakened = true;
  base.knowledge.pastSealObserved = true;

  // Progress through n1..n5 cleanly
  base.world.sundialAngle = 2;
  base.world.forecourtGateOpen = true;
  base.world.roomId = "forecourt";
  addTimelineNode(base, {
    nodeId: "n1-gate",
    title: "鏡門初啟",
    summary: "轉動日晷對準光紋，銀光視界喚醒，前庭石門向兩側分裂開啟。",
    roomId: "forecourt",
    relPos: { x: 0.25, y: 0.44 },
  }, now - 50000);

  base.world.shutterOpen = true;
  base.world.mirrorAngles = [3, 5];
  base.world.lightBeamSolved = true;
  base.world.scriptoriumDoorOpen = true;
  base.world.roomId = "gallery";
  addTimelineNode(base, {
    nodeId: "n2-light",
    title: "光路貫通",
    summary: "打開遮光銅閘並校準雙鏡柱，陽光擊中銀光水晶，星環書庫開啟。",
    roomId: "gallery",
    relPos: { x: 0.44, y: 0.56 },
  }, now - 40000);

  base.world.drumGlyphs = ["sol", "open", "origin"];
  base.world.sanctumDoorOpen = true;
  base.world.roomId = "scriptorium";
  addTimelineNode(base, {
    nodeId: "n3-script",
    title: "古文辨義",
    summary: "依鏡像法則解開三聯語義石輪，聖壇巨門開啟。",
    roomId: "scriptorium",
    relPos: { x: 0.62, y: 0.46 },
  }, now - 30000);

  base.world.roomId = "sanctum";
  base.world.x = 0;
  base.world.z = -15.5;
  addTimelineNode(base, {
    nodeId: "n4-sanctum",
    title: "踏入銀樹聖壇",
    summary: "抵達穹頂聖壇，壁畫暗示答案藏在尚未分裂的前庭石門之中。",
    roomId: "sanctum",
    relPos: { x: 0.78, y: 0.54 },
  }, now - 20000);

  base.world.astrolabeRings = [2, 0, 4];
  base.world.astrolabeSolved = true;
  base.world.x = -7.8;
  base.world.y = 0;
  base.world.z = -19.2;
  base.world.yaw = Math.PI / 2; // Facing West directly toward the Sanctum E0 side door
  base.world.pitch = -0.02;
  addTimelineNode(base, {
    nodeId: "n5-awakened",
    title: "銀枝重明",
    summary: "逆轉昔時銀紋，三環共振，聖壇中央的銀樹重新綻放。",
    roomId: "sanctum",
    relPos: { x: 0.92, y: 0.48 },
  }, now - 10000);

  for (const g of ["sol", "umb", "now", "past", "open", "seal", "origin", "mirror"] as const) {
    base.knowledge.glyphs[g] = {
      discovered: true,
      source: "銀鏡聖所（快速入口基準）",
      discoveredAt: now - 35000,
      guess: "",
      verified: true,
    };
  }
  upsertEntry(base, {
    id: "obs-sanctum-awakened",
    category: "observation",
    title: "銀枝重明",
    fact: "三環依「今・光・啟」共振，沉睡的結晶銀樹在穹頂天光下重新綻放。",
    source: "銀樹聖壇・星儀核心",
    status: "verified",
    relatedIds: [],
  }, now - 10000);

  base.world.observatory = createInitialObservatorySnapshot();
  base.furthestSnapshot = cloneSnapshot(base.world);
  return base;
}

export const SLIDE_META: Record<SlideId, { glyphId: "G06" | "G01" | "G04" | "G05" | "G08"; label: string }> = {
  print: { glyphId: "G06", label: "刻片（紋・六）" },
  sun: { glyphId: "G01", label: "刻片（紋・一）" },
  water: { glyphId: "G04", label: "刻片（紋・四）" },
  gate: { glyphId: "G05", label: "刻片（紋・五）" },
  mirror: { glyphId: "G08", label: "刻片（紋・八）" },
};

export const OBSERVATORY_SLIDE_IDS: readonly SlideId[] = [
  "print",
  "sun",
  "water",
  "gate",
  "mirror",
] as const;

export function getSlideDisplayName(id: SlideId): string {
  return SLIDE_META[id].label;
}
