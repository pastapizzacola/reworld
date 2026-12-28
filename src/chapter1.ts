// Chapter 1《第十三道影子》— Causal Gate Simulation, E0 Guard & P1–P7 Mechanics
// Strictly verified against d:\REWORLD\REWORLD-Silver\verify.py and 03_兩小時主線開發計畫.md.

import {
  addTimelineNode,
  cloneSnapshot,
  upsertEntry,
  type GameState,
  type TimelineNode,
} from "./state";

export type GateStation = "K" | "F";
export type GateSignal = "sun" | "shade" | "echo" | "water";
export type GateEdge = "rise" | "fall";

export const SIGNAL_LABELS: Record<GateSignal, string> = {
  sun: "光",
  shade: "影",
  echo: "回音",
  water: "水",
};

export const EDGE_LABELS: Record<GateEdge, string> = {
  rise: "始",
  fall: "止",
};

export const STATION_WAVES: Record<GateStation, Partial<Record<GateSignal, readonly [number, number, number, number]>>> = {
  K: {
    sun: [1, 1, 1, 0],
    shade: [0, 1, 0, 0],
    echo: [0, 0, 0, 1],
  },
  F: {
    shade: [0, 1, 0, 0],
    water: [0, 1, 1, 0],
  },
};

export interface BeatTrace {
  beat: 0 | 1 | 2 | 3;
  value: 0 | 1;
  prev: 0 | 1;
  edgeTriggered: boolean;
  gateOpen: boolean;
  eventLabel: string;
}

export interface GateSimulationResult {
  station: GateStation;
  signal: GateSignal;
  edge: GateEdge;
  ruleLabel: string; // e.g. "光始", "影止", "水止"
  firstOpenBeat: number | null; // 0..3 or null
  printKept: boolean;
  hookCaught: boolean;
  solved: boolean;
  outcomeCode: "ok" | "overexposed" | "missed-hook" | "no-trigger";
  outcomeSummary: string;
  beats: [BeatTrace, BeatTrace, BeatTrace, BeatTrace];
}

/**
 * Exact 4-beat discrete simulation matching REWORLD-Silver/verify.py:
 *   All prior state starts false (prev = 0, gateOpen = false).
 *   For beat t in 0..3:
 *     val = wave[t]
 *     edge == rise: val===1 && prev===0
 *     edge == fall: val===0 && prev===1
 *     If edge triggers: gateOpen latches true for this beat and all remaining beats.
 *     K: expose at t=1 (print kept iff !gateOpen); hook at t=2 (caught iff gateOpen).
 *     F: expose at t=2 (print kept iff !gateOpen); hook at t=3 (caught iff gateOpen).
 */
export function simulateGate(
  station: GateStation,
  signal: GateSignal,
  edge: GateEdge,
): GateSimulationResult {
  const wave = STATION_WAVES[station][signal];
  if (!wave) {
    throw new Error(`Invalid signal ${signal} for station ${station}`);
  }
  const exposeBeat = station === "K" ? 1 : 2;
  const hookBeat = station === "K" ? 2 : 3;

  let prev: 0 | 1 = 0;
  let gateOpen = false;
  let firstOpenBeat: number | null = null;
  let printKept = false;
  let hookCaught = false;
  const beats: BeatTrace[] = [];

  for (let t = 0; t < 4; t++) {
    const val = wave[t] as 0 | 1;
    const edgeTriggered =
      edge === "rise" ? val === 1 && prev === 0 : val === 0 && prev === 1;
    if (edgeTriggered && !gateOpen) {
      gateOpen = true;
      firstOpenBeat = t;
    }
    let eventLabel = "待機";
    if (t === 0) {
      eventLabel = gateOpen ? "開閘（過早）" : "歸零";
    } else if (t === exposeBeat) {
      printKept = !gateOpen;
      eventLabel = printKept ? "留印" : "過曝";
    } else if (t === hookBeat) {
      hookCaught = gateOpen;
      eventLabel = hookCaught ? "咬鉤" : "錯過";
    } else {
      eventLabel = gateOpen ? "維持開閘" : "閉合鎖存";
    }
    beats.push({
      beat: t as 0 | 1 | 2 | 3,
      value: val,
      prev,
      edgeTriggered,
      gateOpen,
      eventLabel,
    });
    prev = val;
  }

  const ruleLabel = `${SIGNAL_LABELS[signal]}${EDGE_LABELS[edge]}`;
  const solved = printKept && hookCaught;
  let outcomeCode: GateSimulationResult["outcomeCode"] = "ok";
  let outcomeSummary = "成功保留人影並咬住棘鉤，底片完整顯影。";

  if (!solved) {
    if (firstOpenBeat === null) {
      outcomeCode = "no-trigger";
      outcomeSummary = `本輪「${ruleLabel}」未觸發開閘：保留人影，但錯過第 ${hookBeat} 拍棘鉤。`;
    } else if (!printKept) {
      outcomeCode = "overexposed";
      outcomeSummary = `第 ${firstOpenBeat} 拍過早開閘：第 ${exposeBeat} 拍底片被強光洗白（過曝）。`;
    } else {
      outcomeCode = "missed-hook";
      outcomeSummary = `第 ${firstOpenBeat} 拍太晚開閘：保留了人影，但錯過第 ${hookBeat} 拍棘鉤。`;
    }
  }

  return {
    station,
    signal,
    edge,
    ruleLabel,
    firstOpenBeat,
    printKept,
    hookCaught,
    solved,
    outcomeCode,
    outcomeSummary,
    beats: beats as [BeatTrace, BeatTrace, BeatTrace, BeatTrace],
  };
}

/**
 * Checks whether activeNodeId is at or a descendant of ancestorNodeId
 * along the TimelineNode parentId chain (NEVER uses global ended flag).
 */
export function isAtOrAfterNode(state: GameState, ancestorNodeId: string): boolean {
  const byId = new Map<string, TimelineNode>();
  for (const n of state.nodes) byId.set(n.nodeId, n);
  let cur = byId.get(state.activeNodeId);
  const seen = new Set<string>();
  while (cur && !seen.has(cur.nodeId)) {
    seen.add(cur.nodeId);
    if (cur.nodeId === ancestorNodeId) return true;
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return false;
}

/**
 * Strict E0 side-door rule:
 * Only enterable when current world snapshot has astrolabeSolved === true
 * AND current history is at or after n5-awakened.
 * Rewinding to n0..n4 must NEVER allow opening E0 via global ended flag.
 */
export function canOpenE0SideDoor(state: GameState): boolean {
  return (
    state.world.astrolabeSolved === true &&
    isAtOrAfterNode(state, "n5-awakened")
  );
}

/** Adds a branching timeline node under an explicit parentId (deduped by nodeId). */
export function addBranchNode(
  state: GameState,
  spec: {
    nodeId: string;
    parentId: string;
    title: string;
    summary: string;
    roomId: TimelineNode["roomId"];
    relPos: { x: number; y: number };
    thumbnail?: string;
    updateFurthest?: boolean;
  },
  now = Date.now(),
): { node: TimelineNode; created: boolean } {
  const existing = state.nodes.find((n) => n.nodeId === spec.nodeId);
  if (existing) {
    if (spec.thumbnail && !existing.thumbnail) {
      existing.thumbnail = spec.thumbnail;
    }
    state.activeNodeId = existing.nodeId;
    state.recentNodeId = existing.nodeId;
    return { node: existing, created: false };
  }
  const node: TimelineNode = {
    nodeId: spec.nodeId,
    parentId: spec.parentId,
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
  return { node, created: true };
}

function discoverBranchGlyph(state: GameState, id: string): void {
  if (!state.knowledge.discoveredBranchGlyphs.includes(id)) {
    state.knowledge.discoveredBranchGlyphs.push(id);
  }
}

function discoverCompound(state: GameState, id: string): void {
  if (!state.knowledge.discoveredCompounds.includes(id)) {
    state.knowledge.discoveredCompounds.push(id);
  }
}

export interface Chapter1Outcome {
  changed: boolean;
  solvedNow: boolean;
  nodeCreated: TimelineNode | null;
  toast: string;
  sim?: GateSimulationResult;
}

export function openE0SideDoor(
  state: GameState,
  silverSightActive: boolean,
  now = Date.now(),
): Chapter1Outcome {
  if (state.world.e0SideDoorOpen) {
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: "續篇側門已敞開，可穿過西側廊道前往無聲觀測庭。",
    };
  }
  if (!canOpenE0SideDoor(state)) {
    if (state.ended) {
      return {
        changed: false,
        solvedNow: false,
        nodeCreated: null,
        toast: "銀樹曾經開花，但此刻的歷史尚未抵達重明之刻。",
      };
    }
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: "聖壇西牆完好如初，尚無任何接縫。",
    };
  }
  state.world.e0SideDoorOpen = true;
  upsertEntry(
    state,
    {
      id: "c1-e0-door",
      category: "place",
      title: "無聲觀測庭（側門開啟）",
      fact: silverSightActive
        ? "在銀光視界下，銀枝根影穿過西牆顯露接縫，推開後通往陽光灑落的觀測小庭。"
        : "沿銀樹根影推開西側石牆，後方通往陽光灑落的無聲觀測庭。",
      source: "銀樹聖壇・西側牆縫",
      status: "verified",
      relatedIds: ["obs-sanctum-awakened"],
    },
    now,
  );
  return {
    changed: true,
    solvedNow: true,
    nodeCreated: null,
    toast: "銀枝根影接縫開啟 · 可步入西側「無聲觀測庭」",
  };
}

/** P1: Rotate reflection plaque frame until single rivet is left and top notch faces up. */
export function setP1MirrorState(
  state: GameState,
  rivetLeft: boolean,
  notchUp: boolean,
  now = Date.now(),
): Chapter1Outcome {
  const nextDone = rivetLeft && notchUp;
  const changed =
    state.world.p1RivetLeft !== rivetLeft ||
    state.world.p1NotchUp !== notchUp ||
    (nextDone && !state.world.p1Solved);
  state.world.p1RivetLeft = rivetLeft;
  state.world.p1NotchUp = notchUp;

  if (!nextDone) {
    return {
      changed,
      solvedNow: false,
      nodeCreated: null,
      toast: "外框尚未校正：留意鏡中「單鉚釘」與「朝天缺口」的位置。",
    };
  }
  const newly = !state.world.p1Solved;
  state.world.p1Solved = true;
  discoverBranchGlyph(state, "G06"); // 印
  discoverCompound(state, "C01"); // 留影
  discoverCompound(state, "C02"); // 光痕
  upsertEntry(
    state,
    {
      id: "c1-p1-mirror",
      category: "observation",
      title: "先校正整面倒影",
      fact: "將外框轉至「單鉚釘在左、缺口朝天」後，框內顯露「留影（影＋印）」與「光痕（光＋印）」兩組拓印。整面反射會翻轉左右，須先校正外框再判讀單字。",
      source: "無聲觀測庭・鏡框印版",
      status: "verified",
      relatedIds: ["c1-e0-door"],
    },
    now,
  );
  return {
    changed,
    solvedNow: newly,
    nodeCreated: null,
    toast: newly
      ? "印版校正完成 · 顯影「留影」與「光痕」拓印"
      : "鏡框已對準（單鉚釘在左・缺口朝天）。",
  };
}

/**
 * P2: Drag toy float across waterline.
 * Crossing upward (above -> below? Wait: water line crossing):
 *   above->below marks "fall" (止) tooth; below->above marks "rise" (始) tooth.
 * Completing both unlocks common origin node K (`c1-k-origin`).
 */
export function dragP2Float(
  state: GameState,
  targetAbove: boolean,
  thumbnail?: string,
  now = Date.now(),
): Chapter1Outcome {
  const prevAbove = state.world.p2FloatAbove;
  if (prevAbove === targetAbove) {
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: targetAbove
        ? "浮子持續浮於基準線上方，起始齒不會重複作動。"
        : "浮子持續停於基準線下方，落止齒不會重複作動。",
    };
  }
  state.world.p2FloatAbove = targetAbove;
  let edgeMsg = "";
  if (targetAbove) {
    state.world.p2RiseMarked = true;
    discoverBranchGlyph(state, "G09"); // 始
    edgeMsg = "越過白線（由無到有）→ 凸齒留下「始」痕。";
  } else {
    state.world.p2FallMarked = true;
    discoverBranchGlyph(state, "G10"); // 止
    edgeMsg = "跌過白線（由有到無）→ 末齒留下「止」痕。";
  }

  if (state.world.p2RiseMarked && state.world.p2FallMarked && !state.world.p2Solved) {
    state.world.p2Solved = true;
    discoverBranchGlyph(state, "G03"); // 回音
    discoverBranchGlyph(state, "G05"); // 門
    discoverBranchGlyph(state, "G11"); // 則
    discoverCompound(state, "C07"); // 光閘
    upsertEntry(
      state,
      {
        id: "c1-p2-float",
        category: "observation",
        title: "始與止：狀態變化的一刻",
        fact: "停在水面下不會讓落止齒再動；只有「越過基準線的瞬間」才會觸發「始」或「止」。將「始」拓片水平翻轉，恰好貼合「止」。",
        source: "無聲觀測庭・白陶浮尺",
        status: "verified",
        relatedIds: ["c1-p1-mirror"],
      },
      now,
    );
    const parentId = state.nodes.some((n) => n.nodeId === "n5-awakened")
      ? "n5-awakened"
      : state.activeNodeId;
    const { node, created } = addBranchNode(
      state,
      {
        nodeId: "c1-k-origin",
        parentId,
        title: "校正共同起點 K",
        summary: "浮尺已標出「始」與「止」兩枚邊緣齒痕，曝光室銅盤準備就緒。",
        roomId: "court",
        relPos: { x: 0.99, y: 0.48 },
        thumbnail,
      },
      now,
    );
    return {
      changed: true,
      solvedNow: true,
      nodeCreated: created ? node : null,
      toast: `${edgeMsg} 共同起點 K 已建立。`,
    };
  }

  return {
    changed: true,
    solvedNow: false,
    nodeCreated: null,
    toast: edgeMsg,
  };
}

/**
 * Ensures `c1-k-origin` exists if player goes directly to Station K.
 */
function ensureKOrigin(state: GameState, now = Date.now()): string {
  const existing = state.nodes.find((n) => n.nodeId === "c1-k-origin");
  if (existing) return existing.nodeId;
  const parentId = state.nodes.some((n) => n.nodeId === "n5-awakened")
    ? "n5-awakened"
    : state.activeNodeId;
  addBranchNode(
    state,
    {
      nodeId: "c1-k-origin",
      parentId,
      title: "校正共同起點 K",
      summary: "曝光室銅盤基準點，所有分支皆自此出發。",
      roomId: "exposure",
      relPos: { x: 0.99, y: 0.48 },
      updateFurthest: false,
    },
    now,
  );
  return "c1-k-origin";
}

/**
 * P3 / P4 / P6: Run Station K with chosen (signal, edge).
 * Dedupes branches by ruleId (`c1-k-sun-rise`, `c1-k-echo-rise`, `c1-k-shade-fall`, ...).
 * Re-running the same plaque replays without creating duplicate branches.
 */
export function runStationK(
  state: GameState,
  signal: GateSignal,
  edge: GateEdge,
  thumbnail?: string,
  now = Date.now(),
): Chapter1Outcome {
  if (edge === "fall" && !state.knowledge.innerRingUnlocked) {
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: "內圈雙孔尚未解鎖，目前僅能以「始」測試「光」與「回音」兩塊現成銘牌。",
    };
  }
  const sim = simulateGate("K", signal, edge);
  const originId = ensureKOrigin(state, now);

  state.world.kSignal = signal;
  state.world.kEdge = edge;
  state.world.kHasRun = true;
  state.world.kPrintKept = sim.printKept;
  state.world.kHookCaught = sim.hookCaught;

  // Record experiment trace into persistent knowledge ledger
  const expId = `K:${signal}:${edge}`;
  const existingExp = state.knowledge.experiments[expId];
  state.knowledge.experiments[expId] = {
    id: expId,
    station: "K",
    signal,
    edge,
    ruleLabel: sim.ruleLabel,
    firstOpenBeat: sim.firstOpenBeat,
    printKept: sim.printKept,
    hookCaught: sim.hookCaught,
    beats: sim.beats.map((b) => b.value),
    gateBeats: sim.beats.map((b) => (b.gateOpen ? 1 : 0)),
    originNodeId: originId,
    recordedAt: existingExp?.recordedAt ?? now,
  };

  if (signal === "sun" && edge === "rise") {
    discoverCompound(state, "C02"); // 光痕
    discoverCompound(state, "C03"); // 齒痕
    discoverBranchGlyph(state, "G07"); // 鉤
    upsertEntry(
      state,
      {
        id: "c1-exp-k-sun-rise",
        category: "observation",
        title: "銅盤實驗：光始",
        fact: "「光始」在第 0 拍即開啟光閘。第 1 拍感光板過曝一片白，但第 2 拍棘鉤成功咬合，升降梯得以運作。",
        source: "曝光室・銅盤 K",
        status: "verified",
        relatedIds: ["c1-p2-float"],
      },
      now,
    );
  } else if (signal === "echo" && edge === "rise") {
    discoverCompound(state, "C01"); // 留影
    discoverBranchGlyph(state, "G03"); // 回音
    upsertEntry(
      state,
      {
        id: "c1-exp-k-echo-rise",
        category: "observation",
        title: "銅盤實驗：回音始",
        fact: "「回音始」直到第 3 拍才開閘。第 1 拍底片保住了第十三道人影，卻錯過第 2 拍的棘鉤。",
        source: "曝光室・銅盤 K",
        status: "verified",
        relatedIds: ["c1-p2-float"],
      },
      now,
    );
  } else if (sim.solved) {
    state.world.kSolved = true;
    state.world.liftUnlocked = true;
    state.world.hasExposedPlate = true;
    upsertEntry(
      state,
      {
        id: "c1-exp-k-shade-fall",
        category: "observation",
        title: "改寫閘律：影止",
        fact: "「影止」在第 2 拍遮片剛離開時開閘：第 1 拍先留住人影，第 2 拍同拍咬住棘鉤，同時保住底片與升降梯。",
        source: "曝光室・銅盤 K（內圈改寫）",
        status: "verified",
        relatedIds: ["c1-p5-calibration"],
      },
      now,
    );
  }

  // Create deduped branch node for key outcomes under K origin
  let nodeCreated: TimelineNode | null = null;
  let toast = `銅盤執行「${sim.ruleLabel}」：${sim.outcomeSummary}`;

  if (signal === "sun" && edge === "rise") {
    const res = addBranchNode(
      state,
      {
        nodeId: "c1-k-sun-rise",
        parentId: originId,
        title: "銅盤：光始（過曝・咬鉤）",
        summary: "第 0 拍開閘。底片過曝成白，但第 2 拍棘鉤成功咬合。",
        roomId: "exposure",
        relPos: { x: 1.0, y: 0.28 },
        thumbnail,
        updateFurthest: !state.world.kSolved,
      },
      now,
    );
    nodeCreated = res.created ? res.node : null;
  } else if (signal === "echo" && edge === "rise") {
    const res = addBranchNode(
      state,
      {
        nodeId: "c1-k-echo-rise",
        parentId: originId,
        title: "銅盤：回音始（留影・錯過）",
        summary: "第 3 拍開閘。保住第 1 拍第十三道人影，卻錯過第 2 拍棘鉤。",
        roomId: "exposure",
        relPos: { x: 1.0, y: 0.68 },
        thumbnail,
        updateFurthest: !state.world.kSolved,
      },
      now,
    );
    nodeCreated = res.created ? res.node : null;
  } else if (sim.solved) {
    const res = addBranchNode(
      state,
      {
        nodeId: "c1-k-shade-fall",
        parentId: originId,
        title: "銅盤：影止（留影・咬鉤）",
        summary: "影子離開的第 2 拍開閘，同時保住第十三道人影與升降梯棘鉤。",
        roomId: "exposure",
        relPos: { x: 1.08, y: 0.48 },
        thumbnail,
        updateFurthest: true,
      },
      now,
    );
    nodeCreated = res.created ? res.node : null;
    toast = "閘律「影止」生效 · 留影與棘鉤同時達成，可下往浮井";
  }

  return {
    changed: true,
    solvedNow: sim.solved,
    nodeCreated,
    toast,
    sim,
  };
}

/**
 * P5: Developing Rack calibration — combine both experimental observations
 * (echo-rise beat 1 print C01 + sun-rise beat 2 hook C03) without overlapping on the same beat.
 */
export function verifyP5Calibration(
  state: GameState,
  slotPrintCompound: string,
  slotPrintBeat: number,
  slotHookCompound: string,
  slotHookBeat: number,
  now = Date.now(),
): Chapter1Outcome {
  const hasSunRise = Boolean(state.knowledge.experiments["K:sun:rise"]);
  const hasEchoRise = Boolean(state.knowledge.experiments["K:echo:rise"]);
  if (!hasSunRise || !hasEchoRise) {
    const missing = !hasSunRise && !hasEchoRise
      ? "「光始」與「回音始」"
      : !hasSunRise
        ? "「光始」"
        : "「回音始」";
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: `顯影架雙孔尚缺實測樣本：請先在銅盤 K 完成${missing}實驗。`,
    };
  }
  if (slotPrintCompound !== "C01" || slotHookCompound !== "C03") {
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: "玻璃槽標示不符：人形底片需對「留影（影＋印）」，鉤下銅片需對「齒痕（鉤＋印）」。",
    };
  }
  if (slotPrintBeat === slotHookBeat) {
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: "定位銷頂住：留印與咬鉤不可重疊在同一拍。",
    };
  }
  if (slotPrintBeat !== 1 || slotHookBeat !== 2) {
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: "齒距未對準雙孔：請回顧同源比較中「留影」與「咬鉤」各自發生的拍點。",
    };
  }
  const newly = !state.knowledge.innerRingUnlocked;
  state.knowledge.innerRingUnlocked = true;
  state.world.p5Solved = true;
  discoverBranchGlyph(state, "G04"); // 水
  discoverCompound(state, "C04"); // 水痕
  upsertEntry(
    state,
    {
      id: "c1-p5-calibration",
      category: "observation",
      title: "雙孔刻度校正完成",
      fact: "合成「回音始第 1 拍留影」與「光始第 2 拍咬鉤」兩枚半月刻槽後，銅盤 K 的內圈雙孔解鎖，現可自由組合感應訊號與「始／止」邊緣。",
      source: "曝光室・顯影架",
      status: "verified",
      relatedIds: ["c1-exp-k-sun-rise", "c1-exp-k-echo-rise"],
    },
    now,
  );
  return {
    changed: true,
    solvedNow: newly,
    nodeCreated: null,
    toast: newly
      ? "雙孔校準完成 · 銅盤 K 內圈已解鎖（可切換「始／止」與「影」）"
      : "雙孔刻度已對準（第 1 拍留影・第 2 拍咬鉤）。",
  };
}

/** P7: Lower Float Well gate (expose=2, hook=3). Unique solution: 水止. */
export function runStationF(
  state: GameState,
  signal: "shade" | "water",
  edge: GateEdge,
  thumbnail?: string,
  now = Date.now(),
): Chapter1Outcome {
  if (!state.world.liftUnlocked && !state.knowledge.innerRingUnlocked) {
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: "請先在上層銅盤 K 改寫閘律以開啟通往浮井的升降梯。",
    };
  }
  const sim = simulateGate("F", signal, edge);
  state.world.fSignal = signal;
  state.world.fEdge = edge;
  state.world.fHasRun = true;
  state.world.fPrintKept = sim.printKept;
  state.world.fHookCaught = sim.hookCaught;

  const expId = `F:${signal}:${edge}`;
  const existingExp = state.knowledge.experiments[expId];
  state.knowledge.experiments[expId] = {
    id: expId,
    station: "F",
    signal,
    edge,
    ruleLabel: sim.ruleLabel,
    firstOpenBeat: sim.firstOpenBeat,
    printKept: sim.printKept,
    hookCaught: sim.hookCaught,
    beats: sim.beats.map((b) => b.value),
    gateBeats: sim.beats.map((b) => (b.gateOpen ? 1 : 0)),
    originNodeId: "c1-k-shade-fall",
    recordedAt: existingExp?.recordedAt ?? now,
  };

  let nodeCreated: TimelineNode | null = null;
  let toast = `浮井執行「${sim.ruleLabel}」：${sim.outcomeSummary}`;

  if (sim.solved) {
    state.world.fSolved = true;
    discoverCompound(state, "C04");
    upsertEntry(
      state,
      {
        id: "c1-exp-f-water-fall",
        category: "observation",
        title: "浮井閘律：水止",
        fact: "浮子訊號持續至第 2 拍才落下；改用「水止」在第 3 拍開閘，成功保住第 2 拍人影並咬住第 3 拍棘鉤。",
        source: "下層浮井・閘門 F",
        status: "verified",
        relatedIds: ["c1-exp-k-shade-fall"],
      },
      now,
    );
    const parentId = state.nodes.some((n) => n.nodeId === "c1-k-shade-fall")
      ? "c1-k-shade-fall"
      : ensureKOrigin(state, now);
    const res = addBranchNode(
      state,
      {
        nodeId: "c1-f-water-fall",
        parentId,
        title: "浮井：水止（放大底片）",
        summary: "水位剛降過基準線時開閘，閘後照亮第十三道人影的放大底片。",
        roomId: "well",
        relPos: { x: 1.15, y: 0.48 },
        thumbnail,
        updateFurthest: true,
      },
      now,
    );
    nodeCreated = res.created ? res.node : null;
    toast = "浮井「水止」生效 · 放大底片顯露第十三格藏書口";
  }

  return {
    changed: true,
    solvedNow: sim.solved,
    nodeCreated,
    toast,
    sim,
  };
}

export function resetStationF(state: GameState): void {
  state.world.fHasRun = false;
  state.world.fPrintKept = false;
  state.world.fHookCaught = false;
}

/** Ending of Chapter 1: Interact with the 13th slot revealed behind the well gate. */
export function openThirteenthSlot(
  state: GameState,
  thumbnail?: string,
  now = Date.now(),
): Chapter1Outcome {
  if (!state.world.fSolved) {
    return {
      changed: false,
      solvedNow: false,
      nodeCreated: null,
      toast: "暗槽仍被銅閘鎖住，需先完成浮井閘律驗證。",
    };
  }
  const newly = !state.world.thirteenthOpened;
  state.world.thirteenthOpened = true;
  state.chapter1Ended = true;
  upsertEntry(
    state,
    {
      id: "c1-thirteenth-slot",
      category: "observation",
      title: "第十三格（空名牌）",
      fact: "暗槽共有十三格。第十二格以前的銅版皆有署名，唯有最後一格的名牌是從內側被取走的。",
      source: "下層浮井・第十三格暗槽",
      status: "verified",
      relatedIds: ["c1-exp-f-water-fall"],
    },
    now,
  );
  const parentId = state.nodes.some((n) => n.nodeId === "c1-f-water-fall")
    ? "c1-f-water-fall"
    : state.activeNodeId;
  const { node, created } = addBranchNode(
    state,
    {
      nodeId: "c1-thirteenth",
      parentId,
      title: "第十三道影子",
      summary: "藏書口內有十三格，最後一格從內側取走了名牌。",
      roomId: "well",
      relPos: { x: 1.22, y: 0.48 },
      thumbnail,
      updateFurthest: true,
    },
    now,
  );
  return {
    changed: true,
    solvedNow: newly,
    nodeCreated: created ? node : null,
    toast: "第十三格滑開：名牌從內側被取走了。",
  };
}

export interface DiffRow {
  beat: 0 | 1 | 2 | 3;
  aSignalVal: number;
  bSignalVal: number;
  aGate: boolean;
  bGate: boolean;
  aEvent: string;
  bEvent: string;
  differs: boolean;
}

export interface SiblingDiff {
  labelA: string;
  labelB: string;
  earliestDiffBeat: number | null;
  changedField: string;
  rows: DiffRow[];
}

/** Compares two sibling Station K branch nodes side by side across Beats 0–3. */
export function compareSiblingNodes(
  state: GameState,
  nodeIdA: string,
  nodeIdB: string,
): SiblingDiff | null {
  const nA = state.nodes.find((n) => n.nodeId === nodeIdA);
  const nB = state.nodes.find((n) => n.nodeId === nodeIdB);
  if (!nA || !nB) return null;
  const simA = simulateGate("K", nA.worldSnapshot.kSignal, nA.worldSnapshot.kEdge);
  const simB = simulateGate("K", nB.worldSnapshot.kSignal, nB.worldSnapshot.kEdge);

  let earliestDiffBeat: number | null = null;
  const rows: DiffRow[] = [];
  for (let i = 0; i < 4; i++) {
    const ba = simA.beats[i];
    const bb = simB.beats[i];
    const differs =
      ba.value !== bb.value ||
      ba.gateOpen !== bb.gateOpen ||
      ba.eventLabel !== bb.eventLabel;
    if (differs && earliestDiffBeat === null) {
      earliestDiffBeat = i;
    }
    rows.push({
      beat: i as 0 | 1 | 2 | 3,
      aSignalVal: ba.value,
      bSignalVal: bb.value,
      aGate: ba.gateOpen,
      bGate: bb.gateOpen,
      aEvent: ba.eventLabel,
      bEvent: bb.eventLabel,
      differs,
    });
  }

  const changedParts: string[] = [];
  if (simA.signal !== simB.signal) changedParts.push(`訊號：${SIGNAL_LABELS[simA.signal]} ↔ ${SIGNAL_LABELS[simB.signal]}`);
  if (simA.edge !== simB.edge) changedParts.push(`邊緣：${EDGE_LABELS[simA.edge]} ↔ ${EDGE_LABELS[simB.edge]}`);

  return {
    labelA: simA.ruleLabel,
    labelB: simB.ruleLabel,
    earliestDiffBeat,
    changedField: changedParts.join(" · ") || "同條件重播",
    rows,
  };
}

/** Chapter 1 progressive 3-tier hints (never shown automatically). */
export function getChapter1Hint(
  state: GameState,
  tier: 1 | 2 | 3,
): { milestoneId: string; milestoneTitle: string; tier: 1 | 2 | 3; text: string } | null {
  if (!state.world.astrolabeSolved) return null;

  if (!state.world.e0SideDoorOpen) {
    return {
      milestoneId: "c1-e0",
      milestoneTitle: "銀樹聖壇・續篇側門",
      tier,
      text:
        tier === 1
          ? "星儀喚醒後，留意銀樹根影投向哪一面聖壇石牆。"
          : tier === 2
            ? "確認自己目前位在「銀枝重明（n5）」歷史節點，按 F 檢視西牆接縫。"
            : "站在銀樹聖壇西側牆縫前（確保未回溯至 n0），按 F 顯影接縫後按 E 推開通往無聲觀測庭的側門。",
    };
  }
  if (!state.world.p1Solved) {
    return {
      milestoneId: "c1-p1",
      milestoneTitle: "無聲觀測庭・鏡框印版",
      tier,
      text:
        tier === 1
          ? "看字外面的方框，而非只看裡面的筆畫。"
          : tier === 2
            ? "鏡像倒影裡有幾個鉚釘？缺口應該朝哪個方向？"
            : "走近觀測庭鏡框印版（E），將「單鉚釘」轉至左側、「缺口」轉至朝上，即可顯影「留影」與「光痕」。",
    };
  }
  if (!state.world.p2Solved) {
    return {
      milestoneId: "c1-p2",
      milestoneTitle: "無聲觀測庭・白陶浮尺",
      tier,
      text:
        tier === 1
          ? "注意浮子越過水線的哪一瞬間發出聲音。"
          : tier === 2
            ? "停在水下不會觸發第二次，必須分別「由下往上」與「由上往下」越過白線。"
            : "互動白陶浮尺（E），讓浮子先後越過基準線（向上留「始」、向下留「止」），即可建立共同起點 K。",
    };
  }
  const hasSun = Boolean(state.knowledge.experiments["K:sun:rise"]);
  const hasEcho = Boolean(state.knowledge.experiments["K:echo:rise"]);
  if (!hasSun || !hasEcho) {
    return {
      milestoneId: "c1-p34",
      milestoneTitle: "曝光室・銅盤兩次實驗",
      tier,
      text:
        tier === 1
          ? "銅盤旁放著兩塊現成銘牌：「光始」與「回音始」。"
          : tier === 2
            ? "兩塊牌必須從同一個起點 K 出發，試完一塊後在 T 回到起點 K 再試另一塊。"
            : `在銅盤 K（E）先後執行${!hasSun ? "「光始」" : ""}${!hasSun && !hasEcho ? "與" : ""}${!hasEcho ? "「回音始」" : ""}，完成後即可在 T 開啟同源比較。`,
    };
  }
  if (!state.knowledge.innerRingUnlocked) {
    return {
      milestoneId: "c1-p5",
      milestoneTitle: "曝光室・顯影架雙孔校準",
      tier,
      text:
        tier === 1
          ? "回顧兩次銅盤實驗：哪一側需要暗（留影），哪一側需要開（咬鉤）？"
          : tier === 2
            ? "「留影」與「齒痕」不可重疊在同一拍；往回看鉤子經過的那一拍。"
            : "在顯影架（E）設定：留影槽＝C01 留影、第 1 拍；齒痕槽＝C03 齒痕、第 2 拍，即可解鎖銅盤內圈。",
    };
  }
  if (!state.world.kSolved) {
    return {
      milestoneId: "c1-p6",
      milestoneTitle: "曝光室・改寫閘律",
      tier,
      text:
        tier === 1
          ? "開閘必須晚於第 1 拍的留印，且不能晚於第 2 拍的咬鉤。"
          : tier === 2
            ? "找在第 2 拍「剛消失」的那個訊號。"
            : "回到銅盤 K（E），將感應輪轉為「影」、事件輪轉為「止」並執行「影止」。",
    };
  }
  if (!state.world.fSolved) {
    return {
      milestoneId: "c1-p7",
      milestoneTitle: "下層浮井・第三拍",
      tier,
      text:
        tier === 1
          ? "這個井的浮子比樓上的影子慢了一拍。"
          : tier === 2
            ? "「影」與「水」消失的先後不同；顯影板到第 2 拍仍需遮光。"
            : "在浮井閘門 F（E），選擇「水」＋「止」並執行，讓水位在第 3 拍剛降過線時開閘。",
    };
  }
  if (!state.world.thirteenthOpened) {
    return {
      milestoneId: "c1-p8",
      milestoneTitle: "下層浮井・第十三格",
      tier,
      text:
        tier === 1
          ? "放大底片後方的石牆出現了一道暗槽。"
          : tier === 2
            ? "走近浮井南側新滑開的藏書口。"
            : "點擊「第十三格暗槽（E）」即可完成第一章《第十三道影子》。",
    };
  }
  return {
    milestoneId: "c1-done",
    milestoneTitle: "第十三道影子・第一章完成",
    tier,
    text: "第一章《第十三道影子》已完成。你可以在世界樹（T）回顧所有分支與同源比較，或在筆記本（J）整理線索。",
  };
}

// Re-export helper so callers can check addTimelineNode cleanly
export { addTimelineNode };
