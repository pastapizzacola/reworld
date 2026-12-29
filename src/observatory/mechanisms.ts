// RE:WORLD v0.4.5-proto — Central Bronze Armillary, 7 Optics Lab Physical Interactables,
// Official 3:2 Mural with C01.svg Cartouche Overlay, Carryable Tools & Live Optical Visuals.

import * as THREE from "three";
import { OBSERVATORY_MURAL_DATA_URL } from "../assets/observatoryMural";
import { drawC01ExactCanvas, drawCanonicalBranchPath } from "../branchScript";
import type { Collider } from "../scene/architecture";
import type { TextureBundle } from "../textures";
import { OBS } from "./coords";
import type { BeamSegment, OpticalEvaluation } from "./optics";
import {
  CHAIR_TOWER_MARK,
  getChairRailZ,
  OBSERVATORY_SLIDE_IDS,
  type ObservatorySnapshot,
  type SlideId,
} from "./state";

export type ObservatoryInteractId =
  | "obs-armillary-outer"
  | "obs-armillary-locked"
  | "obs-armillary-lens"
  | "obs-west-door"
  | "obs-north-latch"
  | "obs-main-mirror"
  | "obs-chair"
  | "obs-blinds"
  | "obs-projector"
  | "obs-slide-print"
  | "obs-slide-sun"
  | "obs-slide-water"
  | "obs-slide-gate"
  | "obs-slide-mirror"
  | "obs-mural"
  | "obs-rubbing"
  | "obs-small-mirror"
  | "obs-hole-lid"
  | "obs-hand-mirror"
  | "obs-coupler";

export interface ObservatoryInteractable {
  id: ObservatoryInteractId;
  label: string;
  anchor: THREE.Vector3;
  maxDist: number;
  floorHint?: number; // optional elevation gate so +4m objects don't trigger from 0m
}

export interface ObservatoryMechanisms {
  items: ObservatoryInteractable[];
  occluderMeshes: THREE.Object3D[];
  updateVisuals(
    dt: number,
    elapsed: number,
    obs: ObservatorySnapshot,
    optics: OpticalEvaluation,
    playerHandWorldPos: THREE.Vector3,
    isGrabbingId: ObservatoryInteractId | null,
  ): void;
}

/** Exact yaw & pitch from seated Observation Chair at CHAIR_TOWER_MARK looking through dual rings to White Tower. */
export function getTowerSightlineAngles(): { yaw: number; pitch: number } {
  const eyeX = OBS.CHAIR_RAIL_X;
  const eyeY = OBS.OPT_FLOOR_Y + 1.28;
  const eyeZ = getChairRailZ(CHAIR_TOWER_MARK);
  const dx = OBS.WHITE_TOWER.x - eyeX;
  const dy = OBS.WHITE_TOWER_NOTCH_Y - eyeY;
  const dz = OBS.WHITE_TOWER.z - eyeZ;
  const horiz = Math.hypot(dx, dz) || 1;
  // Three.js camera forward with YXZ euler (yaw, pitch, 0) is (-sin(yaw)*cos(pitch), sin(pitch), -cos(yaw)*cos(pitch))
  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.atan2(dy, horiz);
  return { yaw, pitch };
}

function makeCanvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  draw(ctx);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function createBeamCylinder(color: string): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return mesh;
}

const UP_VEC = new THREE.Vector3(0, 1, 0);
const tmpStart = new THREE.Vector3();
const tmpEnd = new THREE.Vector3();
const tmpDir = new THREE.Vector3();

function updateBeamCylinder(mesh: THREE.Mesh, seg: BeamSegment, opacityMult = 0.24): void {
  if (!seg.active) {
    mesh.visible = false;
    return;
  }
  tmpStart.set(seg.start.x, seg.start.y, seg.start.z);
  tmpEnd.set(seg.end.x, seg.end.y, seg.end.z);
  tmpDir.subVectors(tmpEnd, tmpStart);
  const len = tmpDir.length();
  if (len < 0.05) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  mesh.position.copy(tmpStart).addScaledVector(tmpDir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP_VEC, tmpDir.normalize());
  mesh.scale.set(seg.width * 0.55, len, seg.width * 0.55);
  const mat = mesh.material as THREE.MeshBasicMaterial;
  mat.opacity = Math.max(0.02, Math.min(0.62, seg.intensity * opacityMult));
}

function buildMuralTexture(onReady: (tex: THREE.CanvasTexture) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 800;
  const ctx = c.getContext("2d")!;
  // Warm stone base while image decodes synchronously from embedded data URI
  ctx.fillStyle = "#173b49";
  ctx.fillRect(0, 0, 1200, 800);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, 0, 0, 1200, 800);
    // Exact canonical C01.svg overlay in bottom-center dark-teal cartouche
    // Measured pixel center: (0.4971, 0.9475), height ~ 0.0725
    drawC01ExactCanvas(ctx, 1200 * 0.4971, 800 * 0.9475, 78, "#efe1bd", {
      strokeWidth: 2.8,
      glowColor: "rgba(239,225,189,0.35)",
    });
    tex.needsUpdate = true;
    onReady(tex);
  };
  img.src = OBSERVATORY_MURAL_DATA_URL;
  return tex;
}

function createGlyphProjectionTexture(glyphId: string, color: string): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    g.addColorStop(0, "rgba(255,244,204,0.34)");
    g.addColorStop(0.75, "rgba(255,232,175,0.12)");
    g.addColorStop(1, "rgba(255,232,175,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    drawCanonicalBranchPath(ctx, glyphId, 128, 128, 168, color, {
      strokeWidth: 3.4,
      glowColor: "rgba(255,235,175,0.85)",
    });
  });
}

function createChairBackCutoutTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx) => {
    // Rich dark walnut wood backrest
    ctx.fillStyle = "#4c3525";
    ctx.fillRect(0, 0, 256, 256);
    // Subtle wood grain lines
    ctx.strokeStyle = "rgba(32,20,12,0.45)";
    ctx.lineWidth = 3;
    for (let x = 8; x < 256; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + Math.sin(x) * 4, 256);
      ctx.stroke();
    }
    // Carved bronze trim frame
    ctx.strokeStyle = "#9d7e4d";
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 228, 228);
    // Punch actual transparent hollow cutout in canonical G02 ("影") shape!
    ctx.globalCompositeOperation = "destination-out";
    drawCanonicalBranchPath(ctx, "G02", 128, 128, 166, "#000000", {
      strokeWidth: 4.5,
    });
    ctx.globalCompositeOperation = "source-over";
    // Subtle beveled gold edge around cutout
    drawCanonicalBranchPath(ctx, "G02", 128, 128, 166, "rgba(205,172,110,0.65)", {
      strokeWidth: 0.9,
    });
  });
}

export function buildObservatoryMechanisms(
  scene: THREE.Scene,
  tex: TextureBundle,
  colliders: Collider[],
): ObservatoryMechanisms {
  const root = new THREE.Group();
  scene.add(root);

  const items: ObservatoryInteractable[] = [];
  const occluderMeshes: THREE.Object3D[] = [];

  const bronzeMat = new THREE.MeshStandardMaterial({
    map: tex.bronze,
    color: "#c8a366",
    roughness: 0.42,
    metalness: 0.5,
  });
  const agedBronzeMat = new THREE.MeshStandardMaterial({
    color: "#8e754a",
    roughness: 0.5,
    metalness: 0.46,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: "#4e3626",
    roughness: 0.78,
  });
  const darkSlateMat = new THREE.MeshStandardMaterial({
    color: "#2b3540",
    roughness: 0.65,
    metalness: 0.16,
  });
  const ivoryMat = new THREE.MeshStandardMaterial({
    map: tex.limestone,
    color: "#dfd5c3",
    roughness: 0.85,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: "#d4e6eb",
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
  });
  const mirrorMat = new THREE.MeshStandardMaterial({
    color: "#d9ecf5",
    emissive: "#607d8c",
    emissiveIntensity: 0.28,
    roughness: 0.14,
    metalness: 0.45,
    side: THREE.DoubleSide,
  });
  const chainMat = new THREE.MeshStandardMaterial({
    color: "#42464a",
    roughness: 0.6,
    metalness: 0.7,
  });

  // =========================================================================
  // CENTRAL BRONZE ARMILLARY (Courtyard 0m: -28, 0, -46)
  // =========================================================================
  const armG = new THREE.Group();
  armG.position.set(OBS.CX, 0, OBS.CZ);
  root.add(armG);
  colliders.push({
    id: "obs-arm-base",
    minX: OBS.CX - 1.55,
    maxX: OBS.CX + 1.55,
    minZ: OBS.CZ - 1.55,
    maxZ: OBS.CZ + 1.55,
    minY: 0,
    maxY: 4.5,
    active: true,
  });

  // Carved octagonal plinth with 3 different-material dimmed stone slots
  const armPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.85, 1.05, 8), darkSlateMat);
  armPlinth.position.y = 0.525;
  armG.add(armPlinth);
  const slotColors = ["#8f754c", "#4b7b82", "#756a62"];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.14, 0.9),
      new THREE.MeshStandardMaterial({ color: slotColors[i], roughness: 0.5 }),
    );
    slot.position.set(Math.cos(a) * 1.48, 1.06, Math.sin(a) * 1.48);
    slot.rotation.y = -a + Math.PI / 2;
    armG.add(slot);
  }

  // Outer rotatable astronomical ring (grab & spin freely with 15° bronze detents!)
  const armOuter = new THREE.Group();
  armOuter.position.y = 3.55;
  armG.add(armOuter);
  const oRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.14, 10, 40), bronzeMat);
  armOuter.add(oRing1);
  const oRingNotch = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.34), ivoryMat);
  oRingNotch.position.set(2.35, 0, 0);
  armOuter.add(oRingNotch);

  // Locked middle & inner rings (jiggle & transmit tension when pushed!)
  const armLocked = new THREE.Group();
  armLocked.position.y = 3.55;
  armG.add(armLocked);
  const midRing = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.11, 8, 34), agedBronzeMat);
  midRing.rotation.set(0.55, 0.7, 0);
  armLocked.add(midRing);
  const inRing = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.09, 8, 28), agedBronzeMat);
  inRing.rotation.set(-0.4, 0.9, 0.3);
  armLocked.add(inRing);
  // Central sun/lens core
  const armLens = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 16, 12),
    new THREE.MeshStandardMaterial({ color: "#b6d8e0", roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.75 }),
  );
  armLocked.add(armLens);
  // Grounded bronze locking latch pin mounted solidly on the plinth rising to clamp middle ring
  const latchPin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.55, 0.28), darkSlateMat);
  latchPin.position.set(0, -1.75, 0.0);
  armLocked.add(latchPin);

  items.push(
    { id: "obs-armillary-outer", label: "抓推外層天文環", anchor: new THREE.Vector3(OBS.CX + 2.1, 2.2, OBS.CZ + 1.0), maxDist: 4.5, floorHint: 0 },
    { id: "obs-armillary-locked", label: "嘗試推動中內環", anchor: new THREE.Vector3(OBS.CX - 1.4, 2.3, OBS.CZ + 1.0), maxDist: 4.5, floorHint: 0 },
    { id: "obs-armillary-lens", label: "仰觀中央透鏡", anchor: new THREE.Vector3(OBS.CX, 2.1, OBS.CZ + 1.9), maxDist: 4.0, floorHint: 0 },
  );

  // =========================================================================
  // WEST MAIN DOOR (-14.8, 4..7.2, -46.0) & NORTH LATCH DOOR (-10.8, 8..10.8, -52.0)
  // =========================================================================
  const westDoorPivot = new THREE.Group();
  westDoorPivot.position.set(OBS.WEST_DOOR_X, OBS.OPT_FLOOR_Y, OBS.WEST_DOOR_Z - 1.2);
  root.add(westDoorPivot);
  const westDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 2.4), darkWoodMat);
  westDoorPanel.position.set(0, 1.6, 1.2);
  westDoorPanel.userData.obsInteractId = "obs-west-door";
  westDoorPivot.add(westDoorPanel);
  occluderMeshes.push(westDoorPanel);
  const westDoorBand = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 2.36), bronzeMat);
  westDoorBand.position.set(0, 1.5, 1.2);
  westDoorPivot.add(westDoorBand);
  const westDoorCollider: Collider = {
    id: "obs-west-door-col",
    minX: OBS.WEST_DOOR_X - 0.35,
    maxX: OBS.WEST_DOOR_X + 0.35,
    minZ: OBS.WEST_DOOR_Z - 1.25,
    maxZ: OBS.WEST_DOOR_Z + 1.25,
    minY: OBS.OPT_FLOOR_Y,
    maxY: OBS.OPT_FLOOR_Y + 3.2,
    active: true,
  };
  colliders.push(westDoorCollider);

  const northDoorPivot = new THREE.Group();
  northDoorPivot.position.set(OBS.NORTH_DOOR_X - 0.9, OBS.OPT_LOFT_Y, OBS.NORTH_DOOR_Z);
  root.add(northDoorPivot);
  const northDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.8, 0.24), darkWoodMat);
  northDoorPanel.position.set(0.9, 1.4, 0);
  northDoorPanel.userData.obsInteractId = "obs-north-latch";
  northDoorPivot.add(northDoorPanel);
  occluderMeshes.push(northDoorPanel);
  const northLatchBar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.14), bronzeMat);
  northLatchBar.position.set(0.9, 1.35, -0.2);
  northDoorPivot.add(northLatchBar);
  const northDoorCollider: Collider = {
    id: "obs-north-door-col",
    minX: OBS.NORTH_DOOR_X - 0.95,
    maxX: OBS.NORTH_DOOR_X + 0.95,
    minZ: OBS.NORTH_DOOR_Z - 0.3,
    maxZ: OBS.NORTH_DOOR_Z + 0.3,
    minY: OBS.OPT_LOFT_Y,
    maxY: OBS.OPT_LOFT_Y + 2.8,
    active: true,
  };
  colliders.push(northDoorCollider);

  items.push(
    { id: "obs-west-door", label: "推動西側正門", anchor: new THREE.Vector3(OBS.WEST_DOOR_X, 5.4, OBS.WEST_DOOR_Z), maxDist: 3.4, floorHint: 4 },
    { id: "obs-north-latch", label: "撥開北側門閂", anchor: new THREE.Vector3(OBS.NORTH_DOOR_X, 9.3, OBS.NORTH_DOOR_Z - 0.25), maxDist: 3.6, floorHint: 8 },
  );

  // =========================================================================
  // 01 MAIN BRONZE MIRROR (-7.6, 5.45, -44.6)
  // =========================================================================
  const mainMirrorBase = new THREE.Group();
  mainMirrorBase.position.set(OBS.MAIN_MIRROR.x, OBS.OPT_FLOOR_Y, OBS.MAIN_MIRROR.z);
  root.add(mainMirrorBase);
  colliders.push({
    id: "obs-main-mirror-col",
    minX: OBS.MAIN_MIRROR.x - 0.65,
    maxX: OBS.MAIN_MIRROR.x + 0.65,
    minZ: OBS.MAIN_MIRROR.z - 0.65,
    maxZ: OBS.MAIN_MIRROR.z + 0.65,
    minY: OBS.OPT_FLOOR_Y,
    maxY: OBS.OPT_FLOOR_Y + 2.5,
    active: true,
  });
  const mmPed = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.22, 16), darkSlateMat);
  mmPed.position.y = 0.11;
  mainMirrorBase.add(mmPed);
  const mmYaw = new THREE.Group();
  mmYaw.position.y = 0.22;
  mainMirrorBase.add(mmYaw);
  const mmForkL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.45, 0.14), bronzeMat);
  mmForkL.position.set(0, 0.72, -0.78);
  mmYaw.add(mmForkL);
  const mmForkR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.45, 0.14), bronzeMat);
  mmForkR.position.set(0, 0.72, 0.78);
  mmYaw.add(mmForkR);
  const mmPitch = new THREE.Group();
  mmPitch.position.set(0, 1.23, 0);
  mmYaw.add(mmPitch);
  const mmRim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.08, 10, 28), bronzeMat);
  mmRim.rotation.y = Math.PI / 2;
  mmPitch.add(mmRim);
  const mmGlass = new THREE.Mesh(new THREE.CircleGeometry(0.73, 28), mirrorMat);
  mmGlass.rotation.y = -Math.PI / 2; // Mirror normal faces West (-X)
  mmPitch.add(mmGlass);
  const mmBack = new THREE.Mesh(new THREE.CircleGeometry(0.73, 24), agedBronzeMat);
  mmBack.rotation.y = Math.PI / 2;
  mmBack.position.x = 0.04;
  mmPitch.add(mmBack);

  items.push({
    id: "obs-main-mirror",
    label: "抓住大型青銅反射鏡",
    anchor: new THREE.Vector3(OBS.MAIN_MIRROR.x, OBS.MAIN_MIRROR.y, OBS.MAIN_MIRROR.z),
    maxDist: 3.4,
    floorHint: 4,
  });

  // =========================================================================
  // 02 HOLLOW OBSERVATION CHAIR (x = -10.8, slides along z = -42.6..-48.8)
  // =========================================================================
  const chairG = new THREE.Group();
  chairG.position.set(OBS.CHAIR_RAIL_X, OBS.OPT_FLOOR_Y, getChairRailZ(0.14));
  root.add(chairG);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.1, 0.78), darkWoodMat);
  seat.position.y = 0.48;
  chairG.add(seat);
  // Legs & rail runner shoes
  for (const [lx, lz] of [[-0.3, -0.34], [0.3, -0.34], [-0.3, 0.34], [0.3, 0.34]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.08), darkWoodMat);
    leg.position.set(lx, 0.24, lz);
    chairG.add(leg);
  }
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.08), bronzeMat);
  armL.position.set(-0.04, 0.74, -0.35);
  chairG.add(armL);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.08), bronzeMat);
  armR.position.set(-0.04, 0.74, 0.35);
  chairG.add(armR);
  // High backrest with ACTUAL transparent G02 ("影") cutout!
  const chairBackTex = createChairBackCutoutTexture();
  const backMat = new THREE.MeshStandardMaterial({
    map: chairBackTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.72,
  });
  const backPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.05), backMat);
  backPlate.position.set(0.34, 1.15, 0);
  backPlate.rotation.y = Math.PI / 2;
  chairG.add(backPlate);

  // Dual concentric bronze sighting rings mathematically aligned along the exact 3D ray
  // from seated Observation Chair (CHAIR_TOWER_MARK) to the White Tower glowing notch! (P1-02)
  const towerEye = new THREE.Vector3(OBS.CHAIR_RAIL_X, OBS.OPT_FLOOR_Y + 1.28, getChairRailZ(CHAIR_TOWER_MARK));
  const towerTarget = new THREE.Vector3(OBS.WHITE_TOWER.x, OBS.WHITE_TOWER_NOTCH_Y, OBS.WHITE_TOWER.z);
  const towerDir = towerTarget.clone().sub(towerEye).normalize();

  const ring1Pos = towerEye.clone().addScaledVector(towerDir, 2.5);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 8, 24), bronzeMat);
  ring1.position.copy(ring1Pos);
  ring1.lookAt(towerTarget);
  root.add(ring1);
  // Slender bronze suspension rod from ceiling beam down to ring1
  const r1RodH = Math.max(0.4, OBS.OPT_ROOF_Y - 0.4 - (ring1Pos.y + 0.24));
  const r1Rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, r1RodH, 6), agedBronzeMat);
  r1Rod.position.set(ring1Pos.x, ring1Pos.y + 0.24 + r1RodH / 2, ring1Pos.z);
  root.add(r1Rod);

  const ring2Pos = towerEye.clone().addScaledVector(towerDir, 5.2);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 8, 24), bronzeMat);
  ring2.position.copy(ring2Pos);
  ring2.lookAt(towerTarget);
  root.add(ring2);
  const r2RodH = Math.max(0.4, OBS.OPT_ROOF_Y - 0.4 - (ring2Pos.y + 0.36));
  const r2Rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, r2RodH, 6), agedBronzeMat);
  r2Rod.position.set(ring2Pos.x, ring2Pos.y + 0.36 + r2RodH / 2, ring2Pos.z);
  root.add(r2Rod);

  items.push({
    id: "obs-chair",
    label: "推拉或坐上觀測椅",
    anchor: new THREE.Vector3(OBS.CHAIR_RAIL_X, 5.15, getChairRailZ(0.14)),
    maxDist: 3.4,
    floorHint: 4,
  });

  // =========================================================================
  // 03 WOODEN VENETIAN BLINDS (Window 1: x=-4.8, y=5.4..8.4, z=-43.2)
  // =========================================================================
  const blindsSlats: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 2.55), darkWoodMat);
    slat.position.set(OBS.OPT_MAX_X - 0.26, OBS.WIN_Y_MIN + 0.2 + i * 0.28, OBS.WIN1_Z);
    root.add(slat);
    blindsSlats.push(slat);
  }
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.6, 6), ivoryMat);
  cord.position.set(OBS.OPT_MAX_X - 0.42, 6.0, OBS.WIN1_Z + 1.25);
  root.add(cord);
  const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.22), bronzeMat);
  cleat.position.set(OBS.OPT_MAX_X - 0.36, 5.15, OBS.WIN1_Z + 1.25);
  root.add(cleat);

  items.push({
    id: "obs-blinds",
    label: "拉動木製百葉窗繩索",
    anchor: new THREE.Vector3(OBS.OPT_MAX_X - 0.45, 5.65, OBS.WIN1_Z + 1.15),
    maxDist: 3.5,
    floorHint: 4,
  });

  // =========================================================================
  // 04 ANCIENT PROJECTOR FRAME & 5 TRANSLUCENT BRANCH SCRIPT SLIDES
  // =========================================================================
  const projG = new THREE.Group();
  projG.position.set(OBS.PROJECTOR.x, OBS.OPT_FLOOR_Y, OBS.PROJECTOR.z);
  root.add(projG);
  const projStand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.34, 1.05, 10), bronzeMat);
  projStand.position.y = 0.525;
  projG.add(projStand);
  // Dual upright slot frame + glass condenser lens
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.08), bronzeMat);
  frameL.position.set(0, 1.25, -0.36);
  projG.add(frameL);
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.08), bronzeMat);
  frameR.position.set(0, 1.25, 0.36);
  projG.add(frameR);
  const lensRim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 20), bronzeMat);
  lensRim.rotation.y = Math.PI / 2;
  lensRim.position.set(-0.22, 1.25, 0);
  projG.add(lensRim);
  const lensDisc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), glassMat);
  lensDisc.rotation.y = Math.PI / 2;
  lensDisc.position.set(-0.22, 1.25, 0);
  projG.add(lensDisc);

  items.push({
    id: "obs-projector",
    label: "檢視古代投影架插槽",
    anchor: new THREE.Vector3(OBS.PROJECTOR.x, 5.25, OBS.PROJECTOR.z),
    maxDist: 3.0,
    floorHint: 4,
  });

  const slideMeshes = {} as Record<SlideId, THREE.Group>;
  const slideGlyphCodes: Record<SlideId, string> = {
    print: "G06",
    sun: "G01",
    water: "G04",
    gate: "G05",
    mirror: "G08",
  };
  for (const sid of OBSERVATORY_SLIDE_IDS) {
    const sg = new THREE.Group();
    const gTex = makeCanvasTexture(128, 128, (ctx) => {
      ctx.fillStyle = "rgba(210,232,238,0.34)";
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = "#8a7046";
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 120, 120);
      drawCanonicalBranchPath(ctx, slideGlyphCodes[sid], 64, 64, 82, "#1c333d", {
        strokeWidth: 3.4,
      });
    });
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      new THREE.MeshStandardMaterial({
        map: gTex,
        transparent: true,
        side: THREE.DoubleSide,
        roughness: 0.2,
      }),
    );
    sg.add(plate);
    root.add(sg);
    slideMeshes[sid] = sg;
    items.push({
      id: `obs-slide-${sid}` as ObservatoryInteractId,
      label: `拿起${sid === "print" ? "刻片（紋・六）" : sid === "sun" ? "刻片（紋・一）" : sid === "water" ? "刻片（紋・四）" : sid === "gate" ? "刻片（紋・五）" : "刻片（紋・八）"}`,
      anchor: new THREE.Vector3(-9.0, 4.92, -41.4),
      maxDist: 3.0,
      floorHint: 4,
    });
  }

  // =========================================================================
  // 05 LINKED PROJECTION PANEL, CARVED FRAME, OFFICIAL 3:2 MURAL & RUBBING (P0-03, P1-03)
  // Flush on solid West Wall (z = -45.2, completely clear of West Door at z = -49.0!)
  // =========================================================================
  const projWallMat = new THREE.MeshStandardMaterial({
    color: "#171e26",
    roughness: 0.94,
    metalness: 0.05,
  });
  const projWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.6, 3.3), projWallMat);
  projWall.position.set(OBS.PROJ_WALL_X, 7.45, OBS.PROJ_WALL_Z);
  root.add(projWall);
  occluderMeshes.push(projWall);
  // Real solid collider for Projection Panel so player can never clip through it (P0-03)
  colliders.push({
    id: "obs-proj-wall-col",
    minX: OBS.PROJ_WALL_X - 0.3,
    maxX: OBS.PROJ_WALL_X + 0.14,
    minZ: OBS.PROJ_WALL_Z - 1.65,
    maxZ: OBS.PROJ_WALL_Z + 1.65,
    minY: OBS.OPT_FLOOR_Y,
    maxY: OBS.OPT_FLOOR_Y + 4.4,
    active: true,
  });
  // Visible iron chains & ceiling pulleys linking Projection Panel to the same counterweight shaft!
  const projChainN = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 3.6, 6), chainMat);
  projChainN.position.set(OBS.PROJ_WALL_X + 0.02, 9.5, OBS.PROJ_WALL_Z - 1.25);
  root.add(projChainN);
  const projChainS = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 3.6, 6), chainMat);
  projChainS.position.set(OBS.PROJ_WALL_X + 0.02, 9.5, OBS.PROJ_WALL_Z + 1.25);
  root.add(projChainS);
  const projPulley = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12), bronzeMat);
  projPulley.rotation.x = Math.PI / 2;
  projPulley.position.set(OBS.PROJ_WALL_X + 0.06, 11.1, OBS.PROJ_WALL_Z);
  root.add(projPulley);

  // Carved ancient double-frame molding (glows softly ivory-gold when C01 aligns — NO text!)
  const carvedFrameMat = new THREE.MeshStandardMaterial({
    color: "#8c7754",
    emissive: "#d1aa58",
    emissiveIntensity: 0,
    roughness: 0.6,
  });
  const addFrameBar = (h: number, d: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, d), carvedFrameMat);
    m.position.set(OBS.PROJ_WALL_X + 0.12, y, z);
    root.add(m);
  };
  addFrameBar(0.1, 2.9, 7.25, OBS.PROJ_WALL_Z);
  addFrameBar(0.1, 2.9, 4.95, OBS.PROJ_WALL_Z);
  addFrameBar(2.4, 0.1, 6.1, OBS.PROJ_WALL_Z + 1.45);
  addFrameBar(2.4, 0.1, 6.1, OBS.PROJ_WALL_Z - 1.45);
  addFrameBar(2.3, 0.05, 6.1, OBS.PROJ_WALL_Z); // subtle center divider tick

  // Live projected glyph planes on the dark projection wall (facing East +X)
  const chairProjTex = createGlyphProjectionTexture("G02", "#fff1c2");
  const chairProjPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({
      map: chairProjTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  chairProjPlane.rotation.y = Math.PI / 2;
  root.add(chairProjPlane);

  const slideProjTextures: Record<string, THREE.CanvasTexture> = {
    G06: createGlyphProjectionTexture("G06", "#ffeaa6"),
    G01: createGlyphProjectionTexture("G01", "#ffeaa6"),
    G04: createGlyphProjectionTexture("G04", "#ffeaa6"),
    G05: createGlyphProjectionTexture("G05", "#ffeaa6"),
    G08: createGlyphProjectionTexture("G08", "#ffeaa6"),
  };
  const slideProjPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({
      map: slideProjTextures.G06,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  slideProjPlane.rotation.y = Math.PI / 2;
  root.add(slideProjPlane);

  // Official 3:2 Group Portrait Mural (3.6m × 2.4m in shallow stone recess, zero cropping!)
  const muralMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.78,
    metalness: 0.02,
    emissive: "#ffe4b0",
    emissiveIntensity: 0.04,
  });
  muralMat.map = buildMuralTexture((t) => {
    muralMat.map = t;
    muralMat.needsUpdate = true;
  });
  // Shallow stone recess border
  const muralFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.66, 3.86), ivoryMat);
  muralFrame.position.set(OBS.MURAL_POS.x - 0.04, OBS.MURAL_POS.y, OBS.MURAL_POS.z);
  root.add(muralFrame);
  const muralPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), muralMat);
  muralPlane.position.set(OBS.MURAL_POS.x + 0.05, OBS.MURAL_POS.y, OBS.MURAL_POS.z);
  muralPlane.rotation.y = Math.PI / 2;
  root.add(muralPlane);

  // Portable low-saturation rubbing on Study Table (C01.svg worn parchment)
  const rubbingTex = makeCanvasTexture(256, 160, (ctx) => {
    ctx.fillStyle = "#cfc6b1";
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = "rgba(80,72,58,0.45)";
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 236, 140);
    drawC01ExactCanvas(ctx, 128, 80, 150, "#4e493d", { strokeWidth: 2.6 });
  });
  const rubbingMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.26),
    new THREE.MeshStandardMaterial({ map: rubbingTex, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  rubbingMesh.rotation.x = -Math.PI / 2;
  rubbingMesh.position.set(OBS.TABLE_POS.x + 1.05, 4.92, OBS.TABLE_POS.z + 0.25);
  root.add(rubbingMesh);

  items.push(
    { id: "obs-mural", label: "近觀壁畫《觀測者的合影》", anchor: new THREE.Vector3(OBS.MURAL_POS.x + 0.2, OBS.MURAL_POS.y, OBS.MURAL_POS.z), maxDist: 4.6, floorHint: 4 },
    { id: "obs-rubbing", label: "拿起臨摹拓本", anchor: new THREE.Vector3(OBS.TABLE_POS.x + 1.05, 4.95, OBS.TABLE_POS.z + 0.25), maxDist: 2.8, floorHint: 4 },
  );

  // =========================================================================
  // 06 WINDOW 2 SMALL MIRROR, SLIDING STONE WALL, CHAINS & COUNTERWEIGHT
  // =========================================================================
  const smallMirrorG = new THREE.Group();
  smallMirrorG.position.set(OBS.SMALL_MIRROR.x, OBS.SMALL_MIRROR.y, OBS.SMALL_MIRROR.z);
  root.add(smallMirrorG);
  const smBracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.65), agedBronzeMat);
  smBracket.position.set(0.2, -0.45, 0);
  smallMirrorG.add(smBracket);
  // Grounded vertical bronze stem + base foot resting solidly on Window 2 sill (y = 5.4, local y = -1.35)
  const smStem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 1.35, 8), bronzeMat);
  smStem.position.set(0.2, -0.68, 0);
  smallMirrorG.add(smStem);
  const smFoot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.56), darkSlateMat);
  smFoot.position.set(0.2, -1.32, 0);
  smallMirrorG.add(smFoot);
  const smPitch = new THREE.Group();
  smallMirrorG.add(smPitch);
  const smRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 8, 22), bronzeMat);
  smRim.rotation.y = Math.PI / 2;
  smPitch.add(smRim);
  const smFace = new THREE.Mesh(new THREE.CircleGeometry(0.34, 22), mirrorMat);
  smFace.rotation.y = -Math.PI / 2;
  smPitch.add(smFace);
  // Notched alignment mark matching Bronze Coupler shape!
  const smNotch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.09), ivoryMat);
  smNotch.position.set(-0.08, -0.58, 0);
  smallMirrorG.add(smNotch);

  // Sliding East Stone Slab (State A: retracted north at z=-51.2 -> State B/C: seals Window 2 at z=-48.2!)
  const eastSlideWall = new THREE.Mesh(new THREE.BoxGeometry(0.38, 4.4, 3.0), darkSlateMat);
  eastSlideWall.position.set(OBS.SLIDING_WALL_X, 6.2, -51.2);
  root.add(eastSlideWall);
  occluderMeshes.push(eastSlideWall);
  const eastSlideCollider: Collider = {
    id: "obs-east-slide-wall-col",
    minX: OBS.SLIDING_WALL_X - 0.22,
    maxX: OBS.SLIDING_WALL_X + 0.22,
    minZ: -52.7,
    maxZ: -49.7,
    minY: OBS.OPT_FLOOR_Y,
    maxY: OBS.OPT_FLOOR_Y + 4.5,
    active: true,
  };
  colliders.push(eastSlideCollider);

  // North Maintenance Alcove sliding barrier (State A: blocks +4m alcove -> State B/C: retracts cleanly into floor, never blocking White Tower clerestory! P1-02)
  const alcoveDoorWall = new THREE.Mesh(new THREE.BoxGeometry(1.75, 3.0, 0.24), darkSlateMat);
  alcoveDoorWall.position.set(OBS.ALCOVE_CENTER.x, 5.5, -50.8);
  root.add(alcoveDoorWall);
  occluderMeshes.push(alcoveDoorWall);
  const alcoveCollider: Collider = {
    id: "obs-alcove-door-col",
    minX: OBS.ALCOVE_CENTER.x - 0.9,
    maxX: OBS.ALCOVE_CENTER.x + 0.9,
    minZ: -50.96,
    maxZ: -50.64,
    minY: 4.0,
    maxY: 7.4,
    active: true,
  };
  colliders.push(alcoveCollider);

  // Overhead heavy iron chains, ceiling pulleys & bronze counterweight in safe NE well (-5.35, y, -51.6)
  const cwWell = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 12), darkSlateMat);
  cwWell.position.set(-5.35, OBS.OPT_FLOOR_Y + 0.16, -51.6);
  root.add(cwWell);
  const counterweight = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 1.35, 10), agedBronzeMat);
  counterweight.position.set(-5.35, 9.6, -51.6);
  root.add(counterweight);
  const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 12), bronzeMat);
  pulley.rotation.z = Math.PI / 2;
  pulley.position.set(-5.35, 11.1, -51.6);
  root.add(pulley);
  const chainV = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.0, 6), chainMat);
  chainV.position.set(-5.35, 10.2, -51.6);
  root.add(chainV);
  // Horizontal drive chain visibly coupling counterweight across ceiling to both West Door & West Projection Panel!
  const chainH = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 9.1, 6), chainMat);
  chainH.rotation.z = Math.PI / 2;
  chainH.position.set(-9.9, 11.1, -48.5);
  root.add(chainH);
  const chainWestLink = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 3.6, 6), chainMat);
  chainWestLink.rotation.x = Math.PI / 2;
  chainWestLink.position.set(OBS.PROJ_WALL_X + 0.06, 11.1, -46.8);
  root.add(chainWestLink);

  items.push({
    id: "obs-small-mirror",
    label: "調整窗內小型導光鏡",
    anchor: new THREE.Vector3(OBS.SMALL_MIRROR.x - 0.1, OBS.SMALL_MIRROR.y, OBS.SMALL_MIRROR.z),
    maxDist: 3.6,
    floorHint: 4,
  });

  // =========================================================================
  // 07 FLOOR OBSERVATION HOLE & LID (-8.6, 4.0, -46.0)
  // =========================================================================
  const holeRim = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.1, 8, 20), bronzeMat);
  holeRim.rotation.x = Math.PI / 2;
  holeRim.position.set(OBS.HOLE_POS.x, OBS.OPT_FLOOR_Y + 0.04, OBS.HOLE_POS.z);
  root.add(holeRim);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(OBS.HOLE_POS.x - 0.8, OBS.OPT_FLOOR_Y + 0.06, OBS.HOLE_POS.z);
  root.add(lidPivot);
  const lidDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.08, 18), darkWoodMat);
  lidDisc.position.set(0.8, 0, 0);
  lidPivot.add(lidDisc);
  const lidHandle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 12, Math.PI), bronzeMat);
  lidHandle.position.set(1.25, 0.06, 0);
  lidPivot.add(lidHandle);

  // Invisible center safety collar prevents falling into open 16m shaft while allowing player to walk right up to rim & look straight down (P0-08)
  const holeFallCollider: Collider = {
    id: "obs-hole-safety-col",
    minX: OBS.HOLE_POS.x - 0.44,
    maxX: OBS.HOLE_POS.x + 0.44,
    minZ: OBS.HOLE_POS.z - 0.44,
    maxZ: OBS.HOLE_POS.z + 0.44,
    minY: OBS.OPT_FLOOR_Y - 0.4,
    maxY: OBS.OPT_FLOOR_Y + 1.6,
    active: false,
  };
  colliders.push(holeFallCollider);

  items.push({
    id: "obs-hole-lid",
    label: "掀開地板觀測蓋板",
    anchor: new THREE.Vector3(OBS.HOLE_POS.x, OBS.OPT_FLOOR_Y + 0.3, OBS.HOLE_POS.z),
    maxDist: 3.2,
    floorHint: 4,
  });

  // =========================================================================
  // CARRYABLE TOOLS: Handheld Mirror & Bronze Coupler
  // =========================================================================
  const handMirrorMesh = new THREE.Group();
  const hmRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 16), bronzeMat);
  handMirrorMesh.add(hmRim);
  const hmFace = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), mirrorMat);
  handMirrorMesh.add(hmFace);
  const hmGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.24, 6), darkWoodMat);
  hmGrip.position.y = -0.28;
  handMirrorMesh.add(hmGrip);
  root.add(handMirrorMesh);

  const couplerMesh = new THREE.Group();
  const cpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 8), bronzeMat);
  couplerMesh.add(cpBody);
  // Notched groove matching Window 2 Small Mirror mark!
  const cpNotch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), ivoryMat);
  cpNotch.position.set(0, 0, -0.16);
  couplerMesh.add(cpNotch);
  const cpLens = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), mirrorMat);
  cpLens.rotation.x = -Math.PI / 4;
  cpLens.position.set(0, 0.18, 0);
  couplerMesh.add(cpLens);
  root.add(couplerMesh);

  items.push(
    { id: "obs-hand-mirror", label: "拿起手持鏡", anchor: new THREE.Vector3(-10.1, 4.92, -41.7), maxDist: 2.8, floorHint: 4 },
    { id: "obs-coupler", label: "拿起青銅導光接頭", anchor: new THREE.Vector3(OBS.ALCOVE_CENTER.x, 4.92, OBS.ALCOVE_CENTER.z), maxDist: 3.0, floorHint: 4 },
  );

  // =========================================================================
  // REAL-TIME OPTICAL BEAMS & SURFACE REACTION DECALS
  // =========================================================================
  const win1BeamMesh = createBeamCylinder("#fff0be");
  const mainBeamMesh = createBeamCylinder("#ffecad");
  const win2BeamMesh = createBeamCylinder("#ffebc0");
  const couplerBeamMesh = createBeamCylinder("#ffe39a");
  root.add(win1BeamMesh, mainBeamMesh, win2BeamMesh, couplerBeamMesh);

  // Moving light spot decal on Main Mirror hit point
  const spotDecal = new THREE.Mesh(
    new THREE.CircleGeometry(0.58, 20),
    new THREE.MeshBasicMaterial({
      color: "#fff1c4",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  root.add(spotDecal);

  // Secondary spot decal for State A Window 2 Small Mirror
  const spot2Decal = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 16),
    new THREE.MeshBasicMaterial({
      color: "#ffe8a6",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  root.add(spot2Decal);

  // State C golden base slit streak running from sealed wall-back duct to floor observation hole
  const floorSlotGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.2),
    new THREE.MeshBasicMaterial({
      color: "#ffd97d",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  floorSlotGlow.rotation.x = -Math.PI / 2;
  floorSlotGlow.position.set(-7.35, OBS.OPT_FLOOR_Y + 0.045, OBS.WIN2_Z);
  root.add(floorSlotGlow);

  // Near-miss skewed weak light leak beside floor slot (15° off feedback!)
  const nearMissDecal = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 16),
    new THREE.MeshBasicMaterial({
      color: "#ffc86b",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  nearMissDecal.rotation.x = -Math.PI / 2;
  root.add(nearMissDecal);

  // Faded ink notes on study table (brighten clearly when Main Mirror hits table!)
  const deskInk = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.36),
    new THREE.MeshBasicMaterial({
      map: makeCanvasTexture(128, 96, (ctx) => {
        ctx.clearRect(0, 0, 128, 96);
        drawCanonicalBranchPath(ctx, "G02", 42, 48, 42, "#594833", { strokeWidth: 2.5 });
        drawCanonicalBranchPath(ctx, "G06", 86, 48, 42, "#594833", { strokeWidth: 2.5 });
      }),
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }),
  );
  deskInk.rotation.x = -Math.PI / 2;
  deskInk.position.set(OBS.TABLE_POS.x + 0.55, 4.922, OBS.TABLE_POS.z + 0.2);
  root.add(deskInk);

  const findItem = (id: ObservatoryInteractId) => items.find((i) => i.id === id);

  return {
    items,
    occluderMeshes,
    updateVisuals(dt, elapsed, obs, optics, playerHandWorldPos) {
      // 1. Central Armillary rings + lock shudder feedback
      armOuter.rotation.z = THREE.MathUtils.degToRad(obs.armillaryOuterAngle);
      const jitter = obs.armillaryLockImpulse > 0.01 ? Math.sin(elapsed * 48) * 0.045 * obs.armillaryLockImpulse : 0;
      armLocked.rotation.y = jitter;
      armLocked.rotation.z = jitter * 0.6;

      // 2. Doors & Colliders
      westDoorPivot.rotation.y = -obs.westDoorOpen * (Math.PI * 0.56);
      westDoorCollider.active = obs.westDoorOpen < 0.45;
      northDoorPivot.rotation.y = obs.northDoorOpen * (Math.PI * 0.58);
      northDoorCollider.active = obs.northDoorOpen < 0.45;
      northLatchBar.position.x = obs.northLatchUnlocked ? 1.35 : 0.9;

      // 3. Sliding Stone Wall, Linked Projection Panel, Alcove Barrier, Counterweight & Chains!
      const wp = obs.wallProgress;
      const slideZ = THREE.MathUtils.lerp(-51.2, OBS.WIN2_Z, wp);
      eastSlideWall.position.z = slideZ;
      eastSlideCollider.minZ = slideZ - 1.5;
      eastSlideCollider.maxZ = slideZ + 1.5;
      // Linked dark matte projection panel descends cleanly into carved frame on chains as counterweight drops!
      projWall.position.y = THREE.MathUtils.lerp(7.45, 6.0, wp);
      projChainN.scale.y = THREE.MathUtils.lerp(0.65, 1.35, wp);
      projChainS.scale.y = THREE.MathUtils.lerp(0.65, 1.35, wp);
      projPulley.rotation.z = wp * Math.PI * 3;
      alcoveDoorWall.position.x = OBS.ALCOVE_CENTER.x;
      alcoveDoorWall.position.y = THREE.MathUtils.lerp(5.5, 2.2, wp);
      alcoveCollider.active = wp < 0.55;
      counterweight.position.y = THREE.MathUtils.lerp(9.6, 5.1, wp);
      chainV.scale.y = THREE.MathUtils.lerp(0.6, 2.1, wp);
      chainV.position.y = THREE.MathUtils.lerp(10.4, 8.2, wp);
      pulley.rotation.x = wp * Math.PI * 4;

      // 4. Main Bronze Mirror
      mmYaw.rotation.y = THREE.MathUtils.degToRad(obs.mainMirrorYaw);
      mmPitch.rotation.z = THREE.MathUtils.degToRad(-obs.mainMirrorPitch);

      // 5. Small Guide Mirror (Window 2)
      smallMirrorG.rotation.y = THREE.MathUtils.degToRad(obs.smallMirrorYaw);
      smPitch.rotation.z = THREE.MathUtils.degToRad(-obs.smallMirrorPitch);

      // 6. Observation Chair on Rail
      const chairZ = getChairRailZ(obs.chairPos);
      chairG.position.z = chairZ;
      const chairItem = findItem("obs-chair");
      if (chairItem) chairItem.anchor.set(OBS.CHAIR_RAIL_X, 5.15, chairZ);

      // 7. Wooden Blinds Slats & Cord
      for (let i = 0; i < blindsSlats.length; i++) {
        const s = blindsSlats[i];
        s.rotation.z = (1 - obs.blindsOpen) * 0.92;
        s.position.y = OBS.WIN_Y_MIN + 0.2 + i * 0.28 + obs.blindsOpen * (OBS.WIN_Y_MAX - OBS.WIN_Y_MIN - 0.55 - i * 0.24);
      }
      cord.scale.y = 0.65 + (1 - obs.blindsOpen) * 0.5;

      // 8. Glass Slides (on table, in projector, pocket, or placed safely)
      for (const sid of OBSERVATORY_SLIDE_IDS) {
        const st = obs.slides[sid];
        const sg = slideMeshes[sid];
        const it = findItem(`obs-slide-${sid}` as ObservatoryInteractId);
        if (st.location === "pocket") {
          sg.visible = false;
          if (it) it.anchor.set(0, -99, 0);
        } else if (st.location === "projector") {
          sg.visible = true;
          sg.position.set(OBS.PROJECTOR.x, OBS.PROJECTOR.y + 0.1, OBS.PROJECTOR.z);
          sg.rotation.set(st.rotation * (Math.PI / 2), Math.PI / 2, 0);
          sg.scale.set(st.flipped ? -1 : 1, 1, 1);
          // Hide individual slide pickup anchor while seated inside projector so pressing E opens projector slot controls!
          if (it) it.anchor.set(0, -99, 0);
        } else {
          sg.visible = true;
          sg.position.set(st.px, st.py + 0.04, st.pz);
          sg.rotation.set(-Math.PI / 2, 0, st.rotation * (Math.PI / 2));
          sg.scale.set(st.flipped ? -1 : 1, 1, 1);
          if (it) it.anchor.set(st.px, st.py + 0.08, st.pz);
        }
      }

      // 9. Portable Rubbing
      rubbingMesh.visible = !obs.rubbingTaken;
      const rubItem = findItem("obs-rubbing");
      if (rubItem) rubItem.anchor.set(obs.rubbingTaken ? 0 : OBS.TABLE_POS.x + 1.05, obs.rubbingTaken ? -99 : 4.95, OBS.TABLE_POS.z + 0.25);

      // 10. Floor Observation Hole Lid + invisible fall-prevention collar
      lidPivot.rotation.z = obs.holeLidOpen * (Math.PI * 0.62);
      holeFallCollider.active = obs.holeLidOpen > 0.35;

      // 11. Handheld Mirror & Bronze Coupler
      const hmItem = findItem("obs-hand-mirror");
      if (obs.handMirrorLocation === "hand") {
        handMirrorMesh.visible = true;
        handMirrorMesh.position.copy(playerHandWorldPos);
        handMirrorMesh.rotation.set(0.2, 0.3, 0);
        if (hmItem) hmItem.anchor.set(0, -99, 0);
      } else if (obs.handMirrorLocation === "periscope") {
        handMirrorMesh.visible = true;
        handMirrorMesh.position.set(OBS.HOLE_POS.x + 0.45, OBS.OPT_FLOOR_Y + 0.65, OBS.HOLE_POS.z);
        handMirrorMesh.rotation.set(Math.PI / 4, Math.PI / 2, 0);
        if (hmItem) hmItem.anchor.set(OBS.HOLE_POS.x + 0.45, OBS.OPT_FLOOR_Y + 0.65, OBS.HOLE_POS.z);
      } else {
        handMirrorMesh.visible = true;
        handMirrorMesh.position.set(obs.handMirrorPos[0], obs.handMirrorPos[1], obs.handMirrorPos[2]);
        handMirrorMesh.rotation.set(-Math.PI / 2, 0, 0.4);
        if (hmItem) hmItem.anchor.set(obs.handMirrorPos[0], obs.handMirrorPos[1] + 0.1, obs.handMirrorPos[2]);
      }

      const cpItem = findItem("obs-coupler");
      if (obs.couplerLocation === "hand") {
        couplerMesh.visible = true;
        couplerMesh.position.copy(playerHandWorldPos);
        couplerMesh.rotation.set(0, THREE.MathUtils.degToRad(obs.couplerYaw), 0);
        if (cpItem) cpItem.anchor.set(0, -99, 0);
      } else {
        couplerMesh.visible = wp >= 0.45 || obs.couplerLocation === "placed";
        couplerMesh.position.set(obs.couplerPos[0], obs.couplerPos[1] + 0.12, obs.couplerPos[2]);
        couplerMesh.rotation.set(0, THREE.MathUtils.degToRad(obs.couplerYaw), 0);
        if (cpItem) {
          cpItem.anchor.set(
            couplerMesh.visible ? obs.couplerPos[0] : 0,
            couplerMesh.visible ? obs.couplerPos[1] + 0.2 : -99,
            obs.couplerPos[2],
          );
        }
      }

      // 12. Real-time Optical Beams & Spot Decals
      updateBeamCylinder(win1BeamMesh, optics.win1Beam, 0.22);
      updateBeamCylinder(mainBeamMesh, optics.mainBeam, 0.24);
      updateBeamCylinder(win2BeamMesh, optics.win2InteriorBeam, 0.18);
      updateBeamCylinder(couplerBeamMesh, optics.couplerBeam, 0.3);

      const s1Mat = spotDecal.material as THREE.MeshBasicMaterial;
      if (optics.mainBeam.active) {
        spotDecal.visible = true;
        spotDecal.position.set(
          optics.mainBeam.end.x + optics.mainBeam.hitNormal.x * 0.04,
          optics.mainBeam.end.y + optics.mainBeam.hitNormal.y * 0.04,
          optics.mainBeam.end.z + optics.mainBeam.hitNormal.z * 0.04,
        );
        spotDecal.lookAt(
          spotDecal.position.x + optics.mainBeam.hitNormal.x,
          spotDecal.position.y + optics.mainBeam.hitNormal.y,
          spotDecal.position.z + optics.mainBeam.hitNormal.z,
        );
        spotDecal.scale.setScalar(0.65 + obs.blindsOpen * 0.85);
        // Keep spot decal soft on projection wall so it never washes out the projected glyphs (P1-03)
        const maxSpotOp = optics.mainBeam.hitSurface === "proj-wall" ? 0.14 : 0.42;
        s1Mat.opacity = Math.min(maxSpotOp, optics.win1Intensity * (optics.mainBeam.hitSurface === "proj-wall" ? 0.16 : 0.36));
      } else {
        spotDecal.visible = false;
      }

      const s2Mat = spot2Decal.material as THREE.MeshBasicMaterial;
      if (optics.win2InteriorBeam.active) {
        spot2Decal.visible = true;
        spot2Decal.position.set(
          optics.win2InteriorBeam.end.x + optics.win2InteriorBeam.hitNormal.x * 0.03,
          optics.win2InteriorBeam.end.y + optics.win2InteriorBeam.hitNormal.y * 0.03,
          optics.win2InteriorBeam.end.z + optics.win2InteriorBeam.hitNormal.z * 0.03,
        );
        spot2Decal.lookAt(
          spot2Decal.position.x + optics.win2InteriorBeam.hitNormal.x,
          spot2Decal.position.y + optics.win2InteriorBeam.hitNormal.y,
          spot2Decal.position.z + optics.win2InteriorBeam.hitNormal.z,
        );
        s2Mat.opacity = 0.55;
      } else {
        spot2Decal.visible = false;
      }

      // Live Chair "影" & Slide Projections on Sealed Wall
      chairProjPlane.position.set(optics.chairProjPos.x, optics.chairProjPos.y, optics.chairProjPos.z);
      (chairProjPlane.material as THREE.MeshBasicMaterial).opacity = optics.chairProjOpacity * 0.92;
      chairProjPlane.visible = optics.chairProjVisible;

      if (optics.slideProjVisible && optics.slideProjGlyphId) {
        const sm = slideProjPlane.material as THREE.MeshBasicMaterial;
        sm.map = slideProjTextures[optics.slideProjGlyphId] ?? slideProjTextures.G06;
        sm.opacity = optics.slideProjOpacity * 0.92;
        slideProjPlane.position.set(optics.slideProjPos.x, optics.slideProjPos.y, optics.slideProjPos.z);
        slideProjPlane.rotation.set(optics.slideProjRotation * (Math.PI / 2), Math.PI / 2, 0);
        slideProjPlane.scale.set(optics.slideProjFlipped ? -1 : 1, 1, 1);
        slideProjPlane.visible = true;
      } else {
        slideProjPlane.visible = false;
      }

      // Subtle ivory-gold carved frame clarity when C01 aligns (ZERO text!)
      const targetFrameEm = optics.c01Aligned ? 0.85 : 0.02;
      carvedFrameMat.emissiveIntensity +=
        (targetFrameEm - carvedFrameMat.emissiveIntensity) * Math.min(1, dt * 4);

      // Ordinary surface light reactions (desk ink, mural shaded strokes)
      const deskMat = deskInk.material as THREE.MeshBasicMaterial;
      deskMat.opacity += ((optics.deskInkRevealed ? 0.85 : 0.12) - deskMat.opacity) * Math.min(1, dt * 5);
      const targetMuralEm = optics.muralLinesRevealed ? 0.16 : 0.02;
      muralMat.emissiveIntensity += (targetMuralEm - muralMat.emissiveIntensity) * Math.min(1, dt * 4);

      // State C golden base slit streak + near-miss weak skewed leak
      const slotMat = floorSlotGlow.material as THREE.MeshBasicMaterial;
      slotMat.opacity += ((optics.undergroundChannelActive ? 0.88 : 0) - slotMat.opacity) * Math.min(1, dt * 4);

      const nmMat = nearMissDecal.material as THREE.MeshBasicMaterial;
      nearMissDecal.position.set(optics.nearMissLeakPos.x, optics.nearMissLeakPos.y, optics.nearMissLeakPos.z);
      nmMat.opacity += ((optics.nearMissLeakVisible ? 0.42 : 0) - nmMat.opacity) * Math.min(1, dt * 4);
    },
  };
}
