// Procedural CanvasTextures & ancient stele illustrations for RE:WORLD v0.2.0
// Zero external images — 100% deterministic offline generation.
import * as THREE from "three";
import { drawBranchGlyphCanvas, drawCompoundCanvas, drawPlaqueFrame } from "./branchScript";
import {
  GLYPH_ORDER,
  drawGlyphCanvas,
  drawMirrorSymbol,
  type GlyphId,
} from "./glyphs";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export interface TextureBundle {
  travertine: THREE.CanvasTexture;
  limestone: THREE.CanvasTexture;
  mossStone: THREE.CanvasTexture;
  bronze: THREE.CanvasTexture;
  silver: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  sundialFace: THREE.CanvasTexture;
  stele1: THREE.CanvasTexture;
  stele2: THREE.CanvasTexture;
  tabletLight: THREE.CanvasTexture;
  tabletGate: THREE.CanvasTexture;
  tabletMirror: THREE.CanvasTexture;
  sanctumMural: THREE.CanvasTexture;
  lockPrompt: THREE.CanvasTexture;
  gateSilverOverlay: THREE.CanvasTexture;
  drumFace(id: GlyphId): THREE.CanvasTexture;
  astrolabeRingFace(radiusLabel: string): THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  p1MirrorPlaque: THREE.CanvasTexture;
  p2FloatRuler: THREE.CanvasTexture;
  stationKPanel: THREE.CanvasTexture;
  stationFPanel: THREE.CanvasTexture;
  devRackTex: THREE.CanvasTexture;
  thirteenthWallTex: THREE.CanvasTexture;
}

function makeTravertine(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rnd = mulberry32(101);
  ctx.fillStyle = "#cfc2a8";
  ctx.fillRect(0, 0, 512, 512);

  // Large warm travertine tiles with subtle mortar seams
  const tiles = 4;
  const ts = 512 / tiles;
  for (let gy = 0; gy < tiles; gy++) {
    for (let gx = 0; gx < tiles; gx++) {
      const shade = 202 + Math.floor((rnd() - 0.5) * 20);
      const r = shade + 10;
      const g = shade - 2;
      const b = shade - 22;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(gx * ts + 3, gy * ts + 3, ts - 6, ts - 6);

      // Horizontal sedimentary grain
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = `rgba(${130 + Math.floor(rnd() * 40)},${115 + Math.floor(rnd() * 30)},${90 + Math.floor(rnd() * 25)},${0.08 + rnd() * 0.08})`;
        ctx.fillRect(
          gx * ts + 4,
          gy * ts + 6 + rnd() * (ts - 14),
          ts - 8,
          1 + rnd() * 4,
        );
      }

      // Soft moss flecks near seams
      if (rnd() > 0.35) {
        const mx = gx * ts + (rnd() > 0.5 ? 4 : ts - 22);
        const my = gy * ts + rnd() * (ts - 16);
        ctx.fillStyle = `rgba(92,118,74,${0.25 + rnd() * 0.25})`;
        ctx.beginPath();
        ctx.ellipse(mx + 8, my + 8, 12 + rnd() * 14, 7 + rnd() * 8, rnd() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Fine stone speckles
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rnd() > 0.5 ? "rgba(255,248,232,0.12)" : "rgba(75,62,48,0.1)";
    ctx.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 3, 2 + rnd() * 2);
  }
  return finalizeTex(c, 5, 5);
}

function makeLimestone(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rnd = mulberry32(202);
  ctx.fillStyle = "#b7aa94";
  ctx.fillRect(0, 0, 512, 512);

  const rows = 6;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : 64;
    const cols = 4;
    const cw = 512 / cols;
    for (let col = -1; col <= cols; col++) {
      const bx = col * cw + offset;
      const by = r * rh;
      const lum = 200 + Math.floor((rnd() - 0.5) * 24);
      ctx.fillStyle = `rgb(${lum + 8},${lum},${lum - 16})`;
      ctx.fillRect(bx + 3, by + 3, cw - 6, rh - 6);
      // Top bevel highlight
      ctx.fillStyle = "rgba(255,250,235,0.22)";
      ctx.fillRect(bx + 3, by + 3, cw - 6, 4);
      // Bottom subtle shadow
      ctx.fillStyle = "rgba(58,50,38,0.18)";
      ctx.fillRect(bx + 3, by + rh - 7, cw - 6, 4);
    }
  }
  // Subtle lower moss wash
  const mg = ctx.createLinearGradient(0, 360, 0, 512);
  mg.addColorStop(0, "rgba(76,102,64,0)");
  mg.addColorStop(1, "rgba(76,102,64,0.34)");
  ctx.fillStyle = mg;
  ctx.fillRect(0, 360, 512, 152);
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = rnd() > 0.5 ? "rgba(255,250,238,0.09)" : "rgba(65,56,42,0.08)";
    ctx.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 4, 2 + rnd() * 3);
  }
  return finalizeTex(c, 3, 1.5);
}

function makeMossStone(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rnd = mulberry32(303);
  ctx.fillStyle = "#6c845b";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 6 + rnd() * 18;
    ctx.fillStyle =
      rnd() > 0.45
        ? `rgba(${86 + Math.floor(rnd() * 38)},${116 + Math.floor(rnd() * 34)},${68 + Math.floor(rnd() * 26)},0.45)`
        : `rgba(155,146,126,0.28)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTex(c, 2, 2);
}

function makeBronze(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rnd = mulberry32(404);
  ctx.fillStyle = "#a67e48";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle =
      rnd() > 0.4
        ? `rgba(220,193,138,${0.08 + rnd() * 0.14})`
        : `rgba(68,52,32,${0.08 + rnd() * 0.14})`;
    ctx.fillRect(0, rnd() * 256, 256, 1 + rnd() * 2);
  }
  // Faint verdigris patina
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = `rgba(92,140,124,${0.08 + rnd() * 0.12})`;
    ctx.beginPath();
    ctx.arc(rnd() * 256, rnd() * 256, 12 + rnd() * 22, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTex(c, 1, 1);
}

function makeSilver(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rnd = mulberry32(505);
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, "#d8e4f2");
  g.addColorStop(0.5, "#b3c6da");
  g.addColorStop(1, "#dcebff");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle =
      rnd() > 0.5 ? "rgba(255,255,255,0.14)" : "rgba(70,96,128,0.09)";
    ctx.fillRect(0, rnd() * 256, 256, 1);
  }
  return finalizeTex(c, 1, 1);
}

function makeWater(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rnd = mulberry32(606);
  ctx.fillStyle = "#5ba4af";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const rx = 18 + rnd() * 34;
    const ry = 4 + rnd() * 8;
    ctx.fillStyle =
      rnd() > 0.45 ? "rgba(182,238,244,0.22)" : "rgba(44,108,124,0.22)";
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rnd() - 0.5) * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTex(c, 2, 2);
}

function makeSundialFace(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = "#d6cab4";
  ctx.fillRect(0, 0, 512, 512);

  // Outer carved rings
  ctx.strokeStyle = "#6f5d42";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(256, 256, 232, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "#b08f54";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 198, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 256, 126, 0, Math.PI * 2);
  ctx.stroke();

  // 8 radial ticks; angle index 2 is clearly marked with the `sol` glyph & gold sun rays!
  for (let i = 0; i < 8; i++) {
    // Match 3D rotation convention: pointer at index i points toward angle = -i * PI/4 around Y
    const a = -Math.PI / 2 + (i * Math.PI) / 4;
    const x1 = 256 + Math.cos(a) * 126;
    const y1 = 256 + Math.sin(a) * 126;
    const x2 = 256 + Math.cos(a) * 230;
    const y2 = 256 + Math.sin(a) * 230;
    ctx.strokeStyle = i === 2 ? "#c7922e" : "#786952";
    ctx.lineWidth = i === 2 ? 7 : 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const gx = 256 + Math.cos(a) * 165;
    const gy = 256 + Math.sin(a) * 165;
    if (i === 2) {
      // Gold inlaid halo marking target sunbeam alignment
      ctx.fillStyle = "rgba(220,193,138,0.42)";
      ctx.beginPath();
      ctx.arc(gx, gy, 32, 0, Math.PI * 2);
      ctx.fill();
      drawGlyphCanvas(ctx, "sol", gx, gy, 44, "#9a6c1a", { strokeWidth: 7 });
    } else {
      ctx.fillStyle = "#6f614c";
      ctx.beginPath();
      ctx.arc(gx, gy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Center inlay
  ctx.fillStyle = "#b08f54";
  ctx.beginPath();
  ctx.arc(256, 256, 36, 0, Math.PI * 2);
  ctx.fill();
  return finalizeTex(c);
}

function makeSteleBase(
  w: number,
  h: number,
  titleColor = "#4e4434",
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const [c, ctx] = makeCanvas(w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#dad0bc");
  g.addColorStop(1, "#c2b59c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Carved inner frame
  ctx.strokeStyle = "#8a7a60";
  ctx.lineWidth = 8;
  ctx.strokeRect(22, 22, w - 44, h - 44);
  ctx.strokeStyle = titleColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, w - 72, h - 72);
  return [c, ctx];
}

function makeStele1(): THREE.CanvasTexture {
  const [c, ctx] = makeSteleBase(512, 768);
  // Pictograph 1: Sun + rays pointing down to Sundial + `sol` glyph
  ctx.strokeStyle = "#8c6926";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(256, 150, 56, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 66, 150 + Math.sin(a) * 66);
    ctx.lineTo(256 + Math.cos(a) * 86, 150 + Math.sin(a) * 86);
    ctx.stroke();
  }
  drawGlyphCanvas(ctx, "sol", 256, 150, 74, "#6e4e18", { strokeWidth: 7 });

  // Vertical golden arrow -> Dial symbol -> Open Gate pictograph
  ctx.strokeStyle = "#5c503e";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(256, 250);
  ctx.lineTo(256, 330);
  ctx.moveTo(238, 310);
  ctx.lineTo(256, 332);
  ctx.lineTo(274, 310);
  ctx.stroke();

  // Dial icon with index-2 gold wedge
  ctx.beginPath();
  ctx.arc(256, 412, 64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#a67520";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(256, 412);
  ctx.lineTo(318, 412);
  ctx.stroke();
  ctx.fillStyle = "#a67520";
  ctx.beginPath();
  ctx.arc(318, 412, 9, 0, Math.PI * 2);
  ctx.fill();

  // Arrow down to split gate + silver eye
  ctx.strokeStyle = "#5c503e";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(256, 492);
  ctx.lineTo(256, 558);
  ctx.stroke();

  // Gate icon splitting open
  ctx.fillStyle = "#48596e";
  ctx.fillRect(148, 578, 72, 108);
  ctx.fillRect(292, 578, 72, 108);
  // Silver eye emblem between doors
  ctx.strokeStyle = "#4a78a8";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(256, 632, 32, 18, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#4a78a8";
  ctx.beginPath();
  ctx.arc(256, 632, 8, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTex(c);
}

function makeStele2(): THREE.CanvasTexture {
  const [c, ctx] = makeSteleBase(640, 768);
  // Header: origin | mirror grammar
  drawGlyphCanvas(ctx, "origin", 190, 106, 74, "#8a6822", { strokeWidth: 7 });
  drawMirrorSymbol(ctx, 320, 106, 86, "#3b6594");
  drawGlyphCanvas(ctx, "mirror", 450, 106, 74, "#3b6594", { strokeWidth: 7 });

  ctx.strokeStyle = "#8a7a60";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(74, 174);
  ctx.lineTo(566, 174);
  ctx.stroke();

  // 4 dual pairs side-by-side showing exact horizontal flip rule
  const pairs: [GlyphId, GlyphId, string, string][] = [
    ["sol", "umb", "光", "影"],
    ["now", "past", "今", "昔"],
    ["open", "seal", "啟", "封"],
    ["origin", "mirror", "源", "鏡"],
  ];

  pairs.forEach(([left, right], i) => {
    const y = 266 + i * 124;
    drawGlyphCanvas(ctx, left, 180, y, 80, "#5e4620", { strokeWidth: 7 });
    drawMirrorSymbol(ctx, 320, y, 66, "#5579a0");
    drawGlyphCanvas(ctx, right, 460, y, 80, "#2f4e6e", { strokeWidth: 7 });
    if (i < 3) {
      ctx.strokeStyle = "rgba(110,98,78,0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(96, y + 62);
      ctx.lineTo(544, y + 62);
      ctx.stroke();
    }
  });
  return finalizeTex(c);
}

function makePictographTablet(
  baseGlyph: GlyphId,
  mirroredGlyph: GlyphId,
  mode: "light" | "gate" | "mirror",
): THREE.CanvasTexture {
  const [c, ctx] = makeSteleBase(512, 512);
  // Top row: visual scene representing concept pair
  if (mode === "light") {
    // Left bright sun / right dark crescent shadow
    ctx.fillStyle = "#c9962b";
    ctx.beginPath();
    ctx.arc(146, 152, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2b384a";
    ctx.beginPath();
    ctx.arc(366, 152, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#dad0bc";
    ctx.beginPath();
    ctx.arc(348, 146, 38, 0, Math.PI * 2);
    ctx.fill();
  } else if (mode === "gate") {
    // Left open archway / right sealed barred gate
    ctx.fillStyle = "#5a4d3c";
    ctx.fillRect(92, 98, 24, 108);
    ctx.fillRect(178, 98, 24, 108);
    ctx.fillRect(92, 98, 110, 20);
    ctx.fillStyle = "#c9dcef";
    ctx.fillRect(116, 118, 62, 88);

    ctx.fillStyle = "#3f4a59";
    ctx.fillRect(310, 98, 112, 108);
    ctx.strokeStyle = "#b08f54";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(324, 152);
    ctx.lineTo(408, 152);
    ctx.stroke();
  } else {
    // Left solid circle (origin) / right mirror reflection line
    ctx.fillStyle = "#a67622";
    ctx.beginPath();
    ctx.arc(146, 152, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#3b6594";
    ctx.lineWidth = 6;
    ctx.strokeRect(314, 96, 104, 112);
    ctx.fillStyle = "rgba(130,178,220,0.4)";
    ctx.fillRect(320, 102, 92, 100);
  }

  // Divider + paired glyphs below
  drawMirrorSymbol(ctx, 256, 152, 64, "#5d7d9e");
  ctx.strokeStyle = "#8a7a60";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 244);
  ctx.lineTo(448, 244);
  ctx.stroke();

  drawGlyphCanvas(ctx, baseGlyph, 146, 356, 112, "#6e4e18", { strokeWidth: 7 });
  drawMirrorSymbol(ctx, 256, 356, 76, "#46709e");
  drawGlyphCanvas(ctx, mirroredGlyph, 366, 356, 112, "#2f4e6e", { strokeWidth: 7 });
  return finalizeTex(c);
}

function makeSanctumMural(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(768, 448);
  const g = ctx.createLinearGradient(0, 0, 0, 448);
  g.addColorStop(0, "#243247");
  g.addColorStop(1, "#182334");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 768, 448);

  ctx.strokeStyle = "#a9c3de";
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 732, 412);

  // Left: Rewind arc + `past` glyph + branch dot
  drawGlyphCanvas(ctx, "past", 142, 200, 96, "#a9d8ff", {
    strokeWidth: 6.5,
    glowColor: "#a9d8ff",
    glowBlur: 12,
  });
  // Horizontal silver world-tree root pointing leftward (rewind)
  ctx.strokeStyle = "#dcebff";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(640, 360);
  ctx.bezierCurveTo(460, 350, 310, 390, 128, 360);
  ctx.stroke();
  ctx.fillStyle = "#dcebff";
  ctx.beginPath();
  ctx.arc(128, 360, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#a9d8ff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(620, 360, 12, 0, Math.PI * 2);
  ctx.stroke();

  // Center: Intact closed Forecourt Gate with glowing silver eye + 3 outline slots
  ctx.fillStyle = "#48586e";
  ctx.fillRect(294, 92, 180, 212);
  ctx.strokeStyle = "#dcc18a";
  ctx.lineWidth = 5;
  ctx.strokeRect(294, 92, 180, 212);
  // Central seal seam
  ctx.beginPath();
  ctx.moveTo(384, 92);
  ctx.lineTo(384, 304);
  ctx.stroke();

  // 3 blank silver-outlined circles hinting that hidden glyphs live on the intact gate
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = "rgba(220,235,255,0.85)";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(384, 146 + i * 54, 19, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Right: Silver Eye symbol (Silver Sight F) + mirror inversion arrow -> Astrolabe circles
  ctx.strokeStyle = "#dcebff";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(620, 152, 54, 28, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#a9d8ff";
  ctx.beginPath();
  ctx.arc(620, 152, 13, 0, Math.PI * 2);
  ctx.fill();

  drawMirrorSymbol(ctx, 620, 248, 72, "#dcc18a");

  return finalizeTex(c);
}

function makeLockPrompt(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 180);
  ctx.fillStyle = "#223044";
  ctx.fillRect(0, 0, 512, 180);
  ctx.strokeStyle = "#dcc18a";
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 164);

  // Small mirror badge on top-left corner indicating prompt is mirrored script
  drawGlyphCanvas(ctx, "mirror", 52, 46, 42, "#a9d8ff", { strokeWidth: 6 });

  // 3 mirrored glyphs: [umb, seal, mirror]
  drawGlyphCanvas(ctx, "umb", 156, 98, 92, "#dcebff", {
    strokeWidth: 6.5,
    glowColor: "#a9d8ff",
    glowBlur: 10,
  });
  drawGlyphCanvas(ctx, "seal", 276, 98, 92, "#dcebff", {
    strokeWidth: 6.5,
    glowColor: "#a9d8ff",
    glowBlur: 10,
  });
  drawGlyphCanvas(ctx, "mirror", 396, 98, 92, "#dcebff", {
    strokeWidth: 6.5,
    glowColor: "#a9d8ff",
    glowBlur: 10,
  });

  // Flip icon along bottom center
  ctx.fillStyle = "#dcc18a";
  ctx.beginPath();
  ctx.arc(466, 46, 8, 0, Math.PI * 2);
  ctx.fill();
  return finalizeTex(c);
}

function makeGateSilverOverlay(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  // Ornate glowing concentric silver ring around the intact gate seal
  ctx.strokeStyle = "rgba(220,235,255,0.92)";
  ctx.lineWidth = 5;
  ctx.shadowColor = "#a9d8ff";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(256, 256, 210, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(256, 256, 184, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Vertical Mirror emblem at top indicating ALL THREE silver glyphs are mirrored!
  drawMirrorSymbol(ctx, 256, 92, 62, "#a9d8ff");

  // 3 glowing mirrored glyphs from outer -> inner (top -> bottom): [past, umb, seal]
  drawGlyphCanvas(ctx, "past", 256, 182, 86, "#dcebff", {
    strokeWidth: 7,
    glowColor: "#a9d8ff",
    glowBlur: 20,
  });
  drawGlyphCanvas(ctx, "umb", 256, 290, 86, "#dcebff", {
    strokeWidth: 7,
    glowColor: "#a9d8ff",
    glowBlur: 20,
  });
  drawGlyphCanvas(ctx, "seal", 256, 398, 86, "#dcebff", {
    strokeWidth: 7,
    glowColor: "#a9d8ff",
    glowBlur: 20,
  });
  return finalizeTex(c);
}

function makeDrumFace(id: GlyphId): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = "#dfd6c5";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "#8a7556";
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 236);
  drawGlyphCanvas(ctx, id, 128, 128, 148, "#2b3b50", { strokeWidth: 7.5 });
  return finalizeTex(c);
}

function makeAstrolabeRingFace(label: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 128);
  ctx.fillStyle = "#202e42";
  ctx.fillRect(0, 0, 1024, 128);
  ctx.strokeStyle = "#a9c5e2";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(1024, 6);
  ctx.moveTo(0, 122);
  ctx.lineTo(1024, 122);
  ctx.stroke();

  const step = 1024 / 8;
  GLYPH_ORDER.forEach((gid, i) => {
    const cx = i * step + step / 2;
    drawGlyphCanvas(ctx, gid, cx, 64, 78, "#dcebff", {
      strokeWidth: 6.5,
      glowColor: label === "inner" ? "#dcc18a" : "#a9d8ff",
      glowBlur: 8,
    });
    ctx.strokeStyle = "rgba(169,216,255,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(i * step, 14);
    ctx.lineTo(i * step, 114);
    ctx.stroke();
  });
  return finalizeTex(c);
}

function makeGlowSprite(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, "rgba(220,235,255,0.7)");
  g.addColorStop(0.6, "rgba(169,216,255,0.18)");
  g.addColorStop(1, "rgba(169,216,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTex(c);
}

function makeP1MirrorPlaque(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  ctx.fillStyle = "#e8e1d2";
  ctx.fillRect(0, 0, 512, 320);
  drawPlaqueFrame(ctx, 26, 26, 460, 268, "#4c5f72", { lineWidth: 5 });
  drawCompoundCanvas(ctx, 2, 6, 165, 162, 168, "#1c3648", { frameColor: "#3b6594" });
  drawCompoundCanvas(ctx, 1, 6, 355, 162, 168, "#7d5b20", { frameColor: "#a67c2c" });
  return finalizeTex(c);
}

function makeP2FloatRuler(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = "#f2eee6";
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = "#8a7a60";
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 220, 476);
  // Waterline datum marker
  ctx.strokeStyle = "#3f8d9c";
  ctx.lineWidth = 6;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(28, 256);
  ctx.lineTo(228, 256);
  ctx.stroke();
  ctx.setLineDash([]);
  // Rise tooth (始) above waterline, Fall tooth (止) below
  drawBranchGlyphCanvas(ctx, "G09", 128, 138, 102, "#1f4e5f", { strokeWidth: 3 });
  drawBranchGlyphCanvas(ctx, "G10", 128, 374, 102, "#7d5b20", { strokeWidth: 3 });
  return finalizeTex(c);
}

function makeStationPanel(station: "K" | "F"): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  ctx.fillStyle = "#182838";
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = station === "K" ? "#8fe1d3" : "#a9d8ff";
  ctx.lineWidth = 5;
  ctx.strokeRect(16, 16, 480, 288);
  // Fixed tail glyphs: 則 · 啟 · 門
  drawBranchGlyphCanvas(ctx, "G11", 252, 136, 72, "#dcebff", { strokeWidth: 2.8 });
  drawBranchGlyphCanvas(ctx, "G12", 342, 136, 72, "#dcebff", { strokeWidth: 2.8 });
  drawBranchGlyphCanvas(ctx, "G05", 430, 136, 72, "#dcebff", { strokeWidth: 2.8 });
  // Empty two editable slots outlined on left
  ctx.strokeStyle = "#f5cd83";
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 5]);
  ctx.strokeRect(42, 94, 78, 84);
  ctx.strokeRect(130, 94, 78, 84);
  ctx.setLineDash([]);
  // Beat scale 0 1 2 3 along bottom
  ctx.fillStyle = "#9aa9b9";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "center";
  for (let i = 0; i < 4; i++) {
    const bx = 92 + i * 108;
    ctx.strokeStyle = "#3c5970";
    ctx.strokeRect(bx - 36, 224, 72, 48);
    ctx.fillText(String(i), bx, 256);
  }
  return finalizeTex(c);
}

function makeDevRackTex(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 320);
  ctx.fillStyle = "#222e3d";
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = "#9db5ca";
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 484, 292);
  drawCompoundCanvas(ctx, 2, 6, 152, 158, 176, "#dcebff", { frameColor: "#8fe1d3" });
  drawCompoundCanvas(ctx, 7, 6, 360, 158, 176, "#f5cd83", { frameColor: "#dcc18a" });
  return finalizeTex(c);
}

function makeThirteenthWallTex(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = "#162432";
  ctx.fillRect(0, 0, 512, 256);
  // 13 carved rectangular name slots (12 filled, 13th hollow from inside)
  for (let i = 0; i < 13; i++) {
    const col = i % 7;
    const row = Math.floor(i / 7);
    const sx = 32 + col * 64;
    const sy = 40 + row * 94;
    if (i < 12) {
      ctx.fillStyle = "#a68b5b";
      ctx.fillRect(sx, sy, 48, 72);
      ctx.strokeStyle = "#dcc18a";
      ctx.lineWidth = 2;
      ctx.strokeRect(sx + 6, sy + 8, 36, 56);
    } else {
      // 13th empty carved recess
      ctx.fillStyle = "#080f1b";
      ctx.fillRect(sx, sy, 48, 72);
      ctx.strokeStyle = "#8fe1d3";
      ctx.lineWidth = 3;
      ctx.strokeRect(sx, sy, 48, 72);
    }
  }
  return finalizeTex(c);
}

export function createTextures(): TextureBundle {
  const drumCache = new Map<GlyphId, THREE.CanvasTexture>();
  const ringCache = new Map<string, THREE.CanvasTexture>();
  return {
    travertine: makeTravertine(),
    limestone: makeLimestone(),
    mossStone: makeMossStone(),
    bronze: makeBronze(),
    silver: makeSilver(),
    water: makeWater(),
    sundialFace: makeSundialFace(),
    stele1: makeStele1(),
    stele2: makeStele2(),
    tabletLight: makePictographTablet("sol", "umb", "light"),
    tabletGate: makePictographTablet("open", "seal", "gate"),
    tabletMirror: makePictographTablet("origin", "mirror", "mirror"),
    sanctumMural: makeSanctumMural(),
    lockPrompt: makeLockPrompt(),
    gateSilverOverlay: makeGateSilverOverlay(),
    drumFace(id: GlyphId) {
      let t = drumCache.get(id);
      if (!t) {
        t = makeDrumFace(id);
        drumCache.set(id, t);
      }
      return t;
    },
    astrolabeRingFace(label: string) {
      let t = ringCache.get(label);
      if (!t) {
        t = makeAstrolabeRingFace(label);
        ringCache.set(label, t);
      }
      return t;
    },
    glowSprite: makeGlowSprite(),
    p1MirrorPlaque: makeP1MirrorPlaque(),
    p2FloatRuler: makeP2FloatRuler(),
    stationKPanel: makeStationPanel("K"),
    stationFPanel: makeStationPanel("F"),
    devRackTex: makeDevRackTex(),
    thirteenthWallTex: makeThirteenthWallTex(),
  };
}
