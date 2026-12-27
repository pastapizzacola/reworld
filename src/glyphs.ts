// Original asymmetric geometric ancient script for RE:WORLD v0.2.0
// 4 normal/mirrored dual pairs (8 glyphs total).
// Each mirror twin is an exact horizontal reflection (x -> 100 - x) of its base glyph.

export type GlyphId =
  | "sol"
  | "umb"
  | "now"
  | "past"
  | "open"
  | "seal"
  | "origin"
  | "mirror";

export interface GlyphDef {
  id: GlyphId;
  index: number;
  pairId: GlyphId;
  mirrored: boolean;
  /** Pure structural label shown before player decodes it (never spoils meaning). */
  neutralCode: string;
  /** Canonical semantic label unlocked ONLY after in-world verification. */
  verifiedMeaning: string;
  /** Subtle visual cue describing the glyph's form for logs. */
  visualNote: string;
}

export const GLYPH_ORDER: readonly GlyphId[] = [
  "sol",
  "umb",
  "now",
  "past",
  "open",
  "seal",
  "origin",
  "mirror",
] as const;

export const GLYPH_DEFS: Record<GlyphId, GlyphDef> = {
  sol: {
    id: "sol",
    index: 0,
    pairId: "umb",
    mirrored: false,
    neutralCode: "字紋 I-正",
    verifiedMeaning: "光・陽",
    visualNote: "右向日弧與斜芒",
  },
  umb: {
    id: "umb",
    index: 1,
    pairId: "sol",
    mirrored: true,
    neutralCode: "字紋 I-鏡",
    verifiedMeaning: "影・陰",
    visualNote: "左向弦弧與倒芒",
  },
  now: {
    id: "now",
    index: 2,
    pairId: "past",
    mirrored: false,
    neutralCode: "字紋 II-正",
    verifiedMeaning: "今・順行",
    visualNote: "向右前指之折鋒",
  },
  past: {
    id: "past",
    index: 3,
    pairId: "now",
    mirrored: true,
    neutralCode: "字紋 II-鏡",
    verifiedMeaning: "昔・回溯",
    visualNote: "向左回指之折鋒",
  },
  open: {
    id: "open",
    index: 4,
    pairId: "seal",
    mirrored: false,
    neutralCode: "字紋 III-正",
    verifiedMeaning: "啟・開門",
    visualNote: "左柱右敞之門枠",
  },
  seal: {
    id: "seal",
    index: 5,
    pairId: "open",
    mirrored: true,
    neutralCode: "字紋 III-鏡",
    verifiedMeaning: "封・閉合",
    visualNote: "右柱左鎖之門枠",
  },
  origin: {
    id: "origin",
    index: 6,
    pairId: "mirror",
    mirrored: false,
    neutralCode: "字紋 IV-正",
    verifiedMeaning: "源・本相",
    visualNote: "左軸右映之菱環",
  },
  mirror: {
    id: "mirror",
    index: 7,
    pairId: "origin",
    mirrored: true,
    neutralCode: "字紋 IV-鏡",
    verifiedMeaning: "鏡・倒映",
    visualNote: "右軸左映之菱環",
  },
};

export function glyphByIndex(idx: number): GlyphId {
  const n = ((idx % GLYPH_ORDER.length) + GLYPH_ORDER.length) % GLYPH_ORDER.length;
  return GLYPH_ORDER[n];
}

export function glyphIndex(id: GlyphId): number {
  return GLYPH_DEFS[id].index;
}

export function mirrorPairOf(id: GlyphId): GlyphId {
  return GLYPH_DEFS[id].pairId;
}

type Stroke = [number, number][];

interface BaseShape {
  strokes: Stroke[];
  dots: [number, number, number][]; // cx, cy, r
}

// Defined in normalized 0..100 coordinates; ALL shapes are intentionally asymmetric.
const BASE_SHAPES: Record<"sol" | "now" | "open" | "origin", BaseShape> = {
  // Sun-arc opening right with upper-right ray and small left seed dot
  sol: {
    strokes: [
      [
        [34, 18],
        [34, 82],
      ],
      [
        [34, 24],
        [62, 30],
        [72, 50],
        [62, 70],
        [34, 76],
      ],
      [
        [64, 30],
        [82, 16],
      ],
      [
        [20, 50],
        [34, 50],
      ],
    ],
    dots: [
      [50, 50, 4.5],
      [20, 26, 3.8],
    ],
  },
  // Forward-pointing timeline arrow with upper tick and tail anchor
  now: {
    strokes: [
      [
        [16, 50],
        [78, 50],
      ],
      [
        [54, 24],
        [80, 50],
        [54, 76],
      ],
      [
        [32, 24],
        [32, 50],
      ],
      [
        [32, 24],
        [46, 24],
      ],
    ],
    dots: [[20, 72, 4.2]],
  },
  // Left pillar with two arms opening rightward like a swung-open door
  open: {
    strokes: [
      [
        [24, 16],
        [24, 84],
      ],
      [
        [24, 18],
        [74, 26],
      ],
      [
        [24, 82],
        [74, 74],
      ],
      [
        [48, 36],
        [78, 50],
        [48, 64],
      ],
    ],
    dots: [[36, 50, 3.6]],
  },
  // Vertical source axis with asymmetric diamond-eye branching right
  origin: {
    strokes: [
      [
        [26, 14],
        [26, 86],
      ],
      [
        [26, 50],
        [56, 22],
        [82, 50],
        [56, 78],
        [26, 50],
      ],
      [
        [56, 36],
        [68, 50],
        [56, 64],
      ],
    ],
    dots: [
      [26, 50, 4.8],
      [78, 22, 3.5],
    ],
  },
};

function getShape(id: GlyphId): BaseShape {
  const def = GLYPH_DEFS[id];
  const baseKey = (def.mirrored ? def.pairId : id) as
    | "sol"
    | "now"
    | "open"
    | "origin";
  const base = BASE_SHAPES[baseKey];
  if (!def.mirrored) return base;
  return {
    strokes: base.strokes.map((st) => st.map(([x, y]) => [100 - x, y])),
    dots: base.dots.map(([x, y, r]) => [100 - x, y, r]),
  };
}

/**
 * Generates an inline SVG string for Journal / UI / lock overlays.
 */
export function renderGlyphSVG(
  id: GlyphId,
  opts: {
    size?: number;
    color?: string;
    strokeWidth?: number;
    glow?: boolean;
    className?: string;
  } = {},
): string {
  const size = opts.size ?? 48;
  const color = opts.color ?? "#DCEBFF";
  const strokeWidth = opts.strokeWidth ?? 6;
  const shape = getShape(id);
  const paths = shape.strokes
    .map((pts) => {
      const d = pts
        .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
        .join(" ");
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join("");
  const dots = shape.dots
    .map(
      ([cx, cy, r]) =>
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${color}"/>`,
    )
    .join("");
  const style = opts.glow ? ` style="filter:drop-shadow(0 0 6px ${color})"` : "";
  const cls = opts.className ? ` class="${opts.className}"` : "";
  return `<svg${cls} viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"${style}>${paths}${dots}</svg>`;
}

/**
 * Draws the exact same glyph geometry onto an HTML Canvas 2D context
 * for procedural 3D textures (steles, dials, drums, silver sight etchings).
 */
export function drawGlyphCanvas(
  ctx: CanvasRenderingContext2D,
  id: GlyphId,
  cx: number,
  cy: number,
  size: number,
  color: string,
  opts: { strokeWidth?: number; glowColor?: string; glowBlur?: number } = {},
): void {
  const shape = getShape(id);
  const s = size / 100;
  const ox = cx - size / 2;
  const oy = cy - size / 2;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = (opts.strokeWidth ?? 6.5) * s;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (opts.glowColor) {
    ctx.shadowColor = opts.glowColor;
    ctx.shadowBlur = opts.glowBlur ?? size * 0.22;
  }

  for (const pts of shape.strokes) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      const px = ox + x * s;
      const py = oy + y * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  for (const [dx, dy, dr] of shape.dots) {
    ctx.beginPath();
    ctx.arc(ox + dx * s, oy + dy * s, dr * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws a decorative vertical mirror symmetry divider symbol used in reliefs.
 */
export function drawMirrorSymbol(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const s = size / 100;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4 * s;
  ctx.setLineDash([6 * s, 5 * s]);
  ctx.beginPath();
  ctx.moveTo(cx, cy - 38 * s);
  ctx.lineTo(cx, cy + 38 * s);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 4.5 * s;
  // Tiny opposing chevrons indicating horizontal flip
  ctx.beginPath();
  ctx.moveTo(cx - 24 * s, cy - 10 * s);
  ctx.lineTo(cx - 10 * s, cy);
  ctx.lineTo(cx - 24 * s, cy + 10 * s);
  ctx.moveTo(cx + 24 * s, cy - 10 * s);
  ctx.lineTo(cx + 10 * s, cy);
  ctx.lineTo(cx + 24 * s, cy + 10 * s);
  ctx.stroke();
  ctx.restore();
}
