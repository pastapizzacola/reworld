import { getChapter1Hint } from "./chapter1";
import { isCompoundC01Formed } from "./observatory/state";
import { glyphByIndex, glyphIndex, type GlyphId } from "./glyphs";
import {
  addTimelineNode,
  cloneSnapshot,
  discoverGlyph,
  upsertEntry,
  verifyGlyph,
  type GameState,
  type TimelineNode,
} from "./state";

// Exact puzzle solution constants (single source of truth for mechanics & unit tests)
export const PUZZLE1_SUNDIAL_TARGET = 2; // Align pointer with carved `sol` ray mark
export const PUZZLE2_MIRROR_A_TARGET = 3; // 135° -> bounces beam from East emitter directly West to Mirror B
export const PUZZLE2_MIRROR_B_TARGET = 5; // 225° -> bounces beam from Mirror B directly North to Silver Receptor
export const PUZZLE3_PROMPT_GLYPHS: readonly [GlyphId, GlyphId, GlyphId] = [
  "umb",
  "seal",
  "mirror",
];
export const PUZZLE3_TARGET_GLYPHS: readonly [GlyphId, GlyphId, GlyphId] = [
  "sol",
  "open",
  "origin",
];
export const PUZZLE4_GATE_MIRROR_GLYPHS: readonly [GlyphId, GlyphId, GlyphId] = [
  "past",
  "umb",
  "seal",
];
// Mirror rule inversion of [past, umb, seal] -> [now, sol, open]
export const PUZZLE5_TARGET_GLYPHS: readonly [GlyphId, GlyphId, GlyphId] = [
  "now",
  "sol",
  "open",
];
export const PUZZLE5_TARGET_INDICES: readonly [number, number, number] = [
  glyphIndex("now"), // 2
  glyphIndex("sol"), // 0
  glyphIndex("open"), // 4
];

export function wrap8(n: number): number {
  return ((Math.round(n) % 8) + 8) % 8;
}

export interface PuzzleOutcome {
  changed: boolean;
  solvedNow: boolean;
  nodeCreated: TimelineNode | null;
  toast?: string;
}

/**
 * Puzzle 1: Rotate Sundial Pedestal gnomon ring (0..7).
 * Solving awakens Silver Sight (F), opens Forecourt Gate, and unlocks Node 1.
 */
export function setSundialAngle(
  state: GameState,
  angle: number,
  thumbnail?: string,
  now = Date.now(),
): PuzzleOutcome {
  const next = wrap8(angle);
  const changed = state.world.sundialAngle !== next;
  state.world.sundialAngle = next;

  if (state.world.forecourtGateOpen || next !== PUZZLE1_SUNDIAL_TARGET) {
    return { changed, solvedNow: false, nodeCreated: null };
  }

  state.world.forecourtGateOpen = true;
  state.knowledge.silverSightAwakened = true;
  discoverGlyph(state, "sol", "晨光前庭・日晷石座", now);
  verifyGlyph(state, "sol", "日晷對位驗證", now);
  upsertEntry(
    state,
    {
      id: "lead-gate",
      category: "lead",
      title: "緊閉的鏡紋石門",
      fact: "石門中央的日晷軸線已啟動，門扉向兩側分開。",
      source: "晨光前庭・日晷石座",
      status: "verified",
      relatedIds: ["obs-silver-sight"],
      resolved: true,
    },
    now,
  );
  upsertEntry(
    state,
    {
      id: "obs-silver-sight",
      category: "observation",
      title: "銀光視界（F）",
      fact: "日晷對準陽光時，石座喚醒了一層銀色微光。按下 F 可在常態與銀光視界間切換，顯影隱藏的古紋。",
      source: "晨光前庭・銀鏡座",
      status: "verified",
      relatedIds: ["place-gallery"],
    },
    now,
  );
  upsertEntry(
    state,
    {
      id: "place-gallery",
      category: "place",
      title: "鏡影迴廊",
      fact: "鏡紋石門後通往一道有中央水渠與天窗的迴廊，兩座青銅鏡柱靜立兩側。",
      source: "鏡紋石門",
      status: "observed",
      relatedIds: ["obs-silver-sight"],
    },
    now,
  );

  const node = addTimelineNode(
    state,
    {
      nodeId: "n1-gate",
      title: "鏡門初啟",
      summary: "轉動日晷對準光紋，銀光視界喚醒，前庭石門向兩側分裂開啟。",
      roomId: "forecourt",
      relPos: { x: 0.25, y: 0.44 },
      thumbnail,
    },
    now,
  );

  return {
    changed: true,
    solvedNow: true,
    nodeCreated: node,
    toast: "鏡紋石門已開啟 · 按 F 切換銀光視界",
  };
}

/**
 * Pure 2D light-beam path computation for Hall of Reflections (Room 2).
 * World coordinates (x, z):
 *   Emitter (East wall): (7.2, -5.0) shooting directly West (-1, 0)
 *   Mirror A (East plinth): (3.2, -5.0)
 *   Mirror B (West plinth): (-3.2, -5.0)
 *   Silver Receptor (North wall): (-3.2, -10.8)
 */
export interface BeamPoint {
  x: number;
  z: number;
}

export interface BeamPath {
  points: BeamPoint[];
  hitMirrorA: boolean;
  hitMirrorB: boolean;
  hitReceptor: boolean;
}

export function computeBeamPath(
  shutterOpen: boolean,
  mirrorAAngle: number,
  mirrorBAngle: number,
): BeamPath {
  const start: BeamPoint = { x: 7.4, z: -5.0 };
  if (!shutterOpen) {
    return { points: [start], hitMirrorA: false, hitMirrorB: false, hitReceptor: false };
  }
  const mA: BeamPoint = { x: 3.2, z: -5.0 };
  const mB: BeamPoint = { x: -3.2, z: -5.0 };
  const receptor: BeamPoint = { x: -3.2, z: -10.6 };

  const a = wrap8(mirrorAAngle);
  const b = wrap8(mirrorBAngle);

  // Determine outgoing ray direction from Mirror A when hit by West-bound beam (-1, 0)
  // Step 3 (135°): sends beam straight West (-1, 0) across to Mirror B!
  // Other angles scatter to surrounding walls/pillars for immediate visual feedback.
  if (a !== PUZZLE2_MIRROR_A_TARGET) {
    const dirMap: Record<number, BeamPoint> = {
      0: { x: 3.2, z: -10.6 }, // North
      1: { x: 6.4, z: -10.2 }, // NE
      2: { x: 7.2, z: -5.0 }, // Back East
      4: { x: -0.6, z: -1.4 }, // SW
      5: { x: 3.2, z: 1.0 }, // South
      6: { x: 6.4, z: 0.6 }, // SE
      7: { x: 0.2, z: -9.8 }, // NW
    };
    return {
      points: [start, mA, dirMap[a] ?? { x: 3.2, z: -1.2 }],
      hitMirrorA: true,
      hitMirrorB: false,
      hitReceptor: false,
    };
  }

  // Beam hit Mirror B at (-3.2, -5.0) traveling West (-1, 0)
  if (b !== PUZZLE2_MIRROR_B_TARGET) {
    const dirMapB: Record<number, BeamPoint> = {
      0: { x: -8.6, z: -5.0 }, // Pass straight West
      1: { x: -7.6, z: -9.4 }, // NW
      2: { x: -3.2, z: 0.6 }, // South
      3: { x: 1.6, z: -0.2 }, // SE
      4: { x: -7.4, z: -0.8 }, // SW
      6: { x: 0.8, z: -9.8 }, // NE
      7: { x: 2.0, z: -5.0 }, // Back East
    };
    return {
      points: [start, mA, mB, dirMapB[b] ?? { x: -8.6, z: -5.0 }],
      hitMirrorA: true,
      hitMirrorB: true,
      hitReceptor: false,
    };
  }

  // Full alignment: Emitter -> Mirror A -> Mirror B -> Silver Receptor!
  return {
    points: [start, mA, mB, receptor],
    hitMirrorA: true,
    hitMirrorB: true,
    hitReceptor: true,
  };
}

function checkBeamPuzzle(
  state: GameState,
  thumbnail?: string,
  now = Date.now(),
): PuzzleOutcome {
  const path = computeBeamPath(
    state.world.shutterOpen,
    state.world.mirrorAngles[0],
    state.world.mirrorAngles[1],
  );
  if (state.world.lightBeamSolved || !path.hitReceptor) {
    return { changed: true, solvedNow: false, nodeCreated: null };
  }

  state.world.lightBeamSolved = true;
  state.world.scriptoriumDoorOpen = true;
  upsertEntry(
    state,
    {
      id: "obs-beam-solved",
      category: "observation",
      title: "三鏡折光陣貫通",
      fact: "天窗日光經鏡柱 A 與鏡柱 B 折射後擊中北側銀光接收水晶，地面銀脈亮起，西側星環書庫的石門隨即打開。",
      source: "鏡影迴廊・銀光接收水晶",
      status: "verified",
      relatedIds: ["place-scriptorium"],
    },
    now,
  );
  upsertEntry(
    state,
    {
      id: "place-scriptorium",
      category: "place",
      title: "星環書庫",
      fact: "迴廊西側拱門通往一間圓孔天窗書庫，陳列著三座圖示石板與一座懸吊銅鏡的三聯石輪門鎖。",
      source: "鏡影迴廊西側拱門",
      status: "observed",
      relatedIds: ["obs-beam-solved"],
    },
    now,
  );

  const node = addTimelineNode(
    state,
    {
      nodeId: "n2-light",
      title: "光路貫通",
      summary: "打開遮光銅閘並校準雙鏡柱，陽光擊中銀光水晶，星環書庫開啟。",
      roomId: "gallery",
      relPos: { x: 0.44, y: 0.56 },
      thumbnail,
    },
    now,
  );

  return {
    changed: true,
    solvedNow: true,
    nodeCreated: node,
    toast: "光路貫通 · 星環書庫石門已開啟",
  };
}

export function setPrismShutter(
  state: GameState,
  open: boolean,
  thumbnail?: string,
  now = Date.now(),
): PuzzleOutcome {
  if (state.world.shutterOpen === open) {
    return { changed: false, solvedNow: false, nodeCreated: null };
  }
  state.world.shutterOpen = open;
  if (open) {
    upsertEntry(
      state,
      {
        id: "obj-prism-shutter",
        category: "object",
        title: "天窗遮光銅閘",
        fact: "拉開銅閘後，一道清晰的金色陽光從東壁稜鏡射入迴廊。",
        source: "鏡影迴廊東側",
        status: "observed",
        relatedIds: ["place-gallery"],
      },
      now,
    );
  }
  return checkBeamPuzzle(state, thumbnail, now);
}

export function setMirrorAngle(
  state: GameState,
  mirrorIdx: 0 | 1,
  angle: number,
  thumbnail?: string,
  now = Date.now(),
): PuzzleOutcome {
  const next = wrap8(angle);
  if (state.world.mirrorAngles[mirrorIdx] === next) {
    return { changed: false, solvedNow: false, nodeCreated: null };
  }
  state.world.mirrorAngles[mirrorIdx] = next;
  return checkBeamPuzzle(state, thumbnail, now);
}

/**
 * Puzzle 3: Scriptorium Tri-Glyph Cylinder Lock.
 * Displays mirrored glyphs [umb, seal, mirror] with `origin` emblem ->
 * Player aligns the 3 stone drums to upright duals [sol, open, origin].
 */
export function setDrumGlyph(
  state: GameState,
  drumIdx: 0 | 1 | 2,
  glyph: GlyphId,
  thumbnail?: string,
  now = Date.now(),
): PuzzleOutcome {
  if (state.world.drumGlyphs[drumIdx] === glyph) {
    return { changed: false, solvedNow: false, nodeCreated: null };
  }
  state.world.drumGlyphs[drumIdx] = glyph;

  const solved =
    state.world.drumGlyphs[0] === PUZZLE3_TARGET_GLYPHS[0] &&
    state.world.drumGlyphs[1] === PUZZLE3_TARGET_GLYPHS[1] &&
    state.world.drumGlyphs[2] === PUZZLE3_TARGET_GLYPHS[2];

  if (state.world.sanctumDoorOpen || !solved) {
    return { changed: true, solvedNow: false, nodeCreated: null };
  }

  state.world.sanctumDoorOpen = true;
  for (const g of ["sol", "umb", "open", "seal", "origin", "mirror"] as GlyphId[]) {
    verifyGlyph(state, g, "星環書庫・三聯石輪驗證", now);
  }
  upsertEntry(
    state,
    {
      id: "obs-mirror-rule-verified",
      category: "observation",
      title: "鏡像對偶法則已驗證",
      fact: "三聯石輪成功對位，證明水平翻轉的字紋代表對立概念：影↔光、封↔啟、鏡↔源。",
      source: "星環書庫・三聯石輪",
      status: "verified",
      relatedIds: ["stele-mirror-grammar", "place-sanctum"],
    },
    now,
  );
  upsertEntry(
    state,
    {
      id: "place-sanctum",
      category: "place",
      title: "銀樹聖壇",
      fact: "迴廊北側巨門已開啟，裡面是一座圓頂八角聖壇，中央立著休眠的結晶銀樹與三環星儀。",
      source: "鏡影迴廊北側聖壇石門",
      status: "observed",
      relatedIds: ["obs-mirror-rule-verified"],
    },
    now,
  );

  const node = addTimelineNode(
    state,
    {
      nodeId: "n3-script",
      title: "古文辨義",
      summary: "依鏡像法則解開三聯語義石輪，聖壇巨門開啟。",
      roomId: "scriptorium",
      relPos: { x: 0.62, y: 0.46 },
      thumbnail,
    },
    now,
  );

  return {
    changed: true,
    solvedNow: true,
    nodeCreated: node,
    toast: "古文驗證成功 · 銀樹聖壇石門已開啟",
  };
}

export function cycleDrumGlyph(
  state: GameState,
  drumIdx: 0 | 1 | 2,
  delta: number,
  thumbnail?: string,
  now = Date.now(),
): PuzzleOutcome {
  const cur = glyphIndex(state.world.drumGlyphs[drumIdx]);
  return setDrumGlyph(state, drumIdx, glyphByIndex(cur + delta), thumbnail, now);
}

/**
 * Unlock Node 4 when player first physically steps into Room 4 (Sanctum).
 */
export function onEnterSanctum(
  state: GameState,
  thumbnail?: string,
  now = Date.now(),
): TimelineNode | null {
  if (state.nodes.some((n) => n.nodeId === "n4-sanctum")) return null;
  upsertEntry(
    state,
    {
      id: "lead-past-gate",
      category: "lead",
      title: "聖壇壁畫指向閉合之門",
      fact: "中央星儀缺少最後三枚啟動序列。壁畫描繪著「尚未分裂的晨光前庭石門」，並標示銀眼與昔時之紋。",
      source: "銀樹聖壇・壁畫",
      status: "observed",
      relatedIds: ["place-sanctum", "obs-silver-sight"],
      resolved: false,
    },
    now,
  );
  discoverGlyph(state, "now", "銀樹聖壇・星儀環帶", now);
  discoverGlyph(state, "past", "銀樹聖壇・壁畫", now);
  return addTimelineNode(
    state,
    {
      nodeId: "n4-sanctum",
      title: "踏入銀樹聖壇",
      summary: "抵達穹頂聖壇，壁畫暗示答案藏在尚未分裂的前庭石門之中。",
      roomId: "sanctum",
      relPos: { x: 0.78, y: 0.54 },
      thumbnail,
    },
    now,
  );
}

/**
 * Puzzle 4: Inspecting the closed Forecourt Gate with Silver Sight (F) active.
 * Persists `pastSealObserved` in knowledge even after returning to furthest node!
 */
export function inspectClosedForecourtGate(
  state: GameState,
  silverSightActive: boolean,
  now = Date.now(),
): { revealed: boolean; newlyRecorded: boolean; toast: string } {
  if (state.world.forecourtGateOpen) {
    return {
      revealed: false,
      newlyRecorded: false,
      toast: "石門已向兩側分裂，門面中央的刻紋無法完整讀取。",
    };
  }
  if (!silverSightActive) {
    return {
      revealed: false,
      newlyRecorded: false,
      toast: state.knowledge.silverSightAwakened
        ? "石門表面似乎有極淡的蝕刻紋路……或許可以開啟銀光視界（F）。"
        : "閉合的石門表面刻著不明凹痕，目前無法讀清。",
    };
  }

  const newlyRecorded = !state.knowledge.pastSealObserved;
  state.knowledge.pastSealObserved = true;
  for (const g of PUZZLE4_GATE_MIRROR_GLYPHS) {
    discoverGlyph(state, g, "回溯初入前庭・閉合鏡紋石門", now);
  }
  upsertEntry(
    state,
    {
      id: "obs-past-seal-glyphs",
      category: "observation",
      title: "昔時銀紋（閉合石門）",
      fact: "在銀光視界下，閉合的前庭石門中央浮現三枚鏡像銀紋（由外至內）：「昔・影・封」，旁註鏡像分隔符號。這項發現已寫入知識庫，可透過世界樹返回最遠進度。",
      source: "初入前庭節點・銀光視界",
      status: "verified",
      relatedIds: ["lead-past-gate", "obs-mirror-rule-verified"],
    },
    now,
  );
  upsertEntry(
    state,
    {
      id: "lead-past-gate",
      category: "lead",
      title: "聖壇壁畫指向閉合之門",
      fact: "已在閉合石門上讀得三枚鏡像銀紋「昔・影・封」。現在可返回銀樹聖壇操作星儀核心。",
      source: "初入前庭節點・銀光視界",
      status: "verified",
      relatedIds: ["obs-past-seal-glyphs"],
      resolved: true,
    },
    now,
  );

  return {
    revealed: true,
    newlyRecorded,
    toast: newlyRecorded
      ? "顯影昔時銀紋：已記錄於探索筆記（J）"
      : "門面銀紋：「昔・影・封」（鏡像）",
  };
}

/**
 * Puzzle 5: Silver Axis Astrolabe concentric ring rotation + activation latch.
 */
export function setAstrolabeRing(
  state: GameState,
  ringIdx: 0 | 1 | 2,
  index: number,
): boolean {
  const next = wrap8(index);
  if (state.world.astrolabeRings[ringIdx] === next) return false;
  state.world.astrolabeRings[ringIdx] = next;
  return true;
}

export function isAstrolabeAligned(state: GameState): boolean {
  return (
    state.world.astrolabeRings[0] === PUZZLE5_TARGET_INDICES[0] &&
    state.world.astrolabeRings[1] === PUZZLE5_TARGET_INDICES[1] &&
    state.world.astrolabeRings[2] === PUZZLE5_TARGET_INDICES[2]
  );
}

export function activateAstrolabe(
  state: GameState,
  thumbnail?: string,
  now = Date.now(),
): PuzzleOutcome {
  if (state.world.astrolabeSolved) {
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: "銀樹星儀已處於喚醒狀態。",
    };
  }
  if (!isAstrolabeAligned(state)) {
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: "三環未能共振，鎖栓紋絲不動。",
    };
  }

  state.world.astrolabeSolved = true;
  state.ended = true;
  verifyGlyph(state, "now", "銀樹星儀共振驗證", now);
  verifyGlyph(state, "past", "銀樹星儀共振驗證", now);
  upsertEntry(
    state,
    {
      id: "obs-sanctum-awakened",
      category: "observation",
      title: "銀枝重明",
      fact: "三環依「今・光・啟」共振，沉睡的結晶銀樹在穹頂天光下重新綻放。",
      source: "銀樹聖壇・星儀核心",
      status: "verified",
      relatedIds: ["obs-past-seal-glyphs"],
    },
    now,
  );

  const node = addTimelineNode(
    state,
    {
      nodeId: "n5-awakened",
      title: "銀枝重明",
      summary: "逆轉昔時銀紋，三環共振，聖壇中央的銀樹重新綻放。",
      roomId: "sanctum",
      relPos: { x: 0.92, y: 0.48 },
      thumbnail,
    },
    now,
  );

  return {
    changed: true,
    solvedNow: true,
    nodeCreated: node,
    toast: "銀樹星儀共振完成 · 銀枝重明",
  };
}

/**
 * Rewind world state to a historical node while preserving ALL knowledge
 * and keeping the furthest-progress snapshot intact for safe one-click return.
 */
export function rewindToNode(state: GameState, targetNodeId: string): boolean {
  const target = state.nodes.find((n) => n.nodeId === targetNodeId);
  if (!target) return false;
  if (targetNodeId === state.activeNodeId) return false;

  // Save current furthest state before departing it
  if (state.activeNodeId === state.furthestNodeId) {
    state.furthestSnapshot = cloneSnapshot(state.world);
  }
  state.world = cloneSnapshot(target.worldSnapshot);
  state.activeNodeId = target.nodeId;
  state.recentNodeId = target.nodeId;
  return true;
}

export function returnToFurthest(state: GameState): boolean {
  if (state.activeNodeId === state.furthestNodeId) return false;
  state.world = cloneSnapshot(state.furthestSnapshot);
  state.activeNodeId = state.furthestNodeId;
  state.recentNodeId = state.furthestNodeId;
  return true;
}

export function isRewound(state: GameState): boolean {
  return state.activeNodeId !== state.furthestNodeId;
}

/**
 * On-demand 3-tier contextual hints (never shown automatically).
 */
export interface HintResult {
  milestoneId: string;
  milestoneTitle: string;
  tier: 1 | 2 | 3;
  text: string;
}

export function getHintForState(
  state: GameState,
  tier: 1 | 2 | 3,
): HintResult {
  if (!state.world.forecourtGateOpen) {
    return {
      milestoneId: "p1",
      milestoneTitle: "晨光前庭・日晷轉盤",
      tier,
      text:
        tier === 1
          ? "留意前庭中央被斜陽照亮的日晷石座，以及一旁的石碑 I。"
          : tier === 2
            ? "石碑 I 與日晷刻盤上重複出現了相同的「右向日弧」記號。"
            : "走近中央日晷石座按 E，拖曳旋轉青銅指針至刻度 2（對準光紋），即可開啟鏡紋石門並喚醒銀光視界。",
    };
  }
  if (!state.world.lightBeamSolved) {
    return {
      milestoneId: "p2",
      milestoneTitle: "鏡影迴廊・三鏡折光陣",
      tier,
      text:
        tier === 1
          ? "東壁高窗處有一道緊閉的遮光銅閘，兩側則立著可轉動的青銅鏡柱。"
          : tier === 2
            ? "先讓陽光進入迴廊，再依序將光線由東側鏡柱 A 引導至西側鏡柱 B，最後指向北牆的銀光水晶。"
            : "打開東壁天窗銅閘（E），將鏡柱 A 轉至刻度 3（135° 向西折射），再將鏡柱 B 轉至刻度 5（225° 向北擊中水晶）。",
    };
  }
  if (!state.world.sanctumDoorOpen) {
    return {
      milestoneId: "p3",
      milestoneTitle: "星環書庫・鏡像石盤鎖",
      tier,
      text:
        tier === 1
          ? "觀察鏡影迴廊東北牆的石碑 II，以及星環書庫裡的三座圖示石板。"
          : tier === 2
            ? "門鎖上方刻著「鏡」的提示，下方三個字紋都是左右翻轉的倒映字；門框則要求轉回它們的「正像」對偶。"
            : "在三聯石輪（E）中，依序將左、中、右三輪轉為正像對偶：左＝光（sol）、中＝啟（open）、右＝源（origin）。",
    };
  }
  if (!state.knowledge.pastSealObserved) {
    return {
      milestoneId: "p4",
      milestoneTitle: "跨時間回溯・昔時銀紋",
      tier,
      text:
        tier === 1
          ? "仔細檢視銀樹聖壇裡的壁畫——它畫的並非此刻已開啟的門。"
          : tier === 2
            ? "按 T 開啟世界樹，回到「初入晨光前庭」節點時，石門會再次閉合，而你已獲得的銀光視界（F）會保留。"
            : "在世界樹點選「初入晨光前庭」並確認回溯，按 F 開啟銀光視界，走近閉合的鏡紋石門按 E 讀取三枚銀紋，再按 T「返回最遠進度」。",
    };
  }
  if (!state.world.astrolabeSolved) {
    return {
      milestoneId: "p5",
      milestoneTitle: "銀樹聖壇・星儀核心",
      tier,
      text:
        tier === 1
          ? "開啟探索筆記（J），回顧在閉合前庭石門上發現的三枚「昔時銀紋」。"
          : tier === 2
            ? "閉合石門顯影的「昔・影・封」是鏡像字紋；對星儀套用同樣的水平鏡像法則，轉為對應的正像。"
            : "在銀樹星儀（E）中，將外環轉至「今（now，索引 2）」、中環轉至「光（sol，索引 0）」、內環轉至「啟（open，索引 4）」，再啟動中央鎖栓。",
    };
  }
  if (!state.world.e0SideDoorOpen) {
    return {
      milestoneId: "obs-e0",
      milestoneTitle: "銀樹聖壇・西牆接縫",
      tier,
      text:
        tier === 1
          ? "銀樹已重明。留意聖壇西側石牆上那道細長而透光的接縫。"
          : tier === 2
            ? "以銀光視界（F）觀察聖壇西牆接縫，或走近確認接縫後的通道。"
            : "走向聖壇西側石牆接縫按 E 推開續篇側門，沿暗廊前往觀測庭。",
    };
  }
  // P0-05: Contextual 3-tier observation hints for v0.4.5-proto Observatory (NEVER v0.4.0 puzzles!)
  return getObservatoryHint(state, tier);
}

function getObservatoryHint(state: GameState, tier: 1 | 2 | 3): HintResult {
  const room = state.world.roomId;
  const obs = state.world.observatory;

  if (room === "sunken") {
    return {
      milestoneId: "obs-sunken",
      milestoneTitle: "西側沉沒水池",
      tier,
      text:
        tier === 1
          ? "此處為沉沒水池，可沿環形平台俯瞰水下的青銅水車與池底鏡陣。"
          : tier === 2
            ? "目前可觀察池底鏡陣是否有自東側地底傳來的光束反應。"
            : "若池底尚無金光，可返回東側光學實驗室，觀察東牆兩扇窗與地板觀測孔的光路關係。",
    };
  }
  if (room === "echo") {
    return {
      milestoneId: "obs-echo",
      milestoneTitle: "北側回音長廊",
      tier,
      text:
        tier === 1
          ? "沿北側長廊的石坡向上，可通往高架走廊與青銅共鳴管。"
          : tier === 2
            ? "高架走廊東端連通光學實驗室北側上層的維修門。"
            : "沿高架走廊走至北側門前按 E 撥開門閂，即可不經西側正門直接進入光學實驗室上層。",
    };
  }
  if (room === "optics") {
    if (!obs.doorSequenceTriggered) {
      return {
        milestoneId: "obs-optics-a",
        milestoneTitle: "光學實驗室・雙窗未封",
        tier,
        text:
          tier === 1
            ? "留意東牆兩扇窗透入的光線、北窗內的小型導光鏡，以及連著鐵鏈的西側正門。"
            : tier === 2
              ? "西側正門上方接有配重與石牆機關；推開正門之前，可先調整東側北窗內小鏡的朝向。"
              : "走近東側北窗內的小型導光鏡按 E 拖曳調整角度，完成後再前往西側正門推門觀察機關展開。",
      };
    }
    if (!isCompoundC01Formed(obs)) {
      return {
        milestoneId: "obs-optics-b",
        milestoneTitle: "光學實驗室・光影投影",
        tier,
        text:
          tier === 1
            ? "找一處能同時看清窗光、青銅大鏡、觀測椅與西牆石框的地方，並對照一旁壁畫下方的署名。"
            : tier === 2
              ? "拉動百葉窗調整光束對比，推拉軌道上的鏤空觀測椅，並在投影架放入從書桌拾取的刻片。"
              : "抓住大鏡拖曳讓光穿過觀測椅與投影架落在西牆石框內；可旋轉或翻轉刻片，使兩道投影字形對照壁畫署名。",
      };
    }
    if (obs.wallOutcome !== "tuned") {
      return {
        milestoneId: "obs-optics-c",
        milestoneTitle: "光學實驗室・封窗之後",
        tier,
        text:
          tier === 1
            ? "留意北側夾層露出的青銅接頭、地板上的兩處日曬痕跡，以及通往觀測孔的窄槽。"
            : tier === 2
              ? "東側北窗已被石牆封住；若想在封窗前觀察並調整窗內裝置，可思索如何回到推門之前。"
              : "按 T 開啟世界樹回到推門前的時刻，試著改從北側回音長廊的高架走廊進入實驗室上層。",
      };
    }
    return {
      milestoneId: "obs-optics-done",
      milestoneTitle: "光學實驗室・地下光路",
      tier,
      text:
        tier === 1
          ? "光束已沿地板窄槽引入地下光井，可留意地板中央的圓形觀測孔。"
          : tier === 2
            ? "掀開地板蓋板可俯看井下斜鏡，桌上拾取的手持鏡也能置於孔邊；亦可前往西側水池確認遠端反應。"
            : "靠近地板觀測孔按 E 拖曳掀開蓋板查看井下金光，並下樓前往西側水池環形平台俯瞰池底鏡陣。",
    };
  }
  void getChapter1Hint;
  return {
    milestoneId: "obs-courtyard",
    milestoneTitle: "中央觀測庭",
    tier,
    text:
      tier === 1
        ? "留意中庭中央的青銅天文儀，以及東、西、北三側通往不同高度的石梯與長廊。"
        : tier === 2
          ? "東側石梯通往高處的光學實驗室正門；北側長廊斜坡則通往實驗室上層。"
          : "走上東側石梯推開西側正門進入光學實驗室，或沿北側長廊斜坡前往高架走廊與門閂。",
  };
}
