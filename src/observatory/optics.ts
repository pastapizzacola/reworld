// Real-time continuous optical ray simulation for 《光與影的觀測庭》 (pure TS, no Three.js)
// Covers all 12 continuous behaviors in SPEC Section 11:
//   1. Continuous mirror rotation moves beam spot continuously
//   2. Room walls/corners/deployed stone wall truncate beam
//   3. Beam through Observation Chair casts "影" (G02) hollow silhouette
//   4. Sliding chair shifts/removes "影" projection
//   5. Any inserted slide (including wrong ones) projects its own glyph
//   6. Flipping slide mirrors projection horizontally
//   7. Rotating slide rotates projection direction in sync
//   8. Blinds modulation changes beam width, brightness, indoor darkness & clarity
//   9. Closing blinds (0.0) extinguishes Window 1 beam completely
//  10. Ordinary surfaces react (wall, desk ink, mural lines, ceiling chains, floor hole)
//  11. Misaligned Small Mirror casts visible moving spot (A) or skewed leak (B/C near-miss)
//  12. Handheld or placed Bronze Coupler in beam visibly bends a secondary beam

import { OBS } from "./coords";
import {
  CHAIR_ALIGN_TOL,
  CHAIR_PROJECTION_MARK,
  getChairRailZ,
  isCompoundC01Formed,
  isSmallMirrorTuned,
  normalizeDeg180,
  type ObservatorySnapshot,
  type SlideId,
} from "./state";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type HitSurface =
  | "none"
  | "wall"
  | "proj-wall"
  | "table"
  | "mural"
  | "ceiling"
  | "hole"
  | "chair"
  | "projector"
  | "stone-wall";

export interface BeamSegment {
  active: boolean;
  start: Vec3;
  end: Vec3;
  hitSurface: HitSurface;
  hitNormal: Vec3;
  intensity: number; // 0..1
  width: number; // beam radius multiplier
}

export interface OpticalEvaluation {
  // Primary Window 1 -> Main Mirror -> target
  win1Intensity: number; // 0 when blinds closed
  win1Beam: BeamSegment;
  mainBeam: BeamSegment;
  // Reaction flags driven purely by live beam hit
  deskInkRevealed: boolean;
  muralLinesRevealed: boolean;
  ceilingChainsRevealed: boolean;
  holeShaftLit: boolean;
  // Chair "影" projection onto west projection wall
  chairProjVisible: boolean;
  chairProjPos: Vec3;
  chairProjOpacity: number;
  // Slide projection onto west projection wall
  slideProjVisible: boolean;
  slideProjId: SlideId | null;
  slideProjGlyphId: "G06" | "G01" | "G04" | "G05" | "G08" | null;
  slideProjPos: Vec3;
  slideProjRotation: number; // quarter turns
  slideProjFlipped: boolean;
  slideProjOpacity: number;
  // C01 留影 aligned glow (purely geometric, zero text popup)
  c01Aligned: boolean;
  // Room interior darkness driven by blinds & sealed stone wall
  indoorLightLevel: number; // 0.18..1.0

  // Secondary Window 2 -> Small Mirror -> room OR wall-back duct -> underground channel -> West Pool
  win2InteriorBeam: BeamSegment;
  smallMirrorState: "tuned" | "near-miss" | "miss";
  nearMissLeakVisible: boolean;
  nearMissLeakPos: Vec3;
  nearMissLeakOffsetZ: number;
  undergroundChannelActive: boolean;
  poolGoldenPointActive: boolean;

  // Coupler live redirection beam (when coupler is inside either beam)
  couplerBeam: BeamSegment;
  couplerInBeam: boolean;
}

const DEG2RAD = Math.PI / 180;

function normalize3(v: Vec3): Vec3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

function mirrorDirFromAngles(yawDeg: number, pitchDeg: number): Vec3 {
  // Base direction is straight West (-1, 0, 0).
  // Positive yaw turns North (-Z); positive pitch tilts Up (+Y).
  const y = yawDeg * DEG2RAD;
  const p = pitchDeg * DEG2RAD;
  return normalize3({
    x: -Math.cos(p) * Math.cos(y),
    y: Math.sin(p),
    z: -Math.cos(p) * Math.sin(y),
  });
}

function raycastOpticsRoom(origin: Vec3, dir: Vec3): {
  end: Vec3;
  dist: number;
  surface: HitSurface;
  normal: Vec3;
} {
  let bestT = 20;
  let surface: HitSurface = "wall";
  let normal: Vec3 = { x: 1, y: 0, z: 0 };

  const testPlane = (
    t: number,
    nx: number,
    ny: number,
    nz: number,
    surfCheck: (hx: number, hy: number, hz: number) => HitSurface | null,
  ) => {
    if (t <= 0.05 || t >= bestT) return;
    const hx = origin.x + dir.x * t;
    const hy = origin.y + dir.y * t;
    const hz = origin.z + dir.z * t;
    const s = surfCheck(hx, hy, hz);
    if (s) {
      bestT = t;
      surface = s;
      normal = { x: nx, y: ny, z: nz };
    }
  };

  // West interior wall (x = -14.55) / linked projection panel (x = -14.42, z: -46.85..-43.55) / mural (z: -43.3..-39.7)
  if (dir.x < -1e-4) {
    testPlane((OBS.PROJ_WALL_X + 0.09 - origin.x) / dir.x, 1, 0, 0, (_x, y, z) =>
      z >= OBS.PROJ_WALL_Z - 1.65 && z <= OBS.PROJ_WALL_Z + 1.65 && y >= 4.2 && y <= 8.2 ? "proj-wall" : null,
    );
    // Official 3:2 Mural on SW wall (x = -14.50 front face, y: 5.0..7.4, z: -43.3..-39.7)
    testPlane((OBS.MURAL_POS.x + 0.05 - origin.x) / dir.x, 1, 0, 0, (_x, y, z) =>
      z >= OBS.MURAL_POS.z - 1.8 && z <= OBS.MURAL_POS.z + 1.8 && y >= 5.0 && y <= 7.5 ? "mural" : null,
    );
    testPlane((OBS.OPT_MIN_X + 0.25 - origin.x) / dir.x, 1, 0, 0, () => "wall");
  }

  // East wall (x = -5.05)
  if (dir.x > 1e-4) {
    testPlane((OBS.OPT_MAX_X - 0.25 - origin.x) / dir.x, -1, 0, 0, () => "wall");
  }

  // North wall (z = -52.2)
  if (dir.z < -1e-4) {
    testPlane((OBS.OPT_MIN_Z + 0.3 - origin.z) / dir.z, 0, 0, 1, () => "wall");
  }

  // South wall (z = -39.8)
  if (dir.z > 1e-4) {
    testPlane((OBS.OPT_MAX_Z - 0.3 - origin.z) / dir.z, 0, 0, -1, () => "wall");
  }

  // Floor (+4.0) — check Study Table & Floor Observation Hole!
  if (dir.y < -1e-4) {
    testPlane((4.9 - origin.y) / dir.y, 0, 1, 0, (x, _y, z) =>
      x >= OBS.TABLE_POS.x - 1.55 && x <= OBS.TABLE_POS.x + 1.55 && z >= OBS.TABLE_POS.z - 0.75 && z <= OBS.TABLE_POS.z + 0.75 ? "table" : null,
    );
    // Floor Observation Hole around (-8.6, 4.0, -46.0), r = 0.85
    testPlane((OBS.OPT_FLOOR_Y + 0.04 - origin.y) / dir.y, 0, 1, 0, (x, _y, z) =>
      Math.hypot(x - OBS.HOLE_POS.x, z - OBS.HOLE_POS.z) <= 0.95 ? "hole" : "wall",
    );
  }

  // Ceiling (+11.8) — reveals iron chains, pulleys & counterweight!
  if (dir.y > 1e-4) {
    testPlane((OBS.OPT_ROOF_Y - 0.2 - origin.y) / dir.y, 0, -1, 0, () => "ceiling");
  }

  return {
    end: {
      x: origin.x + dir.x * bestT,
      y: origin.y + dir.y * bestT,
      z: origin.z + dir.z * bestT,
    },
    dist: bestT,
    surface,
    normal,
  };
}

function pointToSegmentDist(p: Vec3, a: Vec3, b: Vec3): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const vz = b.z - a.z;
  const len2 = vx * vx + vy * vy + vz * vz;
  if (len2 < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy + (p.z - a.z) * vz) / len2));
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t), p.z - (a.z + vz * t));
}

function emptyBeam(): BeamSegment {
  return {
    active: false,
    start: { x: 0, y: 0, z: 0 },
    end: { x: 0, y: 0, z: 0 },
    hitSurface: "none",
    hitNormal: { x: 0, y: 1, z: 0 },
    intensity: 0,
    width: 0.1,
  };
}

export function evaluateOptics(
  obs: ObservatorySnapshot,
  playerHandPos?: Vec3,
): OpticalEvaluation {
  const blinds = Math.max(0, Math.min(1, obs.blindsOpen));
  const win1Active = blinds > 0.03;
  // Brightness peaks in mid-to-open range; projection clarity peaks when slightly dimmed (~0.45..0.72)
  const win1Intensity = win1Active ? Math.min(1, 0.22 + blinds * 0.88) : 0;
  const beamWidth = 0.08 + blinds * 0.24;

  const win1Origin: Vec3 = { x: OBS.OPT_MAX_X - 0.1, y: 6.7, z: OBS.WIN1_Z };
  const mainMirrorPos: Vec3 = { ...OBS.MAIN_MIRROR };

  const win1Beam: BeamSegment = win1Active
    ? {
        active: true,
        start: win1Origin,
        end: mainMirrorPos,
        hitSurface: "wall",
        hitNormal: { x: 1, y: 0, z: 0 },
        intensity: win1Intensity,
        width: beamWidth,
      }
    : emptyBeam();

  const mainDir = mirrorDirFromAngles(obs.mainMirrorYaw, obs.mainMirrorPitch);
  const mainHit = win1Active
    ? raycastOpticsRoom(mainMirrorPos, mainDir)
    : {
        end: mainMirrorPos,
        dist: 0,
        surface: "none" as HitSurface,
        normal: { x: 1, y: 0, z: 0 },
      };

  const mainBeam: BeamSegment = win1Active
    ? {
        active: true,
        start: mainMirrorPos,
        end: mainHit.end,
        hitSurface: mainHit.surface,
        hitNormal: mainHit.normal,
        intensity: win1Intensity,
        width: beamWidth,
      }
    : emptyBeam();

  // Compute beam position when crossing the chair/projector plane (x = OBS.CHAIR_RAIL_X = -10.8)
  const hasWestPlane = win1Active && mainDir.x < -0.15;
  const tChair = hasWestPlane ? (OBS.CHAIR_RAIL_X - mainMirrorPos.x) / mainDir.x : -1;
  const beamAtChairY = hasWestPlane ? mainMirrorPos.y + mainDir.y * tChair : -99;
  const beamAtChairZ = hasWestPlane ? mainMirrorPos.z + mainDir.z * tChair : -99;

  // Compute beam position on West projection wall (x = OBS.PROJ_WALL_X = -14.42)
  const tWall = hasWestPlane ? (OBS.PROJ_WALL_X - mainMirrorPos.x) / mainDir.x : -1;
  const wallHitY = hasWestPlane ? mainMirrorPos.y + mainDir.y * tWall : -99;
  const wallHitZ = hasWestPlane ? mainMirrorPos.z + mainDir.z * tWall : -99;
  const hitsProjZone =
    hasWestPlane &&
    wallHitY >= 4.2 &&
    wallHitY <= 8.4 &&
    wallHitZ >= OBS.PROJ_WALL_Z - 2.4 &&
    wallHitZ <= OBS.PROJ_WALL_Z + 2.4;

  // Chair "影" projection (shifts continuously with chairPos & mirror angle, cleanly in South half of carved frame!)
  const chairZ = getChairRailZ(obs.chairPos);
  const chairIlluminated =
    hitsProjZone &&
    Math.abs(beamAtChairZ - chairZ) < 1.65 + blinds * 1.15 &&
    Math.abs(beamAtChairY - 5.3) < 1.9;

  const chairProjPos: Vec3 = {
    x: OBS.PROJ_WALL_X + 0.145,
    y: Math.max(5.2, Math.min(7.1, wallHitY + 0.72)),
    z: Math.max(OBS.PROJ_WALL_Z - 1.35, Math.min(OBS.PROJ_WALL_Z + 1.35, chairZ + (chairZ - mainMirrorPos.z) * 0.16)),
  };
  // Crisp high contrast inside blinds 0.22..0.78; noticeably washed out when blinds > 0.82 (P1-03)
  const blindsContrast =
    blinds < 0.04
      ? 0
      : blinds <= 0.78
        ? 0.68 + 0.32 * (1 - Math.abs(blinds - 0.5) / 0.5)
        : Math.max(0.28, 0.68 - (blinds - 0.78) * 1.8);
  const wallDarkBoost = 0.48 + obs.wallProgress * 0.52;
  const chairProjOpacity = chairIlluminated
    ? Math.min(1, win1Intensity * blindsContrast * wallDarkBoost * Math.max(0.32, 1 - Math.abs(beamAtChairZ - chairZ) / 4.4))
    : 0;

  // Slide projection (EVERY inserted slide projects its own glyph cleanly in North half of carved frame!)
  const insertedSlideId = obs.projectorSlideId;
  const insertedSlide = insertedSlideId ? obs.slides[insertedSlideId] : null;
  const projZ = OBS.PROJECTOR.z;
  const projIlluminated =
    Boolean(insertedSlide) &&
    hitsProjZone &&
    Math.abs(beamAtChairZ - projZ) < 1.9 + blinds * 1.35 &&
    Math.abs(beamAtChairY - 5.3) < 1.9;

  const slideProjPos: Vec3 = {
    x: OBS.PROJ_WALL_X + 0.15,
    y: Math.max(5.2, Math.min(7.1, wallHitY + 0.72)),
    z: Math.max(OBS.PROJ_WALL_Z - 1.35, Math.min(OBS.PROJ_WALL_Z + 1.35, projZ + (projZ - mainMirrorPos.z) * 0.16)),
  };
  const slideProjOpacity = projIlluminated
    ? Math.min(1, win1Intensity * blindsContrast * wallDarkBoost * Math.max(0.32, 1 - Math.abs(beamAtChairZ - projZ) / 4.4))
    : 0;

  // Secondary Window 2 -> Small Mirror -> room (State A) OR wall-back duct (State B/C)
  // P0-00: Once counterweight triggers & wall deploys, evaluate strictly from FROZEN sealed angles!
  const wallDeployed = obs.wallProgress >= 0.88;
  const useSealed = obs.doorSequenceTriggered && wallDeployed;
  const effSmallYaw =
    useSealed && obs.sealedSmallMirrorYaw !== null && obs.sealedSmallMirrorYaw !== undefined
      ? obs.sealedSmallMirrorYaw
      : obs.smallMirrorYaw;
  const effSmallPitch =
    useSealed && obs.sealedSmallMirrorPitch !== null && obs.sealedSmallMirrorPitch !== undefined
      ? obs.sealedSmallMirrorPitch
      : obs.smallMirrorPitch;
  const smallMirrorState = isSmallMirrorTuned(obs, useSealed);
  const smallMirrorPos: Vec3 = { ...OBS.SMALL_MIRROR };
  const smallDir = mirrorDirFromAngles(effSmallYaw, effSmallPitch);

  let win2InteriorBeam = emptyBeam();
  if (!wallDeployed) {
    // State A: Window 2 is open and its Small Mirror shines visibly into the room
    const hit2 = raycastOpticsRoom(smallMirrorPos, smallDir);
    win2InteriorBeam = {
      active: true,
      start: smallMirrorPos,
      end: hit2.end,
      hitSurface: hit2.surface,
      hitNormal: hit2.normal,
      intensity: 0.78,
      width: 0.1,
    };
  }

  // State C: purely physical check — wall deployed & frozen Small Mirror aimed into wall-back duct
  const undergroundChannelActive = wallDeployed && smallMirrorState === "tuned";
  const poolGoldenPointActive = undergroundChannelActive;

  // Near-miss failure feedback (e.g. 15° off): weak skewed golden patch leaks beside floor slot
  const nearMissLeakVisible = wallDeployed && smallMirrorState === "near-miss";
  const yawErr = normalizeDeg180(effSmallYaw - 0);
  const pitchErr = effSmallPitch - -30;
  const nearMissLeakOffsetZ = Math.max(-1.0, Math.min(1.0, yawErr * 0.032));
  const nearMissLeakPos: Vec3 = {
    x: OBS.SLIDING_WALL_X - 0.55 - Math.max(-0.35, Math.min(0.45, pitchErr * 0.02)),
    y: OBS.OPT_FLOOR_Y + 0.04,
    z: OBS.WIN2_Z + nearMissLeakOffsetZ,
  };

  // Coupler live redirection experiment (works whether carried into beam OR placed on sunlit table!)
  const couplerPos: Vec3 | null =
    obs.couplerLocation === "hand" && playerHandPos
      ? playerHandPos
      : obs.couplerLocation === "placed"
        ? { x: obs.couplerPos[0], y: obs.couplerPos[1], z: obs.couplerPos[2] }
        : null;
  let couplerInBeam = false;
  let couplerBeam = emptyBeam();
  if (couplerPos) {
    const distMain = mainBeam.active ? pointToSegmentDist(couplerPos, mainBeam.start, mainBeam.end) : 99;
    const distWin2 = win2InteriorBeam.active
      ? pointToSegmentDist(couplerPos, win2InteriorBeam.start, win2InteriorBeam.end)
      : 99;
    if (distMain < 0.95 || distWin2 < 0.95) {
      couplerInBeam = true;
      const cRad = obs.couplerYaw * DEG2RAD;
      const cDir = normalize3({ x: -Math.sin(cRad), y: -0.18, z: -Math.cos(cRad) });
      const cHit = raycastOpticsRoom(couplerPos, cDir);
      couplerBeam = {
        active: true,
        start: couplerPos,
        end: cHit.end,
        hitSurface: cHit.surface,
        hitNormal: cHit.normal,
        intensity: 0.85,
        width: 0.07,
      };
    }
  }

  // Indoor ambient light level responds dynamically to blinds & sealed Window 2
  const win1Amb = blinds * 0.54;
  const win2Amb = wallDeployed ? 0.0 : 0.42;
  const indoorLightLevel = Math.max(0.18, Math.min(1.0, 0.16 + win1Amb + win2Amb));

  // Target surface curiosity reactions
  const deskInkRevealed = win1Active && mainHit.surface === "table";
  const muralLinesRevealed = win1Active && mainHit.surface === "mural";
  const ceilingChainsRevealed = win1Active && mainHit.surface === "ceiling";
  const holeShaftLit =
    (win1Active && mainHit.surface === "hole") || undergroundChannelActive;

  // Compound C01 alignment (pure geometry, ZERO solved flag!)
  const c01Aligned =
    isCompoundC01Formed(obs) &&
    chairProjOpacity > 0.35 &&
    slideProjOpacity > 0.35 &&
    Math.abs(obs.chairPos - CHAIR_PROJECTION_MARK) <= CHAIR_ALIGN_TOL;

  return {
    win1Intensity,
    win1Beam,
    mainBeam,
    deskInkRevealed,
    muralLinesRevealed,
    ceilingChainsRevealed,
    holeShaftLit,
    chairProjVisible: chairProjOpacity > 0.06,
    chairProjPos,
    chairProjOpacity,
    slideProjVisible: slideProjOpacity > 0.06,
    slideProjId: insertedSlideId,
    slideProjGlyphId: insertedSlide ? insertedSlide.glyphId : null,
    slideProjPos,
    slideProjRotation: insertedSlide ? insertedSlide.rotation : 0,
    slideProjFlipped: insertedSlide ? insertedSlide.flipped : false,
    slideProjOpacity,
    c01Aligned,
    indoorLightLevel,
    win2InteriorBeam,
    smallMirrorState,
    nearMissLeakVisible,
    nearMissLeakPos,
    nearMissLeakOffsetZ,
    undergroundChannelActive,
    poolGoldenPointActive,
    couplerBeam,
    couplerInBeam,
  };
}
