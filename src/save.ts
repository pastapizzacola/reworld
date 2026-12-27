import { GLYPH_ORDER, type GlyphId } from "./glyphs";
import {
  cloneSnapshot,
  createNewGameState,
  type GameState,
  type RoomId,
  type TimelineNode,
  type WorldSnapshot,
} from "./state";

/** Independent save namespace — strictly isolated from legacy reworld.v01* keys. */
export const SAVE_KEY = "reworld.v02.save";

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
]);
const VALID_GLYPHS = new Set<string>(GLYPH_ORDER);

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

export type LoadResult =
  | { ok: true; state: GameState; hasSave: true }
  | { ok: true; state: null; hasSave: false }
  | { ok: false; reason: string; hasSave: true };

export function saveGame(
  state: GameState,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const serialized = JSON.stringify(state);
    storage.setItem(SAVE_KEY, serialized);
    return true;
  } catch {
    // Quota fallback: strip thumbnails and retry once
    try {
      const lite: GameState = {
        ...state,
        nodes: state.nodes.map((n) => ({ ...n, thumbnail: undefined })),
      };
      storage.setItem(SAVE_KEY, JSON.stringify(lite));
      return true;
    } catch {
      return false;
    }
  }
}

export function loadGame(
  storage: StorageLike | null = getDefaultStorage(),
): LoadResult {
  if (!storage) return { ok: true, state: null, hasSave: false };
  let raw: string | null = null;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch {
    return { ok: false, reason: "無法讀取本機存檔空間。", hasSave: false as true };
  }
  if (!raw) return { ok: true, state: null, hasSave: false };

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || parsed.schemaVersion !== 1) {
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

    const rawSet = (parsed.settings ?? {}) as Record<string, unknown>;
    const rawHints = (parsed.hintTiersUsed ?? {}) as Record<string, number>;

    const state: GameState = {
      schemaVersion: 1,
      nodes,
      activeNodeId,
      furthestNodeId,
      furthestSnapshot,
      world,
      knowledge: {
        silverSightAwakened: Boolean(rawK.silverSightAwakened),
        pastSealObserved: Boolean(rawK.pastSealObserved),
        entries,
        glyphs,
        playerNotes:
          typeof rawK.playerNotes === "string"
            ? rawK.playerNotes.slice(0, 4000)
            : "",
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
      movedOnce: Boolean(parsed.movedOnce),
    };
    return { ok: true, state, hasSave: true };
  } catch {
    return { ok: false, reason: "存檔內容無法解析（已保留原資料）。", hasSave: true };
  }
}

export function clearSave(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    // ignore storage errors
  }
}
