import { GLYPH_ORDER, type GlyphId } from "./glyphs";

export type RoomId = "forecourt" | "gallery" | "scriptorium" | "sanctum";

export type GameMode =
  | "title"
  | "explore"
  | "inspect"
  | "tree"
  | "journal"
  | "menu"
  | "ending";

export const ROOM_LABELS: Record<RoomId, string> = {
  forecourt: "晨光前庭",
  gallery: "鏡影迴廊",
  scriptorium: "星環書庫",
  sanctum: "銀樹聖壇",
};

export interface WorldSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roomId: RoomId;
  // Puzzle 1: Sundial pedestal
  sundialAngle: number; // 0..7
  forecourtGateOpen: boolean;
  // Puzzle 2: Hall of Reflections light beam
  shutterOpen: boolean;
  mirrorAngles: [number, number]; // 0..7 each (45° steps)
  lightBeamSolved: boolean;
  scriptoriumDoorOpen: boolean;
  // Puzzle 3: Scriptorium Tri-Glyph Lock
  drumGlyphs: [GlyphId, GlyphId, GlyphId];
  sanctumDoorOpen: boolean;
  // Puzzle 5: Sanctum Silver Axis Astrolabe
  astrolabeRings: [number, number, number]; // 0..7 each (outer, middle, inner)
  astrolabeSolved: boolean;
}

export interface TimelineNode {
  nodeId: string;
  /** Reserved for future branching world trees; linear chain in v0.2.0. */
  parentId: string | null;
  order: number;
  /** Normalized relative coordinates reserved for organic branch layout. */
  relPos: { x: number; y: number };
  title: string;
  summary: string;
  roomId: RoomId;
  timestamp: number;
  thumbnail?: string;
  worldSnapshot: WorldSnapshot;
}

export type EntryCategory = "object" | "place" | "observation" | "lead";
export type EntryStatus = "observed" | "verified";

export interface KnowledgeEntry {
  id: string;
  category: EntryCategory;
  title: string;
  fact: string;
  source: string;
  discoveredAt: number;
  status: EntryStatus;
  relatedIds: string[];
  resolved?: boolean;
}

export interface GlyphKnowledge {
  discovered: boolean;
  source: string;
  discoveredAt: number;
  /** Player-entered hypothesis (never auto-filled with answer). */
  guess: string;
  verified: boolean;
}

export interface KnowledgeState {
  /** Unlocked upon completing Puzzle 1; persists across temporal rewinds. */
  silverSightAwakened: boolean;
  /** Set true ONLY after rewinding to Node 0, enabling Silver Sight, and inspecting the closed Forecourt Gate. */
  pastSealObserved: boolean;
  entries: Record<string, KnowledgeEntry>;
  glyphs: Record<GlyphId, GlyphKnowledge>;
  /** Freeform personal deduction scratchpad in Journal (J). */
  playerNotes: string;
}

export type TouchMode = "auto" | "on" | "off";
export type QualityMode = "standard" | "smooth";

export interface GameSettings {
  volume: number; // 0..1
  muted: boolean;
  sensitivity: number; // 0.5..2.0
  touchMode: TouchMode;
  quality: QualityMode;
}

export interface GameState {
  schemaVersion: 1;
  nodes: TimelineNode[];
  activeNodeId: string;
  furthestNodeId: string;
  furthestSnapshot: WorldSnapshot;
  world: WorldSnapshot;
  knowledge: KnowledgeState;
  settings: GameSettings;
  hintTiersUsed: Record<string, number>;
  playTimeSec: number;
  ended: boolean;
  /** Onboarding tracker so one-line hint hides naturally after first movement. */
  movedOnce: boolean;
}

export function cloneSnapshot(snap: WorldSnapshot): WorldSnapshot {
  return {
    x: snap.x,
    y: snap.y,
    z: snap.z,
    yaw: snap.yaw,
    pitch: snap.pitch,
    roomId: snap.roomId,
    sundialAngle: snap.sundialAngle,
    forecourtGateOpen: snap.forecourtGateOpen,
    shutterOpen: snap.shutterOpen,
    mirrorAngles: [snap.mirrorAngles[0], snap.mirrorAngles[1]],
    lightBeamSolved: snap.lightBeamSolved,
    scriptoriumDoorOpen: snap.scriptoriumDoorOpen,
    drumGlyphs: [snap.drumGlyphs[0], snap.drumGlyphs[1], snap.drumGlyphs[2]],
    sanctumDoorOpen: snap.sanctumDoorOpen,
    astrolabeRings: [
      snap.astrolabeRings[0],
      snap.astrolabeRings[1],
      snap.astrolabeRings[2],
    ],
    astrolabeSolved: snap.astrolabeSolved,
  };
}

export function createInitialSnapshot(): WorldSnapshot {
  return {
    x: 0,
    y: 0,
    z: 13.6,
    yaw: 0, // Looking toward -Z (into the courtyard, sundial, and gate)
    pitch: -0.05,
    roomId: "forecourt",
    sundialAngle: 0,
    forecourtGateOpen: false,
    shutterOpen: false,
    mirrorAngles: [1, 1],
    lightBeamSolved: false,
    scriptoriumDoorOpen: false,
    drumGlyphs: ["umb", "past", "seal"],
    sanctumDoorOpen: false,
    astrolabeRings: [0, 2, 6],
    astrolabeSolved: false,
  };
}

function createInitialGlyphKnowledge(): Record<GlyphId, GlyphKnowledge> {
  const out = {} as Record<GlyphId, GlyphKnowledge>;
  for (const id of GLYPH_ORDER) {
    out[id] = {
      discovered: false,
      source: "",
      discoveredAt: 0,
      guess: "",
      verified: false,
    };
  }
  return out;
}

export function createNewGameState(now = Date.now()): GameState {
  const initialWorld = createInitialSnapshot();
  const rootNode: TimelineNode = {
    nodeId: "n0-arrival",
    parentId: null,
    order: 0,
    relPos: { x: 0.08, y: 0.5 },
    title: "初入晨光前庭",
    summary: "鏡紋石門尚且閉合，日晷石座沐浴在斜陽之中。",
    roomId: "forecourt",
    timestamp: now,
    worldSnapshot: cloneSnapshot(initialWorld),
  };

  return {
    schemaVersion: 1,
    nodes: [rootNode],
    activeNodeId: rootNode.nodeId,
    furthestNodeId: rootNode.nodeId,
    furthestSnapshot: cloneSnapshot(initialWorld),
    world: cloneSnapshot(initialWorld),
    knowledge: {
      silverSightAwakened: false,
      pastSealObserved: false,
      entries: {
        "place-forecourt": {
          id: "place-forecourt",
          category: "place",
          title: "晨光前庭",
          fact: "露天石柱迴廊圍繞著淺水倒影池。北側立著一座緊閉的鏡紋石門，門前有一座日晷石座。",
          source: "初入遺跡",
          discoveredAt: now,
          status: "observed",
          relatedIds: ["lead-gate"],
        },
        "lead-gate": {
          id: "lead-gate",
          category: "lead",
          title: "緊閉的鏡紋石門",
          fact: "石門中央沒有鑰匙孔，卻與前庭日晷石座在同一條軸線上。或許要先觀察石座與石碑。",
          source: "晨光前庭",
          discoveredAt: now,
          status: "observed",
          relatedIds: ["place-forecourt"],
          resolved: false,
        },
      },
      glyphs: createInitialGlyphKnowledge(),
      playerNotes: "",
    },
    settings: {
      volume: 0.6,
      muted: false,
      sensitivity: 1.0,
      touchMode: "auto",
      quality: "standard",
    },
    hintTiersUsed: {},
    playTimeSec: 0,
    ended: false,
    movedOnce: false,
  };
}

export function detectRoomId(x: number, z: number): RoomId {
  if (z >= 2.0) return "forecourt";
  if (z <= -12.0) return "sanctum";
  if (x < -11.0) return "scriptorium";
  return "gallery";
}

export function getSafeSpawnForRoom(roomId: RoomId): {
  x: number;
  z: number;
  yaw: number;
} {
  switch (roomId) {
    case "forecourt":
      return { x: 0, z: 13.4, yaw: 0 };
    case "gallery":
      return { x: 0, z: -0.4, yaw: 0 };
    case "scriptorium":
      return { x: -13.2, z: -5.0, yaw: Math.PI / 2 };
    case "sanctum":
      return { x: 0, z: -14.2, yaw: 0 };
  }
}

export function upsertEntry(
  state: GameState,
  entry: Omit<KnowledgeEntry, "discoveredAt">,
  now = Date.now(),
): boolean {
  const existing = state.knowledge.entries[entry.id];
  if (existing) {
    // Preserve original discovery time; allow upgrading observed -> verified or resolving leads
    if (entry.status === "verified" && existing.status !== "verified") {
      existing.status = "verified";
    }
    if (entry.resolved !== undefined && existing.resolved !== entry.resolved) {
      existing.resolved = entry.resolved;
    }
    if (entry.fact.length > 0 && entry.fact !== existing.fact) {
      existing.fact = entry.fact;
    }
    for (const rel of entry.relatedIds) {
      if (!existing.relatedIds.includes(rel)) existing.relatedIds.push(rel);
    }
    return false;
  }
  state.knowledge.entries[entry.id] = {
    ...entry,
    discoveredAt: now,
  };
  return true;
}

export function discoverGlyph(
  state: GameState,
  glyph: GlyphId,
  source: string,
  now = Date.now(),
): boolean {
  const g = state.knowledge.glyphs[glyph];
  if (g.discovered) return false;
  g.discovered = true;
  g.source = source;
  g.discoveredAt = now;
  return true;
}

export function verifyGlyph(state: GameState, glyph: GlyphId, source: string, now = Date.now()): void {
  const g = state.knowledge.glyphs[glyph];
  if (!g.discovered) {
    g.discovered = true;
    g.source = source;
    g.discoveredAt = now;
  }
  g.verified = true;
}

export function addTimelineNode(
  state: GameState,
  spec: {
    nodeId: string;
    title: string;
    summary: string;
    roomId: RoomId;
    relPos: { x: number; y: number };
    thumbnail?: string;
  },
  now = Date.now(),
): TimelineNode | null {
  const existing = state.nodes.find((n) => n.nodeId === spec.nodeId);
  if (existing) {
    if (spec.thumbnail && !existing.thumbnail) {
      existing.thumbnail = spec.thumbnail;
    }
    return null;
  }
  const parent = state.nodes[state.nodes.length - 1];
  const node: TimelineNode = {
    nodeId: spec.nodeId,
    parentId: parent ? parent.nodeId : null,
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
  state.furthestNodeId = node.nodeId;
  state.furthestSnapshot = cloneSnapshot(state.world);
  return node;
}

export function formatPlayTime(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m} 分 ${String(s).padStart(2, "0")} 秒`;
}
