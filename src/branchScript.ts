// Branch Script (枝刻文) — 35 roots / 24 ordered compounds
// Chapter 1《第十三道影子》uses legacy 8 glyphs + 8 new glyphs (G03..G07, G09..G11).
// Legacy 8 glyphs delegate directly to src/glyphs.ts to preserve original drawings and indices.

import { drawGlyphCanvas, renderGlyphSVG, type GlyphId } from "./glyphs";

export interface BranchGlyphDef {
  id: string; // "G01".."G35"
  num: number; // 1..35
  key: string;
  name: string;
  meaning: string;
  clue: string;
  trap: string;
  path: string; // SVG path in 0..40 viewBox (fallback / new glyphs)
  legacyId?: GlyphId;
  legacyIndex?: number;
  pair?: string; // Mirror / dual partner ID ("G01".."G35")
}

export interface CompoundDef {
  id: string; // "C01".."C24"
  left: number; // 1..35 qualifier (source / usage)
  right: number; // 1..35 head (object category)
  name: string;
  meaning: string;
  clue: string;
  chapter: number;
}

/** Chapter 1 active newly introduced glyphs (on top of the 8 legacy glyphs). */
export const CHAPTER1_NEW_GLYPH_IDS = [
  "G03", // 回音
  "G04", // 水
  "G05", // 門
  "G06", // 印
  "G07", // 鉤
  "G09", // 始
  "G10", // 止
  "G11", // 則
] as const;

export const BRANCH_GLYPHS: readonly BranchGlyphDef[] = [
  { id: "G01", num: 1, key: "sun", name: "光", meaning: "照到感光片", clue: "窗櫺第一束日光", trap: "亮起不等於持續供能", path: "M11 5V35 M11 10Q34 20 11 30 M23 8L29 3 M23 32L29 37 M29 20H36", legacyId: "sol", legacyIndex: 0, pair: "G02" },
  { id: "G02", num: 2, key: "shade", name: "影", meaning: "遮片投下的暗帶", clue: "遮片壓過白陶尺", trap: "有影未必有真人", path: "M29 5V35 M29 10Q6 20 29 30 M17 8L11 3 M17 32L11 37 M11 20H4", legacyId: "umb", legacyIndex: 1, pair: "G01" },
  { id: "G03", num: 3, key: "echo", name: "回音", meaning: "撞針之後的回傳波", clue: "管口第二圈波紋", trap: "別把原聲當成回音", path: "M7 13L15 20 7 27 M14 9L25 20 14 31 M20 5L35 20 20 35" },
  { id: "G04", num: 4, key: "water", name: "水", meaning: "浮子越過基準線", clue: "水面碰銅釘", trap: "看浮子而非水色", path: "M5 15L12 10 20 15 28 10 35 15 M5 24L12 19 20 24 28 19 35 24 M20 24V34" },
  { id: "G05", num: 5, key: "gate", name: "門", meaning: "控制漏光的閘片", clue: "雙扇之間有窄縫", trap: "與人走的出口分開", path: "M7 34V7H33V34 M14 34V15H26V34" },
  { id: "G06", num: 6, key: "print", name: "印", meaning: "感光板已留下痕跡", clue: "板邊的壓印框", trap: "與遮片的影不同", path: "M9 5H31V28H9Z M15 12H25V21H15Z M5 35H35" },
  { id: "G07", num: 7, key: "catch", name: "鉤", meaning: "升降梯棘鉤已咬住", clue: "短齒與鏈節相扣", trap: "聲響只能輔助", path: "M12 6H28 M20 6V29L14 35 6 27V21 M27 14H34V22" },
  { id: "G08", num: 8, key: "mirror", name: "鏡", meaning: "倒映或鏡面", clue: "書庫倒像與鏡框", trap: "鏡面反字先校正", path: "M33 5V35 M33 20L19 6 5 20 19 34Z M19 16V24", legacyId: "mirror", legacyIndex: 7, pair: "G32" },
  { id: "G09", num: 9, key: "rise", name: "始", meaning: "訊號由無到有的一刻", clue: "第一枚凸齒", trap: "不代表持續為真", path: "M6 30H16V10H34 M7 18L16 10 25 18", pair: "G10" },
  { id: "G10", num: 10, key: "fall", name: "止", meaning: "訊號由有到無的一刻", clue: "末齒落下", trap: "不等於沒有訊號", path: "M34 30H24V10H6 M33 18L24 10 15 18", pair: "G09" },
  { id: "G11", num: 11, key: "then", name: "則", meaning: "左項事件觸發右項", clue: "從感應槽通向鉸鏈", trap: "不保證右項反推左項", path: "M5 20H34L23 9 M34 20L23 31 M10 10V30" },
  { id: "G12", num: 12, key: "open", name: "啟", meaning: "解鎖並維持至本輪結束", clue: "鎖舌縮回", trap: "左右鏡刻才是關閉", path: "M7 6V34 M7 20H24 M17 13L24 20 17 27 M32 6L26 11 M32 34L26 29", legacyId: "open", legacyIndex: 4, pair: "G35" },
  { id: "G13", num: 13, key: "wind", name: "風", meaning: "風壓達標", clue: "孔洞邊的草束", trap: "風向由箭口標", path: "M5 11H28L33 6 M5 20H34L28 26 M5 29H20L25 34" },
  { id: "G14", num: 14, key: "weight", name: "重", meaning: "壓板受載", clue: "石秤底座", trap: "不是物體數量", path: "M14 15V10L20 5 26 10V15 M11 15H29L35 33H5Z" },
  { id: "G15", num: 15, key: "sound", name: "聲", meaning: "原始敲擊", clue: "單層響片", trap: "與回音相隔一拍以上", path: "M7 16H13L23 6V34L13 24H7Z M29 14L35 20 29 26" },
  { id: "G16", num: 16, key: "heat", name: "熱", meaning: "金屬受熱超過刻線", clue: "銅葉翹起", trap: "餘熱有延遲", path: "M9 26L16 19 10 12 M19 26L26 19 18 6 M29 26L35 19 29 12 M6 33H34" },
  { id: "G17", num: 17, key: "bridge", name: "橋", meaning: "可接合的通路", clue: "橋端榫頭", trap: "通路有方向", path: "M5 12H35 M8 12V32 M32 12V32 M8 28L20 18 32 28" },
  { id: "G18", num: 18, key: "tower", name: "塔", meaning: "訊號中繼器", clue: "白塔腰環", trap: "不專指中央塔", path: "M11 34L20 5 29 34Z M5 17H35 M8 24H32" },
  { id: "G19", num: 19, key: "box", name: "匣", meaning: "儲存一份證詞的載體", clue: "裝匣前後對照", trap: "空匣也有此名", path: "M6 13L20 6 34 13V29L20 35 6 29Z M6 13L20 20 34 13 M20 20V35" },
  { id: "G20", num: 20, key: "well", name: "井", meaning: "垂直輸送口", clue: "落錘入井", trap: "不專指水井", path: "M5 11H35 M5 28H35 M12 5V35 M28 5V35 M17 19H23" },
  { id: "G21", num: 21, key: "person", name: "人", meaning: "具名的居民", clue: "座位名牌和掌模", trap: "與投影區別", path: "M14 11L20 5 26 11 20 17Z M20 17V24L9 35 M20 24L31 35 M9 21H31" },
  { id: "G22", num: 22, key: "group", name: "群", meaning: "共同署名的群體", clue: "議場連座", trap: "不代表全島", path: "M6 12L11 7 16 12 11 17Z M24 12L29 7 34 12 29 17Z M5 31V24L20 19 35 24V31 M20 19V35" },
  { id: "G23", num: 23, key: "name", name: "名", meaning: "可辨認來源的署記", clue: "印章對照表", trap: "抹名不刪內容", path: "M7 7H33V33H7Z M13 14H27 M13 21H22 M13 28H18" },
  { id: "G24", num: 24, key: "memory", name: "憶", meaning: "可再播放的證詞", clue: "重播筒", trap: "紀錄不代表事實", path: "M33 13L21 5 7 14V27L20 35 32 27V18H17V25H24" },
  { id: "G25", num: 25, key: "route", name: "引", meaning: "把流向接給目標", clue: "導流槽", trap: "翻轉可改流向", path: "M6 32V18H32 M22 8L32 18 22 28 M13 32V25" },
  { id: "G26", num: 26, key: "save", name: "存", meaning: "把當刻資料寫入", clue: "匣蓋閉合", trap: "覆寫前要確認", path: "M7 20V33H33V20 M20 5V25 M12 17L20 25 28 17" },
  { id: "G27", num: 27, key: "send", name: "放", meaning: "對外傳出已存內容", clue: "鳴塔外環", trap: "不會消耗原件", path: "M6 31H34 M11 24H29 M20 24V5L10 15 M20 5L30 15" },
  { id: "G28", num: 28, key: "wait", name: "待", meaning: "推遲一個事件拍", clue: "雙輪錯開一齒", trap: "不計現實秒數", path: "M7 6H33L10 34H30L7 6 M15 12H25" },
  { id: "G29", num: 29, key: "both", name: "同", meaning: "兩狀態同拍成立", clue: "雙軸共用一齒", trap: "不等於先後都曾成立", path: "M5 8H15V32H5 M35 8H25V32H35 M15 20H25" },
  { id: "G30", num: 30, key: "once", name: "曾", meaning: "本輪到目前曾成立", clue: "記憶棘輪", trap: "新輪歸零", path: "M32 9H14L5 20 14 31H32 M20 13V21L27 25" },
  { id: "G31", num: 31, key: "guard", name: "若", meaning: "取樣當拍的附加條件", clue: "鎖舌旁分流", trap: "不主動喚起事件", path: "M7 6L20 19 33 6 M20 19V35 M10 27H30" },
  { id: "G32", num: 32, key: "origin", name: "源", meaning: "本相或記錄原點", clue: "書庫正像與根印", trap: "不依顯示位置判斷", path: "M7 5V35 M7 20L21 6 35 20 21 34Z M21 16V24", legacyId: "origin", legacyIndex: 6, pair: "G08" },
  { id: "G33", num: 33, key: "now", name: "今", meaning: "當前參照", clue: "星儀外環", trap: "不等於始", path: "M5 30L16 20 5 10 M16 30L27 20 16 10 M27 20H36", legacyId: "now", legacyIndex: 2, pair: "G34" },
  { id: "G34", num: 34, key: "past", name: "昔", meaning: "過去參照", clue: "前庭閉門", trap: "不等於止", path: "M35 30L24 20 35 10 M24 30L13 20 24 10 M13 20H4", legacyId: "past", legacyIndex: 3, pair: "G33" },
  { id: "G35", num: 35, key: "seal", name: "封", meaning: "閉合", clue: "前庭鎖舌", trap: "和門的名詞分開", path: "M33 6V34 M33 20H16 M23 13L16 20 23 27 M8 6L14 11 M8 34L14 29", legacyId: "seal", legacyIndex: 5, pair: "G12" },
];

export const BRANCH_COMPOUNDS: readonly CompoundDef[] = [
  { id: "C01", left: 2, right: 6, name: "留影", meaning: "被遮出的輪廓保存在板上", clue: "露出人形的底片", chapter: 1 },
  { id: "C02", left: 1, right: 6, name: "光痕", meaning: "光走過的亮帶", clue: "來回掃過的銅箔", chapter: 1 },
  { id: "C03", left: 7, right: 6, name: "齒痕", meaning: "咬合成功留下的凹痕", clue: "棘鉤旁的軟銅片", chapter: 1 },
  { id: "C04", left: 4, right: 6, name: "水痕", meaning: "曾被水淹至的上界", clue: "乾牆上的白線", chapter: 1 },
  { id: "C05", left: 8, right: 5, name: "鏡門", meaning: "只從反射面辨認的入口", clue: "側廊水面中的接縫", chapter: 2 },
  { id: "C06", left: 4, right: 5, name: "水閘", meaning: "調節水流的閘口", clue: "分渠的滑片", chapter: 2 },
  { id: "C07", left: 1, right: 5, name: "光閘", meaning: "控制入光的遮片", clue: "照相室百葉", chapter: 1 },
  { id: "C08", left: 2, right: 5, name: "暗門", meaning: "遮住照明才顯露的通道", clue: "陰影中的牆縫", chapter: 2 },
  { id: "C09", left: 3, right: 20, name: "回音井", meaning: "留住並傳遞回聲的井", clue: "螺旋聲管", chapter: 3 },
  { id: "C10", left: 1, right: 20, name: "天井", meaning: "把天光引入下層的井", clue: "地板上的圓形日斑", chapter: 3 },
  { id: "C11", left: 4, right: 20, name: "集水井", meaning: "接收多股水流的井", clue: "水位浮子", chapter: 3 },
  { id: "C12", left: 14, right: 20, name: "配重井", meaning: "讓重錘上下移動的豎井", clue: "運書梯纜索", chapter: 3 },
  { id: "C13", left: 21, right: 23, name: "私名", meaning: "一個人的署名", clue: "單人掌印", chapter: 4 },
  { id: "C14", left: 22, right: 23, name: "公名", meaning: "多人共用的署記", clue: "多個掌印與同一枚章", chapter: 4 },
  { id: "C15", left: 32, right: 23, name: "本名", meaning: "來源名冊上的最初用名", clue: "塗改下的刻痕", chapter: 4 },
  { id: "C16", left: 8, right: 23, name: "化名", meaning: "供外界認得的另一個名字", clue: "面具背面的名條", chapter: 4 },
  { id: "C17", left: 15, right: 24, name: "口述", meaning: "留下的原聲證詞", clue: "說話者的震膜", chapter: 5 },
  { id: "C18", left: 3, right: 24, name: "轉述", meaning: "轉錄別人的證詞", clue: "二次壓製的紋路", chapter: 5 },
  { id: "C19", left: 21, right: 24, name: "自述", meaning: "親身經驗的紀錄", clue: "第一人稱手稿", chapter: 5 },
  { id: "C20", left: 22, right: 24, name: "共識", meaning: "共同確認的紀錄", clue: "分席各自留下的同意痕", chapter: 7 },
  { id: "C21", left: 23, right: 19, name: "名匣", meaning: "裝署名牌的匣", clue: "扁平狹槽", chapter: 4 },
  { id: "C22", left: 24, right: 19, name: "聲匣", meaning: "裝有證詞的匣", clue: "帶響膜的筒", chapter: 4 },
  { id: "C23", left: 19, right: 24, name: "匣史", meaning: "記錄一只匣子曾經過誰的手", clue: "匣外的簽收頁", chapter: 6 },
  { id: "C24", left: 6, right: 24, name: "印譜", meaning: "可查驗歷代印記的紀錄", clue: "檔案室的比對冊", chapter: 6 },
];

const GLYPH_BY_ID = new Map<string, BranchGlyphDef>();
const GLYPH_BY_NUM = new Map<number, BranchGlyphDef>();
const GLYPH_BY_KEY = new Map<string, BranchGlyphDef>();
for (const g of BRANCH_GLYPHS) {
  GLYPH_BY_ID.set(g.id, g);
  GLYPH_BY_NUM.set(g.num, g);
  GLYPH_BY_KEY.set(g.key, g);
}

const COMPOUND_BY_PAIR = new Map<string, CompoundDef>();
const COMPOUND_BY_ID = new Map<string, CompoundDef>();
for (const c of BRANCH_COMPOUNDS) {
  COMPOUND_BY_PAIR.set(`${c.left}:${c.right}`, c);
  COMPOUND_BY_ID.set(c.id, c);
}

export function getBranchGlyph(idOrNum: string | number): BranchGlyphDef | undefined {
  if (typeof idOrNum === "number") return GLYPH_BY_NUM.get(idOrNum);
  return GLYPH_BY_ID.get(idOrNum) ?? GLYPH_BY_KEY.get(idOrNum);
}

export function getCompoundById(id: string): CompoundDef | undefined {
  return COMPOUND_BY_ID.get(id);
}

/**
 * Strictly order-sensitive compound lookup: (left qualifier, right head).
 * Returns null if the ordered pair is not a registered compound ("尚未辨義").
 */
export function lookupCompound(leftNum: number, rightNum: number): CompoundDef | null {
  return COMPOUND_BY_PAIR.get(`${leftNum}:${rightNum}`) ?? null;
}

/** Renders a single branch glyph SVG; delegates legacy 8 glyphs to src/glyphs.ts. */
export function renderBranchGlyphSVG(
  idOrNum: string | number,
  opts: {
    size?: number;
    color?: string;
    strokeWidth?: number;
    glow?: boolean;
    mirrored?: boolean;
    className?: string;
  } = {},
): string {
  const g = getBranchGlyph(idOrNum);
  if (!g) return "";
  const size = opts.size ?? 40;
  const color = opts.color ?? "#DCEBFF";
  const sw = opts.strokeWidth ?? 2.6;
  const styleParts: string[] = [];
  if (opts.glow) styleParts.push(`filter:drop-shadow(0 0 6px ${color})`);
  if (opts.mirrored) styleParts.push("transform:scaleX(-1)");
  const styleAttr = styleParts.length ? ` style="${styleParts.join(";")}"` : "";
  const cls = opts.className ? ` class="${opts.className}"` : "";

  if (g.legacyId) {
    const inner = renderGlyphSVG(g.legacyId, {
      size,
      color,
      strokeWidth: 6,
      glow: opts.glow,
      className: opts.className,
    });
    if (opts.mirrored) {
      return inner.replace("<svg", `<svg style="transform:scaleX(-1)"`);
    }
    return inner;
  }
  return `<svg${cls} viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true"${styleAttr}><path d="${g.path}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/**
 * Renders the canonical 88×52 ordered compound plaque SVG:
 *   Box M4 3H84V49H4Z, center seam ticks M44 3V12 M44 40V49, corner notch M8 8H12.
 *   Left qualifier scaled .78 at (6,10); right head scaled .94 at (45,7).
 */
export function renderCompoundSVG(
  leftNum: number,
  rightNum: number,
  opts: {
    width?: number;
    color?: string;
    frameColor?: string;
    showUnknownLabel?: boolean;
  } = {},
): string {
  const left = getBranchGlyph(leftNum);
  const right = getBranchGlyph(rightNum);
  if (!left || !right) return "";
  const w = opts.width ?? 132;
  const h = Math.round((w * 52) / 88);
  const color = opts.color ?? "#DCEBFF";
  const frameColor = opts.frameColor ?? color;
  const known = lookupCompound(leftNum, rightNum);
  const stroke = known ? frameColor : "rgba(154,169,185,0.65)";

  const innerGlyph = (g: BranchGlyphDef, tx: number, ty: number, sc: number): string => {
    if (g.legacyId) {
      // Legacy glyphs live in 0..100; convert into 0..40 box via scale 0.4
      const legacySvg = renderGlyphSVG(g.legacyId, { size: 40, color, strokeWidth: 6.5 });
      const body = legacySvg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
      return `<g transform="translate(${tx},${ty}) scale(${sc * 0.4})">${body}</g>`;
    }
    return `<g transform="translate(${tx},${ty}) scale(${sc})"><path d="${g.path}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  };

  const dash = known ? "" : ` stroke-dasharray="4 3"`;
  return `<svg viewBox="0 0 88 52" width="${w}" height="${h}" aria-label="${known ? known.name : "尚未辨義"}">
    <path d="M4 3H84V49H4Z M44 3V12 M44 40V49 M8 8H12" fill="none" stroke="${stroke}" stroke-width="1.8"${dash} stroke-linecap="round" stroke-linejoin="round"/>
    ${innerGlyph(left, 6, 10, 0.78)}
    ${innerGlyph(right, 45, 7, 0.94)}
  </svg>`;
}

/**
 * Draws a Branch Script glyph path onto a Canvas 2D context for 3D procedural textures.
 * Supports legacy 8 glyphs directly via src/glyphs.ts so geometry stays identical.
 */
export function drawBranchGlyphCanvas(
  ctx: CanvasRenderingContext2D,
  idOrNum: string | number,
  cx: number,
  cy: number,
  size: number,
  color: string,
  opts: { strokeWidth?: number; glowColor?: string; mirrored?: boolean } = {},
): void {
  const g = getBranchGlyph(idOrNum);
  if (!g) return;
  if (g.legacyId) {
    ctx.save();
    if (opts.mirrored) {
      ctx.translate(cx, cy);
      ctx.scale(-1, 1);
      drawGlyphCanvas(ctx, g.legacyId, 0, 0, size, color, {
        strokeWidth: opts.strokeWidth ?? 6.5,
        glowColor: opts.glowColor,
      });
    } else {
      drawGlyphCanvas(ctx, g.legacyId, cx, cy, size, color, {
        strokeWidth: opts.strokeWidth ?? 6.5,
        glowColor: opts.glowColor,
      });
    }
    ctx.restore();
    return;
  }
  const s = size / 40;
  ctx.save();
  ctx.translate(cx, cy);
  if (opts.mirrored) ctx.scale(-1, 1);
  ctx.translate(-size / 2, -size / 2);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.lineWidth = opts.strokeWidth ?? 2.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (opts.glowColor) {
    ctx.shadowColor = opts.glowColor;
    ctx.shadowBlur = 10;
  }
  if (typeof Path2D !== "undefined") {
    ctx.stroke(new Path2D(g.path));
  } else {
    drawMiniPath(ctx, g.path);
  }
  ctx.restore();
}

/** Draws the canonical plaque frame with single left rivet and top notch. */
export function drawPlaqueFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  opts: { lineWidth?: number; mirrored?: boolean } = {},
): void {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (opts.mirrored) ctx.scale(-1, 1);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = opts.lineWidth ?? 3;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  // Top alignment notch (朝天缺口)
  ctx.beginPath();
  ctx.moveTo(-w * 0.1, -h / 2);
  ctx.lineTo(0, -h / 2 + h * 0.12);
  ctx.lineTo(w * 0.1, -h / 2);
  ctx.stroke();
  // Single left rivet (單鉚釘)
  ctx.beginPath();
  ctx.arc(-w / 2 + w * 0.14, 0, Math.min(w, h) * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draws an ordered compound plaque onto a Canvas 2D context. */
export function drawCompoundCanvas(
  ctx: CanvasRenderingContext2D,
  leftNum: number,
  rightNum: number,
  cx: number,
  cy: number,
  width: number,
  color: string,
  opts: { frameColor?: string } = {},
): void {
  const height = (width * 52) / 88;
  const s = width / 88;
  const ox = cx - width / 2;
  const oy = cy - height / 2;
  ctx.save();
  ctx.strokeStyle = opts.frameColor ?? color;
  ctx.lineWidth = 2.1 * s;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeRect(ox + 4 * s, oy + 3 * s, 80 * s, 46 * s);
  ctx.beginPath();
  ctx.moveTo(ox + 44 * s, oy + 3 * s);
  ctx.lineTo(ox + 44 * s, oy + 12 * s);
  ctx.moveTo(ox + 44 * s, oy + 40 * s);
  ctx.lineTo(ox + 44 * s, oy + 49 * s);
  ctx.moveTo(ox + 8 * s, oy + 8 * s);
  ctx.lineTo(ox + 12 * s, oy + 8 * s);
  ctx.stroke();
  drawBranchGlyphCanvas(ctx, leftNum, ox + 21.6 * s, oy + 25.6 * s, 31.2 * s, color);
  drawBranchGlyphCanvas(ctx, rightNum, ox + 63.8 * s, oy + 25.8 * s, 37.6 * s, color);
  ctx.restore();
}

/**
 * Draws the exact canonical path from BRANCH_GLYPHS / glyphs.json (never delegated to legacy glyphs.ts).
 * Matches C01.svg stroke-for-stroke for the observatory mural cartouche, chair cutout, and glass slides.
 */
export function drawCanonicalBranchPath(
  ctx: CanvasRenderingContext2D,
  idOrNum: string | number,
  cx: number,
  cy: number,
  size: number,
  color: string,
  opts: { strokeWidth?: number; glowColor?: string; mirrored?: boolean; rotationRad?: number } = {},
): void {
  const g = getBranchGlyph(idOrNum);
  if (!g) return;
  const s = size / 40;
  ctx.save();
  ctx.translate(cx, cy);
  if (opts.rotationRad) ctx.rotate(opts.rotationRad);
  if (opts.mirrored) ctx.scale(-1, 1);
  ctx.translate(-size / 2, -size / 2);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.lineWidth = opts.strokeWidth ?? 2.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (opts.glowColor) {
    ctx.shadowColor = opts.glowColor;
    ctx.shadowBlur = 10;
  }
  if (typeof Path2D !== "undefined") {
    ctx.stroke(new Path2D(g.path));
  } else {
    drawMiniPath(ctx, g.path);
  }
  ctx.restore();
}

/**
 * Draws the exact canonical C01.svg (viewBox 0 0 88 52) compound signature:
 *   Box M4 3H84V49H4Z M44 3V12 M44 40V49 M8 8H12
 *   Left G02 (影) transform="translate(6 10) scale(.78)"
 *   Right G06 (印) transform="translate(45 7) scale(.94)"
 */
export function drawC01ExactCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  color: string,
  opts: { strokeWidth?: number; glowColor?: string } = {},
): void {
  const gLeft = getBranchGlyph("G02");
  const gRight = getBranchGlyph("G06");
  if (!gLeft || !gRight) return;
  const height = (width * 52) / 88;
  const s = width / 88;
  const ox = cx - width / 2;
  const oy = cy - height / 2;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.lineWidth = opts.strokeWidth ?? 2.3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (opts.glowColor) {
    ctx.shadowColor = opts.glowColor;
    ctx.shadowBlur = 8;
  }
  const drawPathStr = (d: string) => {
    if (typeof Path2D !== "undefined") ctx.stroke(new Path2D(d));
    else drawMiniPath(ctx, d);
  };
  drawPathStr("M4 3H84V49H4Z M44 3V12 M44 40V49 M8 8H12");
  ctx.save();
  ctx.translate(6, 10);
  ctx.scale(0.78, 0.78);
  drawPathStr(gLeft.path);
  ctx.restore();
  ctx.save();
  ctx.translate(45, 7);
  ctx.scale(0.94, 0.94);
  drawPathStr(gRight.path);
  ctx.restore();
  ctx.restore();
}

// Lightweight fallback for environments without Path2D (e.g. Node unit tests)
function drawMiniPath(ctx: CanvasRenderingContext2D, d: string): void {
  const tokens = d.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g) ?? [];
  let i = 0;
  let cmd = "";
  let x = 0;
  let y = 0;
  ctx.beginPath();
  const next = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i])) cmd = tokens[i++];
    if (cmd === "M") {
      x = next(); y = next(); ctx.moveTo(x, y); cmd = "L";
    } else if (cmd === "L") {
      x = next(); y = next(); ctx.lineTo(x, y);
    } else if (cmd === "H") {
      x = next(); ctx.lineTo(x, y);
    } else if (cmd === "V") {
      y = next(); ctx.lineTo(x, y);
    } else if (cmd === "Q") {
      const cx1 = next(); const cy1 = next(); x = next(); y = next();
      ctx.quadraticCurveTo(cx1, cy1, x, y);
    } else if (cmd === "Z" || cmd === "z") {
      ctx.closePath();
    } else {
      i++;
    }
  }
  ctx.stroke();
}
