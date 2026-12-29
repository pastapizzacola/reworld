import { GLYPH_ORDER, type GlyphId } from "./glyphs";
import { LEGACY_V02_SAVE_KEY, LEGACY_V04_SAVE_KEY } from "./notesStore";
import {
  cloneObservatorySnapshot,
  createInitialObservatorySnapshot,
  OBSERVATORY_SLIDE_IDS,
  type ItemLocation,
  type ObservatorySnapshot,
  type SlideId,
  type SlideState,
} from "./observatory/state";
import {
  cloneSnapshot,
  createNewGameState,
  type Chapter1Edge,
  type Chapter1Signal,
  type ExperimentRecord,
  type GameState,
  type RoomId,
  type TimelineNode,
  type WorldSnapshot,
} from "./state";

/** Independent v0.4.5-proto save namespaces — strictly isolated from reworld.v01*, v02, and v04. */
export const SAVE_KEY = "reworld.v045.save";
export const QUICKTEST_SAVE_KEY = "reworld.v045.quicktest";
export { LEGACY_V02_SAVE_KEY, LEGACY_V04_SAVE_KEY };

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

const VALID_ROOMS = new Set<RoomId>([
  "forecourt",
  "gallery",
  "scriptorium",
  "sanctum",
  "corridor",
  "courtyard",
  "optics",
  "sunken",
  "echo",
  "court",
  "exposure",
  "well",
]);
const VALID_SLIDE_LOCS = new Set<ItemLocation>([
  "table",
  "pocket",
  "projector",
  "alcove",
  "hand",
  "periscope",
  "placed",
]);

function validateObservatory(raw: unknown): ObservatorySnapshot {
  const base = createInitialObservatorySnapshot();
  if (!raw || typeof raw !== "object") return base;
  const o = raw as Record<string, unknown>;
  const clamp01 = (v: unknown, fb: number) =>
    isNum(v) ? Math.min(1, Math.max(0, v)) : fb;
  const num = (v: unknown, fb: number) => (isNum(v) ? v : fb);

  const slides = { ...base.slides };
  const rawSlides = o.slides as Record<string, Record<string, unknown>> | undefined;
  if (rawSlides && typeof rawSlides === "object") {
    for (const id of OBSERVATORY_SLIDE_IDS) {
      const rs = rawSlides[id];
      if (!rs || typeof rs !== "object") continue;
      const loc =
        typeof rs.location === "string" && VALID_SLIDE_LOCS.has(rs.location as ItemLocation)
          ? (rs.location as ItemLocation)
          : base.slides[id].location;
      slides[id] = {
        id,
        glyphId: base.slides[id].glyphId,
        location: loc,
        rotation: num(rs.rotation, base.slides[id].rotation),
        flipped: typeof rs.flipped === "boolean" ? rs.flipped : base.slides[id].flipped,
        px: num(rs.px, base.slides[id].px),
        py: num(rs.py, base.slides[id].py),
        pz: num(rs.pz, base.slides[id].pz),
      } as SlideState;
    }
  }
  const projId =
    typeof o.projectorSlideId === "string" &&
    OBSERVATORY_SLIDE_IDS.includes(o.projectorSlideId as SlideId)
      ? (o.projectorSlideId as SlideId)
      : null;
  const wallOutcome =
    o.wallOutcome === "sealed" || o.wallOutcome === "tuned" || o.wallOutcome === "near-miss"
      ? o.wallOutcome
      : "none";
  const heldTool =
    o.heldTool === "handMirror" || o.heldTool === "coupler" ? o.heldTool : null;
  const hmLoc =
    o.handMirrorLocation === "table" ||
    o.handMirrorLocation === "hand" ||
    o.handMirrorLocation === "periscope" ||
    o.handMirrorLocation === "placed"
      ? o.handMirrorLocation
      : base.handMirrorLocation;
  const cpLoc =
    o.couplerLocation === "alcove" ||
    o.couplerLocation === "hand" ||
    o.couplerLocation === "placed"
      ? o.couplerLocation
      : base.couplerLocation;
  const tuple3 = (v: unknown, fb: [number, number, number]): [number, number, number] =>
    Array.isArray(v) && v.length === 3 && v.every(isNum) ? [v[0], v[1], v[2]] : fb;

  return cloneObservatorySnapshot({
    westDoorOpen: clamp01(o.westDoorOpen, base.westDoorOpen),
    northLatchUnlocked: Boolean(o.northLatchUnlocked),
    northDoorOpen: clamp01(o.northDoorOpen, base.northDoorOpen),
    doorSequenceTriggered: Boolean(o.doorSequenceTriggered),
    wallProgress: clamp01(o.wallProgress, base.wallProgress),
    wallOutcome,
    waterSoundPlayed: Boolean(o.waterSoundPlayed),
    mainMirrorYaw: num(o.mainMirrorYaw, base.mainMirrorYaw),
    mainMirrorPitch: num(o.mainMirrorPitch, base.mainMirrorPitch),
    chairPos: clamp01(o.chairPos, base.chairPos),
    seatedInChair: Boolean(o.seatedInChair),
    blindsOpen: clamp01(o.blindsOpen, base.blindsOpen),
    blindsLatched: typeof o.blindsLatched === "boolean" ? o.blindsLatched : base.blindsLatched,
    slides,
    projectorSlideId: projId,
    smallMirrorYaw: num(o.smallMirrorYaw, base.smallMirrorYaw),
    smallMirrorPitch: num(o.smallMirrorPitch, base.smallMirrorPitch),
    sealedSmallMirrorYaw: isNum(o.sealedSmallMirrorYaw) ? o.sealedSmallMirrorYaw : null,
    sealedSmallMirrorPitch: isNum(o.sealedSmallMirrorPitch) ? o.sealedSmallMirrorPitch : null,
    northTunedNodeCreated: Boolean(o.northTunedNodeCreated),
    holeLidOpen: clamp01(o.holeLidOpen, base.holeLidOpen),
    heldTool,
    handMirrorLocation: hmLoc,
    handMirrorPos: tuple3(o.handMirrorPos, base.handMirrorPos),
    couplerLocation: cpLoc,
    couplerYaw: num(o.couplerYaw, base.couplerYaw),
    couplerPos: tuple3(o.couplerPos, base.couplerPos),
    rubbingTaken: Boolean(o.rubbingTaken),
    armillaryOuterAngle: num(o.armillaryOuterAngle, base.armillaryOuterAngle),
    armillaryLockImpulse: 0,
    armillaryLastLockDir: 0,
    courtyardNodeCreated: Boolean(o.courtyardNodeCreated),
    beforeDoorNodeCreated: Boolean(o.beforeDoorNodeCreated),
    beforeDoorNodeId: typeof o.beforeDoorNodeId === "string" ? o.beforeDoorNodeId : null,
    northAttemptNodeId: typeof o.northAttemptNodeId === "string" ? o.northAttemptNodeId : null,
  });
}
const VALID_GLYPHS = new Set<string>(GLYPH_ORDER);
const VALID_SIGNALS = new Set<string>(["sun", "shade", "echo", "water"]);
const VALID_EDGES = new Set<string>(["rise", "fall"]);

function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function validateSnapshot(raw: unknown): WorldSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (!isNum(s.x) || !isNum(s.y) || !isNum(s.z) || !isNum(s.yaw) || !isNum(s.pitch)) {
    return null;
  }
  if (typeof s.roomId !== "string" || !VALID_ROOMS.has(s.roomId as RoomId)) {
    return null;
  }
  if (!Array.isArray(s.mirrorAngles) || s.mirrorAngles.length !== 2) return null;
  if (!Array.isArray(s.drumGlyphs) || s.drumGlyphs.length !== 3) return null;
  if (!Array.isArray(s.astrolabeRings) || s.astrolabeRings.length !== 3) return null;
  if (
    !s.drumGlyphs.every((g) => typeof g === "string" && VALID_GLYPHS.has(g))
  ) {
    return null;
  }
  const kSignal: Chapter1Signal =
    typeof s.kSignal === "string" && VALID_SIGNALS.has(s.kSignal)
      ? (s.kSignal as Chapter1Signal)
      : "sun";
  const kEdge: Chapter1Edge =
    typeof s.kEdge === "string" && VALID_EDGES.has(s.kEdge)
      ? (s.kEdge as Chapter1Edge)
      : "rise";
  const fSignal: "shade" | "water" =
    s.fSignal === "water" ? "water" : "shade";
  const fEdge: Chapter1Edge =
    typeof s.fEdge === "string" && VALID_EDGES.has(s.fEdge)
      ? (s.fEdge as Chapter1Edge)
      : "fall";

  return cloneSnapshot({
    x: s.x,
    y: s.y,
    z: s.z,
    yaw: s.yaw,
    pitch: s.pitch,
    roomId: s.roomId as RoomId,
    sundialAngle: isNum(s.sundialAngle) ? s.sundialAngle : 0,
    forecourtGateOpen: Boolean(s.forecourtGateOpen),
    shutterOpen: Boolean(s.shutterOpen),
    mirrorAngles: [
      isNum(s.mirrorAngles[0]) ? s.mirrorAngles[0] : 1,
      isNum(s.mirrorAngles[1]) ? s.mirrorAngles[1] : 1,
    ],
    lightBeamSolved: Boolean(s.lightBeamSolved),
    scriptoriumDoorOpen: Boolean(s.scriptoriumDoorOpen),
    drumGlyphs: [
      s.drumGlyphs[0] as GlyphId,
      s.drumGlyphs[1] as GlyphId,
      s.drumGlyphs[2] as GlyphId,
    ],
    sanctumDoorOpen: Boolean(s.sanctumDoorOpen),
    astrolabeRings: [
      isNum(s.astrolabeRings[0]) ? s.astrolabeRings[0] : 0,
      isNum(s.astrolabeRings[1]) ? s.astrolabeRings[1] : 2,
      isNum(s.astrolabeRings[2]) ? s.astrolabeRings[2] : 6,
    ],
    astrolabeSolved: Boolean(s.astrolabeSolved),
    e0SideDoorOpen: Boolean(s.e0SideDoorOpen),
    p1RivetLeft: Boolean(s.p1RivetLeft),
    p1NotchUp: Boolean(s.p1NotchUp),
    p1Solved: Boolean(s.p1Solved),
    p2FloatAbove: Boolean(s.p2FloatAbove),
    p2RiseMarked: Boolean(s.p2RiseMarked),
    p2FallMarked: Boolean(s.p2FallMarked),
    p2Solved: Boolean(s.p2Solved),
    kSignal,
    kEdge,
    kHasRun: Boolean(s.kHasRun),
    kPrintKept: Boolean(s.kPrintKept),
    kHookCaught: Boolean(s.kHookCaught),
    kSolved: Boolean(s.kSolved),
    p5Solved: Boolean(s.p5Solved),
    liftUnlocked: Boolean(s.liftUnlocked),
    hasExposedPlate: Boolean(s.hasExposedPlate),
    fSignal,
    fEdge,
    fHasRun: Boolean(s.fHasRun),
    fPrintKept: Boolean(s.fPrintKept),
    fHookCaught: Boolean(s.fHookCaught),
    fSolved: Boolean(s.fSolved),
    thirteenthOpened: Boolean(s.thirteenthOpened),
    observatory: validateObservatory(s.observatory),
  });
}

function validateNode(raw: unknown): TimelineNode | null {
  if (!raw || typeof raw !== "object") return null;
  const n = raw as Record<string, unknown>;
  if (typeof n.nodeId !== "string" || typeof n.title !== "string") return null;
  if (typeof n.roomId !== "string" || !VALID_ROOMS.has(n.roomId as RoomId)) {
    return null;
  }
  const snap = validateSnapshot(n.worldSnapshot);
  if (!snap) return null;
  const rel = n.relPos as Record<string, unknown> | undefined;
  return {
    nodeId: n.nodeId,
    parentId: typeof n.parentId === "string" ? n.parentId : null,
    order: isNum(n.order) ? n.order : 0,
    relPos: {
      x: rel && isNum(rel.x) ? rel.x : 0.5,
      y: rel && isNum(rel.y) ? rel.y : 0.5,
    },
    title: n.title,
    summary: typeof n.summary === "string" ? n.summary : "",
    roomId: n.roomId as RoomId,
    timestamp: isNum(n.timestamp) ? n.timestamp : Date.now(),
    thumbnail:
      typeof n.thumbnail === "string" && n.thumbnail.startsWith("data:image/")
        ? n.thumbnail.slice(0, 60000)
        : undefined,
    worldSnapshot: snap,
  };
}

function parseSavedState(raw: string): LoadResult {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2)
    ) {
      return { ok: false, reason: "存檔版本不相容。", hasSave: true };
    }
    if (!Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
      return { ok: false, reason: "世界樹節點資料遺失。", hasSave: true };
    }
    const nodes: TimelineNode[] = [];
    for (const rn of parsed.nodes) {
      const vn = validateNode(rn);
      if (!vn) return { ok: false, reason: "世界樹節點結構損壞。", hasSave: true };
      nodes.push(vn);
    }
    const world = validateSnapshot(parsed.world);
    const furthestSnapshot = validateSnapshot(parsed.furthestSnapshot);
    if (!world || !furthestSnapshot) {
      return { ok: false, reason: "世界狀態快照損壞。", hasSave: true };
    }
    const activeNodeId =
      typeof parsed.activeNodeId === "string" &&
      nodes.some((n) => n.nodeId === parsed.activeNodeId)
        ? parsed.activeNodeId
        : nodes[nodes.length - 1].nodeId;
    const recentNodeId =
      typeof parsed.recentNodeId === "string" &&
      nodes.some((n) => n.nodeId === parsed.recentNodeId)
        ? parsed.recentNodeId
        : activeNodeId;
    const furthestNodeId =
      typeof parsed.furthestNodeId === "string" &&
      nodes.some((n) => n.nodeId === parsed.furthestNodeId)
        ? parsed.furthestNodeId
        : nodes[nodes.length - 1].nodeId;

    const base = createNewGameState();
    const rawK = (parsed.knowledge ?? {}) as Record<string, unknown>;
    const rawGlyphs = (rawK.glyphs ?? {}) as Record<string, Record<string, unknown>>;
    const glyphs = base.knowledge.glyphs;
    for (const id of GLYPH_ORDER) {
      const g = rawGlyphs[id];
      if (g && typeof g === "object") {
        glyphs[id] = {
          discovered: Boolean(g.discovered),
          source: typeof g.source === "string" ? g.source : "",
          discoveredAt: isNum(g.discoveredAt) ? g.discoveredAt : 0,
          guess: typeof g.guess === "string" ? g.guess.slice(0, 64) : "",
          verified: Boolean(g.verified),
        };
      }
    }

    const entries =
      rawK.entries && typeof rawK.entries === "object"
        ? (rawK.entries as GameState["knowledge"]["entries"])
        : base.knowledge.entries;

    const experiments =
      rawK.experiments && typeof rawK.experiments === "object"
        ? (rawK.experiments as Record<string, ExperimentRecord>)
        : {};

    const discoveredBranchGlyphs = Array.isArray(rawK.discoveredBranchGlyphs)
      ? rawK.discoveredBranchGlyphs.filter((x): x is string => typeof x === "string")
      : [];
    const discoveredCompounds = Array.isArray(rawK.discoveredCompounds)
      ? rawK.discoveredCompounds.filter((x): x is string => typeof x === "string")
      : [];

    const rawSet = (parsed.settings ?? {}) as Record<string, unknown>;
    const rawHints = (parsed.hintTiersUsed ?? {}) as Record<string, number>;

    const state: GameState = {
      schemaVersion: 2,
      nodes,
      activeNodeId,
      recentNodeId,
      furthestNodeId,
      furthestSnapshot,
      world,
      knowledge: {
        silverSightAwakened: Boolean(rawK.silverSightAwakened),
        pastSealObserved: Boolean(rawK.pastSealObserved),
        entries,
        glyphs,
        // Keep full playerNotes string unmodified (never truncate at 4000 chars)
        playerNotes: typeof rawK.playerNotes === "string" ? rawK.playerNotes : "",
        discoveredBranchGlyphs,
        discoveredCompounds,
        experiments,
        innerRingUnlocked: Boolean(rawK.innerRingUnlocked),
      },
      settings: {
        volume: isNum(rawSet.volume) ? Math.min(1, Math.max(0, rawSet.volume)) : 0.6,
        muted: Boolean(rawSet.muted),
        sensitivity: isNum(rawSet.sensitivity)
          ? Math.min(2, Math.max(0.5, rawSet.sensitivity))
          : 1.0,
        touchMode:
          rawSet.touchMode === "on" || rawSet.touchMode === "off"
            ? rawSet.touchMode
            : "auto",
        quality: rawSet.quality === "smooth" ? "smooth" : "standard",
      },
      hintTiersUsed: rawHints,
      playTimeSec: isNum(parsed.playTimeSec) ? Math.max(0, parsed.playTimeSec) : 0,
      ended: Boolean(parsed.ended),
      chapter1Ended: Boolean(parsed.chapter1Ended),
      movedOnce: Boolean(parsed.movedOnce),
      isQuickTest: Boolean(parsed.isQuickTest),
    };
    return {
      ok: true,
      state,
      hasSave: true,
      migratedFromV02: parsed.schemaVersion === 1,
    };
  } catch {
    return { ok: false, reason: "存檔內容無法解析（已保留原資料）。", hasSave: true };
  }
}

export type LoadResult =
  | { ok: true; state: GameState; hasSave: true; migratedFromV02?: boolean }
  | { ok: true; state: null; hasSave: false }
  | { ok: false; reason: string; hasSave: true };

export function saveGame(
  state: GameState,
  storage: StorageLike | null = getDefaultStorage(),
  storageKey = SAVE_KEY,
): boolean {
  if (!storage) return false;
  try {
    const serialized = JSON.stringify(state);
    storage.setItem(storageKey, serialized);
    return true;
  } catch {
    // Quota fallback: strip thumbnails and retry once
    try {
      const lite: GameState = {
        ...state,
        nodes: state.nodes.map((n) => ({ ...n, thumbnail: undefined })),
      };
      storage.setItem(storageKey, JSON.stringify(lite));
      return true;
    } catch {
      return false;
    }
  }
}

export function loadGame(
  storage: StorageLike | null = getDefaultStorage(),
  storageKey = SAVE_KEY,
  allowLegacyMigration = storageKey === SAVE_KEY,
): LoadResult {
  if (!storage) return { ok: true, state: null, hasSave: false };
  let raw: string | null = null;
  try {
    raw = storage.getItem(storageKey);
  } catch {
    return { ok: false, reason: "無法讀取本機存檔空間。", hasSave: false as true };
  }
  if (raw) {
    return parseSavedState(raw);
  }
  if (!allowLegacyMigration) {
    return { ok: true, state: null, hasSave: false };
  }
  // Read-only fallback migration ONLY for formal save (never mutates v0.4.0 or v0.2.0 saves)
  for (const legacyKey of [LEGACY_V04_SAVE_KEY, LEGACY_V02_SAVE_KEY]) {
    try {
      const legacyRaw = storage.getItem(legacyKey);
      if (legacyRaw) {
        const migrated = parseSavedState(legacyRaw);
        if (migrated.ok && migrated.state) {
          return {
            ok: true,
            state: migrated.state,
            hasSave: true,
            migratedFromV02: true,
          };
        }
      }
    } catch {
      // Ignore legacy read error
    }
  }
  return { ok: true, state: null, hasSave: false };
}

export function clearSave(
  storage: StorageLike | null = getDefaultStorage(),
  storageKey = SAVE_KEY,
): void {
  if (!storage) return;
  try {
    storage.removeItem(storageKey);
  } catch {
    // ignore storage errors
  }
}
