// RE:WORLD v0.4.5-proto — 《光與影的觀測庭》 multi-level 3D architecture
// Strict SPEC Section 6 height table:
//   +12m Optics Lab roof & skylight
//    +8m Optics Lab north loft & Echo Gallery elevated walkway
//    +4m Optics Lab main operation floor
//    +2m South Entrance Terrace
//     0m Central Observatory Courtyard & Bronze Armillary
//    -3m West Sunken Pool circular observation platform & water surface
//    -7m Submerged giant bronze waterwheel
//   -12m Pool floor mirror array & underground light channel

import * as THREE from "three";
import type { FloorZone } from "../player";
import type { Collider } from "../scene/architecture";
import type { TextureBundle } from "../textures";
import { OBS } from "./coords";

export interface ObservatoryArchitecture {
  root: THREE.Group;
  floorZones: FloorZone[];
  occluderMeshes: THREE.Object3D[];
  waterMeshes: THREE.Mesh[];
  exteriorRing: THREE.Group;
  waterwheel: THREE.Group;
  opticsAmbientLight: THREE.PointLight;
  undergroundBeamMesh: THREE.Mesh;
  verticalShaftBeamMesh: THREE.Mesh;
  poolGoldenDot: THREE.Mesh;
  poolUnderwaterGlow: THREE.Mesh;
  poolGoldenLight: THREE.PointLight;
  foliageGroups: THREE.Object3D[];
  updateDynamic(
    dt: number,
    elapsed: number,
    opts: {
      indoorLightLevel: number;
      undergroundChannelActive: boolean;
      poolGoldenPointActive: boolean;
      holeShaftLit: boolean;
    },
  ): void;
}

export function buildObservatoryArchitecture(
  scene: THREE.Scene,
  tex: TextureBundle,
  colliders: Collider[],
): ObservatoryArchitecture {
  const root = new THREE.Group();
  scene.add(root);

  const floorZones: FloorZone[] = [];
  const occluderMeshes: THREE.Object3D[] = [];
  const waterMeshes: THREE.Mesh[] = [];
  const foliageGroups: THREE.Object3D[] = [];

  // Shared materials (low draw overhead, crisp low-poly architectural palette)
  const ivoryMat = new THREE.MeshStandardMaterial({
    map: tex.limestone,
    color: "#ece4d3",
    roughness: 0.85,
    metalness: 0.03,
  });
  const warmFloorMat = new THREE.MeshStandardMaterial({
    map: tex.travertine,
    color: "#e6dbc6",
    roughness: 0.82,
    metalness: 0.04,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: "#3b4752",
    roughness: 0.72,
    metalness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: "#d9ccb4",
    roughness: 0.74,
    metalness: 0.06,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    map: tex.bronze,
    color: "#c8a366",
    roughness: 0.42,
    metalness: 0.5,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: "#523a28",
    roughness: 0.78,
    metalness: 0.04,
  });
  const poolWaterMat = new THREE.MeshStandardMaterial({
    map: tex.water,
    color: "#3e9ca3",
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });
  const mossMat = new THREE.MeshLambertMaterial({ color: "#4d7548" });
  const leafMat = new THREE.MeshLambertMaterial({ color: "#5f8c52", side: THREE.DoubleSide });
  const towerWhiteMat = new THREE.MeshLambertMaterial({ color: "#f1efe9" });
  const cliffMat = new THREE.MeshLambertMaterial({ color: "#8e9a9e", flatShading: true });
  const ridgeMat = new THREE.MeshLambertMaterial({ color: "#9eb2be", flatShading: true });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    collide = false,
    id = "obs-box",
    occlude = false,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.castShadow = false;
    root.add(m);
    if (collide || occlude) {
      occluderMeshes.push(m);
    }
    if (collide) {
      colliders.push({
        id,
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        active: true,
      });
    }
    return m;
  };

  const addFloorBox = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    y: number,
    thickness: number,
    mat: THREE.Material,
  ) => {
    floorZones.push({ kind: "box", minX, maxX, minZ, maxZ, y });
    return addBox(
      maxX - minX,
      thickness,
      maxZ - minZ,
      (minX + maxX) / 2,
      y - thickness / 2,
      (minZ + maxZ) / 2,
      mat,
      false,
    );
  };

  const addRamp = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    axis: "x" | "z",
    yMin: number,
    yMax: number,
    steps: number,
    mat: THREE.Material,
  ) => {
    floorZones.push({
      kind: "box",
      minX,
      maxX,
      minZ,
      maxZ,
      y: (yMin + yMax) / 2,
      ramp: { axis, yMin, yMax },
    });
    const w = maxX - minX;
    const d = maxZ - minZ;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const tm = (t0 + t1) / 2;
      const sy = yMin + tm * (yMax - yMin);
      const stepH = Math.abs(yMax - yMin) / steps + 0.25;
      if (axis === "x") {
        addBox(w / steps + 0.04, stepH, d, minX + tm * w, sy - stepH / 2, (minZ + maxZ) / 2, mat);
      } else {
        addBox(w, stepH, d / steps + 0.04, (minX + maxX) / 2, sy - stepH / 2, minZ + tm * d, mat);
      }
    }
  };

  const addColumn = (x: number, baseY: number, z: number, height: number, r = 0.34, mat: THREE.Material = ivoryMat) => {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, height, 10), mat);
    shaft.position.set(x, baseY + height / 2, z);
    shaft.receiveShadow = true;
    root.add(shaft);
    addBox(r * 2.3, 0.26, r * 2.3, x, baseY + 0.13, z, trimMat);
    addBox(r * 2.3, 0.26, r * 2.3, x, baseY + height - 0.13, z, trimMat);
  };

  const addVine = (x: number, topY: number, z: number, len: number) => {
    const g = new THREE.Group();
    g.position.set(x, topY, z);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, len, 4), mossMat);
    stem.position.y = -len / 2;
    g.add(stem);
    const cnt = Math.max(4, Math.floor(len / 0.35));
    for (let i = 0; i < cnt; i++) {
      const leaf = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), leafMat);
      leaf.position.set((i % 2 === 0 ? 1 : -1) * 0.09, -i * (len / cnt) - 0.15, (i % 3 - 1) * 0.05);
      leaf.scale.set(1.25, 0.4, 0.85);
      g.add(leaf);
    }
    root.add(g);
    foliageGroups.push(g);
  };

  // =========================================================================
  // 1. DARK NARROW ENTRANCE CORRIDOR (Sanctum E0 -> +2m South Terrace)
  // =========================================================================
  // Segment A: runs West from E0 (-10.0, 0, -19.2) to (-28.0, 0, -19.2)
  // Narrow mossy textured walls with stone ribs & warm beckoning wall-slit lights
  const corrWallMat = new THREE.MeshStandardMaterial({
    map: tex.limestone,
    color: "#6a6964",
    roughness: 0.9,
  });
  const corrFloorMat = new THREE.MeshStandardMaterial({
    map: tex.travertine,
    color: "#7e786c",
    roughness: 0.88,
  });
  addFloorBox(-29.5, -10.0, -20.6, -17.8, 0.0, 0.4, corrFloorMat);
  addBox(19.6, 0.4, 3.2, -19.8, 3.6, -19.2, corrWallMat); // ceiling
  addBox(19.6, 3.6, 0.4, -19.8, 1.8, -17.6, corrWallMat, true, "corr-a-s");
  addBox(16.8, 3.6, 0.4, -18.4, 1.8, -20.8, corrWallMat, true, "corr-a-n");
  addBox(0.4, 3.8, 3.6, -29.6, 1.9, -19.2, corrWallMat, true, "corr-a-w");
  for (let rx = -13; rx >= -26; rx -= 4.2) {
    addBox(0.32, 3.5, 0.24, rx, 1.75, -17.86, trimMat);
    addBox(0.32, 3.5, 0.24, rx, 1.75, -20.54, trimMat);
    addBox(0.32, 0.24, 2.9, rx, 3.32, -19.2, trimMat);
  }
  const corrMidLight = new THREE.PointLight("#ffdca0", 1.25, 11, 1.4);
  corrMidLight.position.set(-20.0, 2.8, -19.2);
  root.add(corrMidLight);
  const corrCornerLight = new THREE.PointLight("#ffe8b8", 1.4, 10, 1.4);
  corrCornerLight.position.set(-28.0, 2.8, -19.6);
  root.add(corrCornerLight);

  // Segment B: turns North along x = -28.0, ramps smoothly 0m -> +2m (-20.4 -> -24.6)
  // Wider framed portal onto +2m terrace while preserving dark corridor contrast (P2-01)
  addRamp(-29.5, -26.5, -24.6, -20.4, "z", 2.0, 0.0, 10, corrFloorMat);
  addBox(3.4, 0.35, 4.6, -28.0, 4.6, -22.5, corrWallMat);
  addBox(0.4, 5.4, 4.6, -29.8, 2.7, -22.5, corrWallMat, true, "corr-b-w");
  addBox(0.4, 5.4, 4.6, -26.2, 2.7, -22.5, corrWallMat, true, "corr-b-e");
  // Stone doorway threshold framing the bright exit onto +2m terrace (3.8m clear span)
  addBox(0.55, 3.9, 0.65, -30.15, 3.95, -24.45, trimMat);
  addBox(0.55, 3.9, 0.65, -25.85, 3.95, -24.45, trimMat);
  addBox(4.85, 0.55, 0.75, -28.0, 5.95, -24.45, trimMat);
  addVine(-27.2, 3.4, -19.0, 1.4);
  addVine(-29.3, 5.5, -24.1, 1.5);
  addVine(-26.7, 5.5, -24.1, 1.4);
  // Soft cool-to-warm exit beacon inside corridor
  const corrExitGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.4),
    new THREE.MeshBasicMaterial({
      color: "#fff4d6",
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  corrExitGlow.position.set(-28.0, 3.5, -24.0);
  root.add(corrExitGlow);

  // Subtle guiding floor glow strips inside dark corridor
  const corrLight = new THREE.PointLight("#ffe9be", 1.1, 12, 1.5);
  corrLight.position.set(-28.0, 4.1, -23.6);
  root.add(corrLight);

  // =========================================================================
  // 2. +2m SOUTH ENTRANCE TERRACE (First-View Panorama! P2-01)
  // =========================================================================
  addFloorBox(
    OBS.CX - OBS.TERRACE_HALF_W,
    OBS.CX + OBS.TERRACE_HALF_W,
    OBS.TERRACE_Z_NORTH,
    OBS.TERRACE_Z_SOUTH,
    OBS.TERRACE_Y,
    0.8,
    warmFloorMat,
  );
  // Side low stone terrace walls & stone foundation dropping beneath terrace
  const terMidZ = (OBS.TERRACE_Z_NORTH + OBS.TERRACE_Z_SOUTH) / 2;
  const terDepth = OBS.TERRACE_Z_SOUTH - OBS.TERRACE_Z_NORTH;
  addBox(OBS.TERRACE_HALF_W * 2 + 0.6, 3.6, terDepth + 0.2, OBS.CX, -0.2, terMidZ, ivoryMat);
  addBox(0.45, 0.95, terDepth + 0.2, OBS.CX - OBS.TERRACE_HALF_W - 0.15, OBS.TERRACE_Y + 0.48, terMidZ, trimMat, true, "ter-w");
  addBox(0.45, 0.95, terDepth + 0.2, OBS.CX + OBS.TERRACE_HALF_W + 0.15, OBS.TERRACE_Y + 0.48, terMidZ, trimMat, true, "ter-e");
  // South parapet flanking corridor exit
  addBox(2.2, 0.95, 0.45, OBS.CX - 3.1, OBS.TERRACE_Y + 0.48, OBS.TERRACE_Z_SOUTH, trimMat, true, "ter-sw");
  addBox(2.2, 0.95, 0.45, OBS.CX + 3.1, OBS.TERRACE_Y + 0.48, OBS.TERRACE_Z_SOUTH, trimMat, true, "ter-se");
  // Broad stairs descending +2m -> 0m directly onto Courtyard South Promenade
  addRamp(OBS.CX - 2.3, OBS.CX + 2.3, -37.0, OBS.TERRACE_Z_NORTH + 0.25, "z", 0.0, OBS.TERRACE_Y, 10, warmFloorMat);

  // =========================================================================
  // 3. CENTRAL OBSERVATORY COURTYARD (0m) — Sunken Well + 4 Radial Bridges
  // =========================================================================
  // Solid lower floor of sunken courtyard pit (y = -3.6m)
  const pitFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(OBS.PIT_R + 0.8, OBS.PIT_R + 0.8, 0.4, 32),
    darkStoneMat,
  );
  pitFloor.position.set(OBS.CX, OBS.PIT_FLOOR_Y - 0.2, OBS.CZ);
  pitFloor.receiveShadow = true;
  root.add(pitFloor);

  // Outer stone drum wall lining the sunken pit (y = -3.6..0.0)
  const pitWall = new THREE.Mesh(
    new THREE.CylinderGeometry(OBS.PIT_R + 0.15, OBS.PIT_R + 0.15, 3.6, 32, 1, true),
    ivoryMat,
  );
  pitWall.position.set(OBS.CX, -1.8, OBS.CZ);
  pitWall.material = (ivoryMat as THREE.MeshStandardMaterial).clone();
  pitWall.material.side = THREE.BackSide;
  root.add(pitWall);

  // Lower arched colonnade rings around the sunken pit
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rx = OBS.CX + Math.cos(a) * (OBS.PIT_R - 0.3);
    const rz = OBS.CZ + Math.sin(a) * (OBS.PIT_R - 0.3);
    addColumn(rx, OBS.PIT_FLOOR_Y, rz, 3.6, 0.26, trimMat);
  }
  const pitTrimRing = new THREE.Mesh(new THREE.TorusGeometry(OBS.PIT_R + 0.15, 0.22, 8, 40), bronzeMat);
  pitTrimRing.rotation.x = Math.PI / 2;
  pitTrimRing.position.set(OBS.CX, 0.02, OBS.CZ);
  root.add(pitTrimRing);

  // Central Dais (0m) for the giant Bronze Armillary
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(OBS.DAIS_R, OBS.DAIS_R + 0.4, 3.8, 24), warmFloorMat);
  dais.position.set(OBS.CX, -1.9, OBS.CZ);
  dais.receiveShadow = true;
  root.add(dais);
  floorZones.push({
    kind: "annulus",
    cx: OBS.CX,
    cz: OBS.CZ,
    innerR: 0,
    outerR: OBS.DAIS_R + 0.35,
    y: 0.0,
  });

  // Outer Circular Promenade (0m, r = 7.4..10.2)
  const promGeo = new THREE.RingGeometry(OBS.PIT_R, OBS.PROM_OUTER_R + 0.4, 40);
  const promMesh = new THREE.Mesh(promGeo, warmFloorMat);
  promMesh.rotation.x = -Math.PI / 2;
  promMesh.position.set(OBS.CX, 0.0, OBS.CZ);
  promMesh.receiveShadow = true;
  root.add(promMesh);
  // Thickness ring for outer visual massing
  const promLip = new THREE.Mesh(
    new THREE.TorusGeometry(OBS.PROM_OUTER_R + 0.2, 0.35, 6, 40),
    ivoryMat,
  );
  promLip.rotation.x = Math.PI / 2;
  promLip.position.set(OBS.CX, -0.35, OBS.CZ);
  root.add(promLip);

  floorZones.push({
    kind: "annulus",
    cx: OBS.CX,
    cz: OBS.CZ,
    innerR: OBS.PIT_R - 0.1,
    outerR: OBS.PROM_OUTER_R + 0.5,
    y: 0.0,
  });

  // 4 Radial Arched Stone Bridges (S, N, E, W)
  const bridgeW = 2.8;
  // South bridge
  addFloorBox(OBS.CX - bridgeW / 2, OBS.CX + bridgeW / 2, OBS.CZ + OBS.DAIS_R - 0.2, OBS.CZ + OBS.PIT_R + 0.6, 0.0, 0.5, warmFloorMat);
  // North bridge
  addFloorBox(OBS.CX - bridgeW / 2, OBS.CX + bridgeW / 2, OBS.CZ - OBS.PIT_R - 0.6, OBS.CZ - OBS.DAIS_R + 0.2, 0.0, 0.5, warmFloorMat);
  // East bridge
  addFloorBox(OBS.CX + OBS.DAIS_R - 0.2, OBS.CX + OBS.PIT_R + 0.6, OBS.CZ - bridgeW / 2, OBS.CZ + bridgeW / 2, 0.0, 0.5, warmFloorMat);
  // West bridge
  addFloorBox(OBS.CX - OBS.PIT_R - 0.6, OBS.CX - OBS.DAIS_R + 0.2, OBS.CZ - bridgeW / 2, OBS.CZ + bridgeW / 2, 0.0, 0.5, warmFloorMat);

  // Subtle decorative under-arches beneath radial bridges
  for (const [bx, bz, ry] of [
    [OBS.CX, OBS.CZ + 5.2, Math.PI / 2],
    [OBS.CX, OBS.CZ - 5.2, Math.PI / 2],
    [OBS.CX + 5.2, OBS.CZ, 0],
    [OBS.CX - 5.2, OBS.CZ, 0],
  ]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.22, 6, 16, Math.PI), ivoryMat);
    arch.position.set(bx, -2.0, bz);
    arch.rotation.y = ry;
    root.add(arch);
  }

  // Broad ground apron linking Courtyard South promenade, East Optics stairs, West Pool stairs & North Echo
  addFloorBox(OBS.CX - 3.6, OBS.CX + 3.6, -38.8, -36.6, 0.0, 0.4, warmFloorMat);
  addFloorBox(-20.2, -18.0, -48.2, -43.8, 0.0, 0.4, warmFloorMat);
  addFloorBox(-37.8, -35.2, -48.2, -43.8, 0.0, 0.4, warmFloorMat);
  addFloorBox(-30.5, -25.5, -59.6, -54.0, 0.0, 0.4, warmFloorMat);

  // Massive foundation cliff skirt so no open void shows under Courtyard / Pool / Optics Lab
  const groundSkirt = new THREE.Mesh(
    new THREE.CircleGeometry(150, 32),
    new THREE.MeshLambertMaterial({ color: "#6d7d63" }),
  );
  groundSkirt.rotation.x = -Math.PI / 2;
  groundSkirt.position.set(OBS.CX, -13.0, -56.0);
  root.add(groundSkirt);

  // =========================================================================
  // 4. EAST OPTICS LAB (+4m main, +8m north loft, +12m roof & skylight)
  // =========================================================================
  // Broad 20-step staircase climbing Courtyard East (x=-21.2, y=0) -> +4m Exterior Porch (x=-16.6, y=+4.0) (P0-04)
  addFloorBox(-22.2, -20.8, -48.2, -43.8, 0.0, 0.4, warmFloorMat);
  addRamp(-21.2, -16.6, -47.6, -44.4, "x", 0.0, OBS.OPT_FLOOR_Y, 20, warmFloorMat);
  // Broad 2.0m-wide +4m exterior stone porch linking top of stair cleanly to West Main Door (z = -49.0)
  addFloorBox(-16.8, OBS.OPT_MIN_X + 0.1, -50.6, -44.2, OBS.OPT_FLOOR_Y, 0.5, warmFloorMat);
  // Foundation under exterior porch
  addBox(2.0, 4.0, 6.4, -15.8, 2.0, -47.35, ivoryMat);
  // Porch safety parapets (west edge north of stair & north/south edges — 1.54m clear walkway!)
  addBox(0.32, 0.95, 2.9, -16.75, OBS.OPT_FLOOR_Y + 0.48, -49.15, trimMat, true, "opt-porch-w");
  addBox(2.0, 0.95, 0.32, -15.8, OBS.OPT_FLOOR_Y + 0.48, -50.55, trimMat, true, "opt-porch-n");
  addBox(2.0, 0.95, 0.32, -15.8, OBS.OPT_FLOOR_Y + 0.48, -44.15, trimMat, true, "opt-porch-s");

  // Angled visual balustrades + solid side foundation colliders along exterior stairs (prevents walking sideways under stairs! P0-04)
  const extRun = 4.6;
  const stSlope = Math.atan2(OBS.OPT_FLOOR_Y, extRun);
  const stLen = Math.hypot(extRun, OBS.OPT_FLOOR_Y) + 0.25;
  for (const [sz, id] of [[-47.75, "opt-st-n"], [-44.25, "opt-st-s"]] as const) {
    const rail = addBox(stLen, 0.85, 0.34, -18.9, 2.38, sz, trimMat, false, id, true);
    rail.rotation.z = stSlope;
    // 5 stepped solid side-wall colliders from ground (y=0) up to handrail top matching exact ramp slope!
    for (let s = 0; s < 5; s++) {
      const t0 = s / 5;
      const t1 = (s + 1) / 5;
      const segMinX = -21.2 + t0 * extRun;
      const segMaxX = -21.2 + t1 * extRun;
      const segY = ((t0 + t1) / 2) * OBS.OPT_FLOOR_Y;
      colliders.push({
        id: `${id}-seg-${s}`,
        minX: segMinX,
        maxX: segMaxX,
        minZ: sz - 0.18,
        maxZ: sz + 0.18,
        minY: 0.0,
        maxY: segY + 1.05,
        active: true,
      });
    }
  }

  // Split stone podium under Optics Lab (-12m..+4m) AROUND the vertical Floor Observation Hole shaft! (P0-08)
  // Leaves a genuine 1.68×1.68m open vertical shaft all the way down to -12m (ZERO solid floor cap!).
  const hx = OBS.HOLE_POS.x;
  const hz = OBS.HOLE_POS.z;
  const hr = 0.84;
  const podH = 16.0;
  const podY = -4.0;
  // North podium block (z: OPT_MIN_Z .. hz - hr)
  addBox(OBS.OPT_MAX_X - OBS.OPT_MIN_X, podH, (hz - hr) - OBS.OPT_MIN_Z, (OBS.OPT_MIN_X + OBS.OPT_MAX_X) / 2, podY, (OBS.OPT_MIN_Z + (hz - hr)) / 2, ivoryMat, false, "pod-n", true);
  // South podium block (z: hz + hr .. OPT_MAX_Z)
  addBox(OBS.OPT_MAX_X - OBS.OPT_MIN_X, podH, OBS.OPT_MAX_Z - (hz + hr), (OBS.OPT_MIN_X + OBS.OPT_MAX_X) / 2, podY, ((hz + hr) + OBS.OPT_MAX_Z) / 2, ivoryMat, false, "pod-s", true);
  // West podium block (x: OPT_MIN_X .. hx - hr, z: hz - hr .. hz + hr)
  addBox((hx - hr) - OBS.OPT_MIN_X, podH, hr * 2, (OBS.OPT_MIN_X + (hx - hr)) / 2, podY, hz, ivoryMat, false, "pod-w", true);
  // East podium block (x: hx + hr .. OPT_MAX_X, z: hz - hr .. hz + hr)
  addBox(OBS.OPT_MAX_X - (hx + hr), podH, hr * 2, ((hx + hr) + OBS.OPT_MAX_X) / 2, podY, hz, ivoryMat, false, "pod-e", true);

  // Optics Lab Main Floor (+4m) with cutaway around Floor Observation Hole AND ZERO overlap under U-turn stairs!
  // Staircase occupies x: -10.0..-6.4, z: -52.5..-49.1 (cut out from flat +4m floorZones so stairs never overlap!)
  // 1. South of hole (z: hz + hr .. OPT_MAX_Z, full width)
  addFloorBox(OBS.OPT_MIN_X, OBS.OPT_MAX_X, hz + hr, OBS.OPT_MAX_Z, OBS.OPT_FLOOR_Y, 0.35, warmFloorMat);
  // 2. West of hole (x: OPT_MIN_X .. hx - hr, z: -49.1 .. hz + hr)
  addFloorBox(OBS.OPT_MIN_X, hx - hr, -49.1, hz + hr, OBS.OPT_FLOOR_Y, 0.35, warmFloorMat);
  // 3. East of hole (x: hx + hr .. OPT_MAX_X, z: -49.1 .. hz + hr)
  addFloorBox(hx + hr, OBS.OPT_MAX_X, -49.1, hz + hr, OBS.OPT_FLOOR_Y, 0.35, warmFloorMat);
  // 4. Strip between hole and stairs (x: hx - hr .. hx + hr, z: -49.1 .. hz - hr)
  addFloorBox(hx - hr, hx + hr, -49.1, hz - hr, OBS.OPT_FLOOR_Y, 0.35, warmFloorMat);
  // 5. West foyer & North Maintenance Alcove floor (x: OPT_MIN_X .. -10.0, z: OPT_MIN_Z .. -49.1)
  addFloorBox(OBS.OPT_MIN_X, -10.0, OBS.OPT_MIN_Z, -49.1, OBS.OPT_FLOOR_Y, 0.35, warmFloorMat);
  // 6. East strip beside stairs (x: -6.4 .. OPT_MAX_X, z: OPT_MIN_Z .. -49.1)
  addFloorBox(-6.4, OBS.OPT_MAX_X, OBS.OPT_MIN_Z, -49.1, OBS.OPT_FLOOR_Y, 0.35, warmFloorMat);
  // Invisible walkable floorZone across hole so player walks smoothly over closed lid (invisible rim collider prevents falling when lid open)
  floorZones.push({ kind: "box", minX: hx - hr - 0.1, maxX: hx + hr + 0.1, minZ: hz - hr - 0.1, maxZ: hz + hr + 0.1, y: OBS.OPT_FLOOR_Y });

  // Two distinct sun-bleached fade patches on floor (physical clue for two windows!)
  const fadeMat = new THREE.MeshBasicMaterial({
    color: "#f7ecd0",
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  for (const fz of [OBS.WIN1_Z, OBS.WIN2_Z]) {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.0), fadeMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(-7.5, OBS.OPT_FLOOR_Y + 0.015, fz);
    root.add(patch);
  }
  // Worn bronze drag marks & rail track for Observation Chair (x = -10.8, z: -42.0..-47.6)
  const railLen = Math.abs(OBS.CHAIR_RAIL_Z1 - OBS.CHAIR_RAIL_Z0) + 0.4;
  const railMidZ = (OBS.CHAIR_RAIL_Z0 + OBS.CHAIR_RAIL_Z1) / 2;
  addBox(0.14, 0.03, railLen, OBS.CHAIR_RAIL_X - 0.34, OBS.OPT_FLOOR_Y + 0.015, railMidZ, bronzeMat);
  addBox(0.14, 0.03, railLen, OBS.CHAIR_RAIL_X + 0.34, OBS.OPT_FLOOR_Y + 0.015, railMidZ, bronzeMat);
  // Two subtle worn detent pegs along rail (0.42 = projection mark, 0.82 = White Tower sightline mark)
  for (const mz of [OBS.CHAIR_RAIL_Z0 - 0.42 * 5.6, OBS.CHAIR_RAIL_Z0 - 0.82 * 5.6]) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8), bronzeMat);
    peg.position.set(OBS.CHAIR_RAIL_X, OBS.OPT_FLOOR_Y + 0.025, mz);
    root.add(peg);
  }
  // Worn arc scratch track on floor around Main Mirror base
  const arcTrack = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.08, 24), bronzeMat);
  arcTrack.rotation.x = -Math.PI / 2;
  arcTrack.position.set(OBS.MAIN_MIRROR.x, OBS.OPT_FLOOR_Y + 0.018, OBS.MAIN_MIRROR.z);
  root.add(arcTrack);

  // Narrow stone light slot running West from Window 2 wall-back duct to Floor Observation Hole
  // Stops cleanly at the OUTER rim of the hole (never clips inside the open bronze circle! P0-08)
  addBox(2.55, 0.03, 0.38, -7.25, OBS.OPT_FLOOR_Y + 0.015, OBS.WIN2_Z, darkStoneMat);
  addBox(0.38, 0.03, 1.38, hx, OBS.OPT_FLOOR_Y + 0.015, -47.52, darkStoneMat);

  // Optics Lab Perimeter Walls (+4m..+12m) with real openings!
  // West wall (x = -14.8):
  //   Solid wall behind Mural & Projection Wall (z: -47.8..-39.5) — ZERO door obstruction! (P0-03)
  //   West Main Door opening (z: -50.2..-47.8, y: 4.0..7.2)
  //   North corner pier (z: -52.5..-50.2)
  addBox(0.5, 8.0, 8.3, OBS.OPT_MIN_X, 8.0, -43.65, ivoryMat, true, "opt-w-s");
  addBox(0.5, 8.0, 2.3, OBS.OPT_MIN_X, 8.0, -51.35, ivoryMat, true, "opt-w-n");
  addBox(0.5, 4.8, 2.4, OBS.OPT_MIN_X, 9.6, OBS.WEST_DOOR_Z, ivoryMat, false, "opt-w-door-top", true);
  // Decorative thick door surround around West Main Door (z = -49.0)
  addBox(0.85, 3.6, 0.42, OBS.OPT_MIN_X - 0.1, 5.8, -50.35, trimMat);
  addBox(0.85, 3.6, 0.42, OBS.OPT_MIN_X - 0.1, 5.8, -47.65, trimMat);
  addBox(0.9, 0.55, 3.1, OBS.OPT_MIN_X - 0.1, 7.4, OBS.WEST_DOOR_Z, trimMat);

  // South wall (z = -39.5)
  addBox(10.4, 8.0, 0.5, -9.8, 8.0, OBS.OPT_MAX_Z, ivoryMat, true, "opt-s");

  // North wall (z = -52.5):
  //   - Lower solid wall (y: 4.0..6.8) full width
  //   - Clerestory White Tower Sighting Window opening (x: -13.6..-11.8, y: 6.8..9.6) (P1-02)
  //   - North Maintenance Door at +8m (x: -11.7..-9.9, y: 8.0..10.8)
  addBox(10.4, 2.8, 0.5, -9.8, 5.4, OBS.OPT_MIN_Z, ivoryMat, true, "opt-n-low");
  // West of clerestory (x: -14.8..-13.6, y: 6.8..12.0)
  addBox(1.2, 5.2, 0.5, -14.2, 9.4, OBS.OPT_MIN_Z, ivoryMat, true, "opt-n-cw");
  // Above clerestory (x: -13.6..-11.8, y: 9.6..12.0)
  addBox(1.8, 2.4, 0.5, -12.7, 10.8, OBS.OPT_MIN_Z, ivoryMat, false, "opt-n-ctop", true);
  // Clerestory sill & trim frame
  addBox(2.0, 0.16, 0.65, -12.7, 6.8, OBS.OPT_MIN_Z, trimMat);
  addBox(2.0, 0.16, 0.65, -12.7, 9.6, OBS.OPT_MIN_Z, trimMat);
  // Below North Door (x: -11.8..-4.8, y: 6.8..8.0)
  addBox(7.0, 1.2, 0.5, -8.3, 7.4, OBS.OPT_MIN_Z, ivoryMat, true, "opt-n-mid");
  // East of North Door (x: -9.9..-4.8, y: 8.0..12.0)
  addBox(5.1, 4.0, 0.5, -7.35, 10.0, OBS.OPT_MIN_Z, ivoryMat, true, "opt-n-he");
  // Above North Door (x: -11.7..-9.9, y: 10.8..12.0)
  addBox(1.8, 1.2, 0.5, OBS.NORTH_DOOR_X, 11.4, OBS.OPT_MIN_Z, ivoryMat, false, "opt-n-dtop", true);

  // East wall (x = -4.8): REAL thick-framed Window 1 (z=-43.2) & Window 2 (z=-48.2), y=5.4..8.4
  addBox(0.55, 1.4, 13.0, OBS.OPT_MAX_X, 4.7, -46.0, ivoryMat, true, "opt-e-low");
  addBox(0.55, 3.6, 13.0, OBS.OPT_MAX_X, 10.2, -46.0, ivoryMat, false, "opt-e-hi", true);
  // Piers between/around windows (Win1: -44.5..-41.9, Win2: -49.5..-46.9)
  addBox(0.55, 3.0, 2.4, OBS.OPT_MAX_X, 6.9, -40.7, ivoryMat, true, "opt-e-p1");
  addBox(0.55, 3.0, 2.4, OBS.OPT_MAX_X, 6.9, -45.7, ivoryMat, true, "opt-e-p2");
  addBox(0.55, 3.0, 3.0, OBS.OPT_MAX_X, 6.9, -51.0, ivoryMat, true, "opt-e-p3");
  for (const wz of [OBS.WIN1_Z, OBS.WIN2_Z]) {
    addBox(0.85, 0.22, 2.9, OBS.OPT_MAX_X - 0.1, OBS.WIN_Y_MIN, wz, trimMat);
    addBox(0.85, 0.22, 2.9, OBS.OPT_MAX_X - 0.1, OBS.WIN_Y_MAX, wz, trimMat);
    addBox(0.85, 3.2, 0.24, OBS.OPT_MAX_X - 0.1, 6.9, wz - 1.35, trimMat);
    addBox(0.85, 3.2, 0.24, OBS.OPT_MAX_X - 0.1, 6.9, wz + 1.35, trimMat);
  }

  // +12m Roof with Open Skylight Frame + Ceiling Wood Beams
  addBox(10.6, 0.45, 4.1, -9.8, OBS.OPT_ROOF_Y, -41.55, ivoryMat, false, "opt-roof-s", true);
  addBox(10.6, 0.45, 4.1, -9.8, OBS.OPT_ROOF_Y, -50.45, ivoryMat, false, "opt-roof-n", true);
  addBox(2.6, 0.45, 4.8, -13.5, OBS.OPT_ROOF_Y, -46.0, ivoryMat, false, "opt-roof-w", true);
  addBox(2.6, 0.45, 4.8, -6.1, OBS.OPT_ROOF_Y, -46.0, ivoryMat, false, "opt-roof-e", true);
  addBox(4.8, 0.14, 0.16, -9.8, OBS.OPT_ROOF_Y - 0.05, -46.0, darkWoodMat);
  addBox(0.16, 0.14, 4.8, -9.8, OBS.OPT_ROOF_Y - 0.05, -46.0, darkWoodMat);
  for (const bx of [-12.8, -9.8, -6.8]) {
    addBox(0.28, 0.36, 12.4, bx, OBS.OPT_ROOF_Y - 0.38, -46.0, darkWoodMat);
  }

  // =========================================================================
  // +8m NORTH LOFT & 20-STEP U-TURN SWITCHBACK STAIRCASE (P0-04)
  // Completely clear of Sliding Stone Wall (x=-5.95), Window 2, West Door, & White Tower clerestory!
  // =========================================================================
  // Top Loft Landing (+8m): x: -11.8..-10.0, z: -52.5..-50.7 (North Door enters at x=-10.8)
  addFloorBox(-11.8, -10.0, OBS.OPT_MIN_Z, -50.7, OBS.OPT_LOFT_Y, 0.3, darkWoodMat);
  // Guard rails around West & South edges of Top Loft Landing
  addBox(0.16, 0.95, 1.8, -11.78, OBS.OPT_LOFT_Y + 0.48, -51.6, darkWoodMat, true, "opt-loft-rail-w");
  addBox(1.8, 0.95, 0.16, -10.9, OBS.OPT_LOFT_Y + 0.48, -50.72, darkWoodMat, true, "opt-loft-rail-s");

  // Flight 1 (10 steps, Eastbound +X, y: +8.0 -> +6.0): x: -10.0..-7.8, z: -52.3..-50.7 (20cm rise × 22cm tread)
  addRamp(-10.0, -7.8, -52.3, -50.7, "x", OBS.OPT_LOFT_Y, 6.0, 10, darkWoodMat);
  // Mid Landing (+6.0m): x: -7.8..-6.4, z: -52.3..-49.1 (1.4m × 3.2m)
  addFloorBox(-7.8, -6.4, -52.3, -49.1, 6.0, 0.3, darkWoodMat);
  // Flight 2 (10 steps, Westbound -X, y: +6.0 -> +4.0): x: -7.8..-10.0, z: -50.7..-49.1 (20cm rise × 22cm tread)
  addRamp(-10.0, -7.8, -50.7, -49.1, "x", OBS.OPT_FLOOR_Y, 6.0, 10, darkWoodMat);

  // Continuous solid stair enclosures & side colliders (ZERO side-passing or under-stair clipping! P0-04)
  // 1. Solid enclosed masonry base under Flight 1 & Mid Landing (visual fills to +5.9m; collider maxY=5.45 clears Flight 2 climbers stepping onto +6.0m Mid Landing!)
  addBox(3.6, 1.9, 1.7, -8.2, 4.95, -51.55, ivoryMat, false, "opt-stair-under1-vis", true);
  addBox(1.4, 1.9, 1.6, -7.1, 4.95, -49.9, ivoryMat, false, "opt-stair-under-mid-vis", true);
  colliders.push(
    { id: "opt-stair-under1", minX: -10.0, maxX: -6.4, minZ: -52.4, maxZ: -50.7, minY: 4.0, maxY: 5.45, active: true },
    { id: "opt-stair-under-mid", minX: -7.8, maxX: -6.4, minZ: -50.7, maxZ: -49.1, minY: 4.0, maxY: 5.45, active: true },
  );
  // 2. Center divider wall between Flight 1 & Flight 2 (z = -50.7, y: 4.0..8.9)
  addBox(2.3, 4.9, 0.16, -8.9, 6.45, -50.7, darkWoodMat, true, "opt-stair-midwall");
  // 3. Continuous South side wall along Flight 2 & Mid Landing (z = -49.05, y: 4.0..7.0, west end at -9.75 for wide stair-foot entry!)
  addBox(3.4, 3.0, 0.18, -8.05, 5.5, -49.05, darkWoodMat, true, "opt-stair-southwall");
  // 4. Continuous East wall separating staircase cleanly from Sliding Stone Wall (x = -6.38, y: 4.0..7.4)
  addBox(0.18, 3.4, 3.4, -6.38, 5.7, -50.7, ivoryMat, true, "opt-stair-eastwall");
  // 5. Stepped solid enclosure under Flight 2 so nothing floats or leaves hollow gap
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.5) / 4;
    const bx = -10.0 + t * 2.2;
    const bh = t * 1.9;
    addBox(0.58, bh, 1.55, bx, OBS.OPT_FLOOR_Y + bh / 2, -49.9, darkWoodMat, false, `opt-st2-fill-${i}`, true);
  }

  // Exterior Giant Slow-Turning Bronze Astronomical Ring framed gracefully on West Facade!
  const exteriorRing = new THREE.Group();
  exteriorRing.position.set(OBS.OPT_MIN_X - 0.55, 9.55, -46.0);
  root.add(exteriorRing);
  const extR1 = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.14, 8, 32), bronzeMat);
  extR1.rotation.y = Math.PI / 2;
  exteriorRing.add(extR1);
  const extR2 = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.1, 8, 28), bronzeMat);
  extR2.rotation.y = Math.PI / 2;
  extR2.rotation.x = 0.55;
  exteriorRing.add(extR2);

  // Environmental storytelling props: Study table, secondary chair, wooden crates, alcove bench, vines
  addBox(3.0, 0.12, 1.3, OBS.TABLE_POS.x, 4.84, OBS.TABLE_POS.z, darkWoodMat, true, "opt-table");
  for (const [lx, lz] of [[-1.3, -0.5], [1.3, -0.5], [-1.3, 0.5], [1.3, 0.5]]) {
    addBox(0.14, 0.84, 0.14, OBS.TABLE_POS.x + lx, 4.42, OBS.TABLE_POS.z + lz, darkWoodMat);
  }
  // Scattered research papers & stylus on table
  addBox(0.45, 0.015, 0.34, OBS.TABLE_POS.x + 0.55, 4.91, OBS.TABLE_POS.z + 0.2, ivoryMat);
  addBox(0.32, 0.015, 0.28, OBS.TABLE_POS.x - 0.65, 4.91, OBS.TABLE_POS.z + 0.2, trimMat);
  // Secondary smaller chair in corner
  addBox(0.55, 0.08, 0.55, -6.4, 4.46, -40.7, darkWoodMat);
  addBox(0.55, 0.6, 0.08, -6.4, 4.8, -40.45, darkWoodMat);
  for (const [cx, cz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
    addBox(0.06, 0.46, 0.06, -6.4 + cx, 4.23, -40.7 + cz, darkWoodMat);
  }
  // Wooden crates in SE corner
  addBox(0.9, 0.8, 0.85, -5.7, 4.4, -40.4, darkWoodMat, true, "opt-crate1");
  addBox(0.65, 0.6, 0.65, -5.8, 5.1, -40.45, darkWoodMat);
  // Maintenance alcove workbench (under +8m top loft, revealed when Stone Wall slides across Window 2 in State B/C)
  addBox(1.5, 0.12, 0.9, OBS.ALCOVE_CENTER.x, 4.84, OBS.ALCOVE_CENTER.z, darkWoodMat, true, "opt-alcove-bench");
  addBox(0.14, 0.84, 0.78, OBS.ALCOVE_CENTER.x - 0.65, 4.42, OBS.ALCOVE_CENTER.z, darkWoodMat);
  addBox(0.14, 0.84, 0.78, OBS.ALCOVE_CENTER.x + 0.65, 4.42, OBS.ALCOVE_CENTER.z, darkWoodMat);
  // Partial cross-section sketch parchment on alcove bench (visual clue, NO answer angle!)
  addBox(0.48, 0.015, 0.36, OBS.ALCOVE_CENTER.x + 0.38, 4.91, OBS.ALCOVE_CENTER.z, trimMat);
  // Exterior vines adorning Optics Lab west facade
  addVine(OBS.OPT_MIN_X - 0.35, 11.4, -41.5, 3.6);
  addVine(OBS.OPT_MIN_X - 0.35, 11.4, -50.8, 4.0);

  // Subtle dynamic indoor point light reflecting blinds/sealed-wall darkness
  const opticsAmbientLight = new THREE.PointLight("#ffefd0", 2.2, 18, 1.2);
  opticsAmbientLight.position.set(-9.5, 8.6, -45.5);
  root.add(opticsAmbientLight);

  // =========================================================================
  // 5. WEST SUNKEN CHAMBER (-3m platform/water, -7m waterwheel, -12m mirror array)
  // =========================================================================
  // Descending stone staircase from Courtyard West (x=-36.8, y=0) down to -3m rim platform (x=-37.4 -> -39.6)
  // Curved/straight wide stair tucked neatly on the east arc of the pool!
  addRamp(-38.0, -35.8, -47.6, -44.4, "x", OBS.POOL_WATER_Y, 0.0, 9, warmFloorMat);
  // Outer pool stone drum (back/west half ONLY so East/SE view from +2m terrace sees turquoise pool water & wheel!)
  const poolOuterDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(OBS.POOL_PLATFORM_OUTER_R + 0.4, OBS.POOL_PLATFORM_OUTER_R + 0.4, 14.0, 32, 1, true, Math.PI * 0.9, Math.PI * 1.1),
    ivoryMat,
  );
  poolOuterDrum.position.set(OBS.POOL_CX, -5.5, OBS.POOL_CZ);
  poolOuterDrum.material = (ivoryMat as THREE.MeshStandardMaterial).clone();
  poolOuterDrum.material.side = THREE.DoubleSide;
  root.add(poolOuterDrum);

  // Lower submerged drum wall (-12m..-3m)
  const poolInnerWall = new THREE.Mesh(
    new THREE.CylinderGeometry(OBS.POOL_INNER_R, OBS.POOL_INNER_R, 9.0, 32, 1, true),
    darkStoneMat,
  );
  poolInnerWall.position.set(OBS.POOL_CX, -7.5, OBS.POOL_CZ);
  poolInnerWall.material = (darkStoneMat as THREE.MeshStandardMaterial).clone();
  poolInnerWall.material.side = THREE.BackSide;
  root.add(poolInnerWall);

  // Walkable -3m circular observation platform around pool perimeter
  const platGeo = new THREE.RingGeometry(OBS.POOL_INNER_R, OBS.POOL_PLATFORM_OUTER_R, 36);
  const platMesh = new THREE.Mesh(platGeo, warmFloorMat);
  platMesh.rotation.x = -Math.PI / 2;
  platMesh.position.set(OBS.POOL_CX, OBS.POOL_WATER_Y, OBS.POOL_CZ);
  platMesh.receiveShadow = true;
  root.add(platMesh);
  floorZones.push({
    kind: "annulus",
    cx: OBS.POOL_CX,
    cz: OBS.POOL_CZ,
    innerR: OBS.POOL_INNER_R - 0.1,
    outerR: OBS.POOL_PLATFORM_OUTER_R + 0.2,
    y: OBS.POOL_WATER_Y,
  });

  // Protective stone rail cap on outer pool rim
  const railRing = new THREE.Mesh(new THREE.TorusGeometry(OBS.POOL_INNER_R + 0.15, 0.14, 6, 36), bronzeMat);
  railRing.rotation.x = Math.PI / 2;
  railRing.position.set(OBS.POOL_CX, OBS.POOL_WATER_Y + 0.9, OBS.POOL_CZ);
  root.add(railRing);

  // Translucent cyan-teal water surface at -3m
  const poolWater = new THREE.Mesh(new THREE.CircleGeometry(OBS.POOL_INNER_R - 0.05, 32), poolWaterMat);
  poolWater.rotation.x = -Math.PI / 2;
  poolWater.position.set(OBS.POOL_CX, OBS.POOL_WATER_Y - 0.08, OBS.POOL_CZ);
  root.add(poolWater);
  waterMeshes.push(poolWater);

  // 3 Static wooden floating platforms on water surface
  for (const [rx, rz, rw, rd, rot] of [
    [OBS.POOL_CX - 2.4, OBS.POOL_CZ - 2.1, 2.2, 1.3, 0.25],
    [OBS.POOL_CX + 2.3, OBS.POOL_CZ - 1.4, 2.0, 1.2, -0.35],
    [OBS.POOL_CX - 0.6, OBS.POOL_CZ + 2.6, 2.4, 1.4, 0.1],
  ]) {
    addBox(rw, 0.18, rd, rx, OBS.POOL_WATER_Y - 0.05, rz, darkWoodMat).rotation.y = rot;
  }

  // -7m Submerged Giant Bronze Waterwheel & Horizontal Gear Assembly (offset NW clear of East-rim -> mirror-array sightline! P1-06)
  const waterwheel = new THREE.Group();
  waterwheel.position.set(OBS.POOL_CX - 2.4, OBS.POOL_WHEEL_Y, OBS.POOL_CZ - 2.3);
  root.add(waterwheel);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.28, 8, 24), bronzeMat);
  wheelRim.rotation.y = 0.4;
  waterwheel.add(wheelRim);
  for (let i = 0; i < 10; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.0, 0.18), bronzeMat);
    spoke.rotation.z = (i / 10) * Math.PI;
    spoke.rotation.y = 0.4;
    waterwheel.add(spoke);
  }
  const horizGear = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.22, 6, 18), bronzeMat);
  horizGear.rotation.x = Math.PI / 2;
  horizGear.position.set(OBS.POOL_CX - 0.4, OBS.POOL_WHEEL_Y - 0.8, OBS.POOL_CZ - 2.3);
  root.add(horizGear);
  // Horizontal drive shaft linking pool wheel eastward toward Courtyard Armillary (offset North clear of mirror sightline)
  addBox(12.0, 0.35, 0.35, OBS.POOL_CX + 6.4, OBS.POOL_WHEEL_Y, OBS.POOL_CZ - 2.3, bronzeMat);

  // -12m Pool floor + mirror array + partially submerged desk/arch
  const poolFloor = new THREE.Mesh(new THREE.CircleGeometry(OBS.POOL_INNER_R, 32), darkStoneMat);
  poolFloor.rotation.x = -Math.PI / 2;
  poolFloor.position.set(OBS.POOL_CX, OBS.POOL_FLOOR_Y, OBS.POOL_CZ);
  root.add(poolFloor);
  // Submerged bronze mirror stands around floor array
  for (const [mx, mz, ry] of [
    [OBS.CHANNEL_WEST_X - 1.2, OBS.POOL_CZ, 0.2],
    [OBS.CHANNEL_WEST_X + 0.2, OBS.POOL_CZ - 2.0, -0.4],
    [OBS.CHANNEL_WEST_X + 0.4, OBS.POOL_CZ + 2.0, 0.5],
  ]) {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 1.5), bronzeMat);
    stand.position.set(mx, OBS.POOL_FLOOR_Y + 1.1, mz);
    stand.rotation.y = ry;
    root.add(stand);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 1.8),
      new THREE.MeshStandardMaterial({ color: "#b7d3db", roughness: 0.15, metalness: 0.85, side: THREE.DoubleSide }),
    );
    face.position.set(mx + 0.12, OBS.POOL_FLOOR_Y + 1.15, mz);
    face.rotation.y = ry + Math.PI / 2;
    root.add(face);
  }

  // =========================================================================
  // 6. UNDERGROUND LIGHT CHANNEL (-12m horizontal conduit + vertical shaft)
  // =========================================================================
  // Vertical stone shaft beneath Floor Observation Hole (-8.6, +4 -> -12)
  const shaftWalls = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.96, 16.0, 12, 1, true),
    darkStoneMat,
  );
  shaftWalls.position.set(OBS.HOLE_POS.x, -4.0, OBS.HOLE_POS.z);
  shaftWalls.material = (darkStoneMat as THREE.MeshStandardMaterial).clone();
  shaftWalls.material.side = THREE.BackSide;
  root.add(shaftWalls);

  // Fixed 45° bronze diagonal mirror at bottom of East shaft (-8.6, -12.0, -46.0) with bright specular face (P0-08)
  const mirror45Group = new THREE.Group();
  mirror45Group.position.set(OBS.CHANNEL_EAST_X, OBS.CHANNEL_Y + 0.7, OBS.CHANNEL_Z);
  mirror45Group.rotation.z = Math.PI / 4;
  root.add(mirror45Group);
  const mirror45 = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 1.45), bronzeMat);
  mirror45Group.add(mirror45);
  const mirror45Face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 1.22),
    new THREE.MeshStandardMaterial({
      color: "#d9ecf5",
      emissive: "#557280",
      emissiveIntensity: 0.38,
      roughness: 0.14,
      metalness: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  mirror45Face.rotation.x = -Math.PI / 2;
  mirror45Face.position.y = 0.08;
  mirror45Group.add(mirror45Face);
  // Subtle shaft rim/bottom depth illumination so the 16m shaft and 45° mirror read clearly even in smooth quality
  const shaftDepthLight = new THREE.PointLight("#a8c4d4", 1.1, 18, 1.2);
  shaftDepthLight.position.set(OBS.HOLE_POS.x, -8.8, OBS.HOLE_POS.z);
  root.add(shaftDepthLight);
  // Bronze depth marker rings inside vertical shaft for unmistakable sense of depth
  for (const ry of [1.0, -3.0, -7.0, -10.5]) {
    const dRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.04, 6, 20), bronzeMat);
    dRing.rotation.x = Math.PI / 2;
    dRing.position.set(OBS.HOLE_POS.x, ry, OBS.HOLE_POS.z);
    root.add(dRing);
  }

  // Horizontal underground water conduit shell (-8.6 -> -41.2 at y=-12)
  const chanLen = OBS.CHANNEL_EAST_X - OBS.CHANNEL_WEST_X;
  addBox(chanLen, 0.25, 2.2, (OBS.CHANNEL_EAST_X + OBS.CHANNEL_WEST_X) / 2, OBS.CHANNEL_Y - 0.1, OBS.CHANNEL_Z, darkStoneMat);
  addBox(chanLen, 0.25, 2.2, (OBS.CHANNEL_EAST_X + OBS.CHANNEL_WEST_X) / 2, OBS.CHANNEL_Y + 2.2, OBS.CHANNEL_Z, darkStoneMat);
  // Side walls of underground conduit for authentic periscope tunnel framing
  addBox(chanLen, 2.3, 0.22, (OBS.CHANNEL_EAST_X + OBS.CHANNEL_WEST_X) / 2, OBS.CHANNEL_Y + 1.05, OBS.CHANNEL_Z - 1.1, darkStoneMat);
  addBox(chanLen, 2.3, 0.22, (OBS.CHANNEL_EAST_X + OBS.CHANNEL_WEST_X) / 2, OBS.CHANNEL_Y + 1.05, OBS.CHANNEL_Z + 1.1, darkStoneMat);

  // State C golden optical beams in shaft & underground channel (initially hidden — NO false dots!)
  const shaftBeamMat = new THREE.MeshBasicMaterial({
    color: "#ffd66b",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const verticalShaftBeamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 15.6, 12), shaftBeamMat);
  verticalShaftBeamMesh.position.set(OBS.HOLE_POS.x, -4.0, OBS.HOLE_POS.z);
  root.add(verticalShaftBeamMesh);

  const horizBeamMat = new THREE.MeshBasicMaterial({
    color: "#ffd66b",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const undergroundBeamMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, chanLen, 12), horizBeamMat);
  undergroundBeamMesh.rotation.z = Math.PI / 2;
  undergroundBeamMesh.position.set((OBS.CHANNEL_EAST_X + OBS.CHANNEL_WEST_X) / 2, OBS.CHANNEL_Y + 0.75, OBS.CHANNEL_Z);
  root.add(undergroundBeamMesh);

  // Steady amber-gold landing point, concentric caustic halo & surface shimmer at West Pool -12m mirror array (P1-06)
  const poolGoldenDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 16, 12),
    new THREE.MeshBasicMaterial({
      color: "#ffbe3b",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  poolGoldenDot.position.set(OBS.CHANNEL_WEST_X, OBS.POOL_FLOOR_Y + 1.1, OBS.POOL_CZ);
  root.add(poolGoldenDot);

  const poolCausticRing = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 2.35, 28),
    new THREE.MeshBasicMaterial({
      color: "#ffd257",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  poolCausticRing.rotation.x = -Math.PI / 2;
  poolCausticRing.position.set(OBS.CHANNEL_WEST_X, OBS.POOL_FLOOR_Y + 0.14, OBS.POOL_CZ);
  root.add(poolCausticRing);

  const poolSurfaceShimmer = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 1.85, 28),
    new THREE.MeshBasicMaterial({
      color: "#ffcb47",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  poolSurfaceShimmer.rotation.x = -Math.PI / 2;
  poolSurfaceShimmer.position.set(OBS.CHANNEL_WEST_X + 0.35, OBS.POOL_WATER_Y - 0.03, OBS.POOL_CZ);
  root.add(poolSurfaceShimmer);

  const poolUnderwaterGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 2.2, 8.8, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: "#ffc947",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  poolUnderwaterGlow.position.set(OBS.CHANNEL_WEST_X + 0.3, -7.6, OBS.POOL_CZ);
  poolUnderwaterGlow.rotation.z = -0.14;
  root.add(poolUnderwaterGlow);

  const poolGoldenLight = new THREE.PointLight("#ffc845", 0, 18, 1.1);
  poolGoldenLight.position.set(OBS.CHANNEL_WEST_X + 0.4, -5.0, OBS.POOL_CZ);
  root.add(poolGoldenLight);

  // =========================================================================
  // 7. NORTH ECHO GALLERY (Shell, Lower Arches, Ramp -> +8m Elevated Walkway)
  // =========================================================================
  // Lower arched colonnade behind courtyard (z = -58.8, x = -40..-12)
  addFloorBox(-40.0, -14.8, -60.4, -56.4, 0.0, 0.4, warmFloorMat);
  for (let cx = -38; cx <= -16; cx += 4.4) {
    addColumn(cx, 0.0, -56.6, 7.6, 0.36, ivoryMat);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.25, 6, 16, Math.PI), trimMat);
    arch.position.set(cx + 2.2, 5.6, -56.6);
    root.add(arch);
  }
  addBox(27.0, 0.6, 4.4, -27.2, 7.7, -58.6, ivoryMat);

  // Walkable ramp climbing 0m (x=-34.0, z=-58.6) -> +8m elevated walkway (x=-17.0, z=-58.6)
  addRamp(-34.0, -17.0, -60.0, -57.2, "x", 0.0, OBS.ECHO_HIGH_Y, 18, warmFloorMat);
  // Also add solid stone landing block connecting West approach (x=-40..-33.8) straight onto Echo ramp foot
  addBox(1.8, 0.4, 3.0, -34.6, -0.2, -58.6, warmFloorMat);
  // Subtle bronze handrail along the Echo Gallery ramp edge
  const echoSlope = Math.atan2(OBS.ECHO_HIGH_Y, 17.0);
  const echoRail = addBox(Math.hypot(17.0, OBS.ECHO_HIGH_Y), 0.14, 0.14, -25.5, 4.9, -57.2, bronzeMat);
  echoRail.rotation.z = echoSlope;
  // +8m elevated walkway connecting ramp top directly to Optics Lab North Maintenance Door (-10.8, +8.0, -52.5)
  addFloorBox(-17.4, -9.2, -60.2, -56.8, OBS.ECHO_HIGH_Y, 0.4, warmFloorMat);
  addFloorBox(-12.2, -9.4, -56.9, OBS.NORTH_DOOR_Z + 0.1, OBS.ECHO_HIGH_Y, 0.4, warmFloorMat);
  // Safety parapets along +8m walkway
  addBox(26.0, 0.95, 0.28, -22.0, OBS.ECHO_HIGH_Y + 0.48, -60.1, trimMat, true, "echo-rail-n");
  addBox(0.28, 0.95, 4.6, -9.4, OBS.ECHO_HIGH_Y + 0.48, -54.8, trimMat, true, "echo-rail-e");
  addBox(0.28, 0.95, 4.6, -12.2, OBS.ECHO_HIGH_Y + 0.48, -54.8, trimMat, true, "echo-rail-w");

  // Static bronze resonance pipes & cross-building shafts grounded cleanly onto stone arcade!
  for (const px of [-33.2, -32.2, -31.2, -21.0, -20.0]) {
    const pipeH = 3.6 + (Math.abs(px) % 3) * 0.7;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, pipeH, 10), bronzeMat);
    pipe.position.set(px, OBS.ECHO_HIGH_Y + pipeH / 2, -59.5);
    root.add(pipe);
    addBox(0.65, 0.3, 0.65, px, OBS.ECHO_HIGH_Y + 0.15, -59.5, trimMat);
  }
  addBox(16.0, 0.34, 0.34, -26.8, OBS.ECHO_HIGH_Y + 1.0, -59.5, bronzeMat);
  addBox(0.34, 1.1, 0.34, -34.6, OBS.ECHO_HIGH_Y + 0.5, -59.5, bronzeMat);
  addBox(0.34, 1.1, 0.34, -19.0, OBS.ECHO_HIGH_Y + 0.5, -59.5, bronzeMat);
  addVine(-24.0, 7.6, -56.2, 2.8);
  addVine(-32.0, 7.6, -56.2, 3.2);

  // =========================================================================
  // 8. DISTANT LANDMARKS (White Tower, Cliff Library, Broken Viaduct, Mountains)
  // =========================================================================
  // Tall Ivory Central Observatory Tower (aligned with Optics Lab Chair 0.78 sightline!)
  const towerG = new THREE.Group();
  towerG.position.set(OBS.WHITE_TOWER.x, OBS.WHITE_TOWER.y, OBS.WHITE_TOWER.z);
  root.add(towerG);
  const tBase = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 7.2, 16, 10), towerWhiteMat);
  tBase.position.y = 8;
  towerG.add(tBase);
  const tMid = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.2, 22, 10), towerWhiteMat);
  tMid.position.y = 26;
  towerG.add(tMid);
  // Glowing / notched upper story (Easter egg detail visible through chair dual bronze rings! P1-02)
  const tNotch = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 5.5, 10), trimMat);
  tNotch.position.y = OBS.WHITE_TOWER_NOTCH_Y;
  towerG.add(tNotch);
  const tGlow = new THREE.Mesh(
    new THREE.SphereGeometry(1.75, 12, 12),
    new THREE.MeshBasicMaterial({ color: "#ffe7a3" }),
  );
  tGlow.position.set(0.6, OBS.WHITE_TOWER_NOTCH_Y, 2.8);
  towerG.add(tGlow);
  const tSpire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 12, 10), towerWhiteMat);
  tSpire.position.y = OBS.WHITE_TOWER_NOTCH_Y + 8.5;
  towerG.add(tSpire);

  // Cliffside Lost Library (NW cliff)
  const libCliff = new THREE.Mesh(new THREE.BoxGeometry(28, 34, 22), cliffMat);
  libCliff.position.set(OBS.CLIFF_LIBRARY.x, 4, OBS.CLIFF_LIBRARY.z);
  root.add(libCliff);
  const libFacade = new THREE.Mesh(new THREE.BoxGeometry(16, 11, 6), towerWhiteMat);
  libFacade.position.set(OBS.CLIFF_LIBRARY.x + 2, 18, OBS.CLIFF_LIBRARY.z + 10);
  root.add(libFacade);
  for (let i = -2; i <= 2; i++) {
    addColumn(OBS.CLIFF_LIBRARY.x + 2 + i * 2.8, 12.5, OBS.CLIFF_LIBRARY.z + 13.2, 9.5, 0.48, trimMat);
  }

  // Giant Broken Stone Viaduct Bridge spanning toward NW valley
  for (let i = 0; i < 3; i++) {
    addBox(3.2, 20, 4.2, OBS.BROKEN_BRIDGE.x - i * 8.5, 1, OBS.BROKEN_BRIDGE.z - i * 5.2, ivoryMat);
    if (i < 2) {
      const span = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.85, 6, 14, Math.PI), ivoryMat);
      span.position.set(OBS.BROKEN_BRIDGE.x - i * 8.5 - 4.25, 9.5, OBS.BROKEN_BRIDGE.z - i * 5.2 - 2.6);
      span.rotation.y = 0.55;
      root.add(span);
    }
  }

  // Layered wide distant mountain ridges framing horizon (gentle silhouettes, never spiky cones)
  for (let i = 0; i < 12; i++) {
    const ang = -Math.PI * 0.92 + (i / 11) * Math.PI * 0.84;
    const dist = 114 + (i % 3) * 18;
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(18 + (i % 3) * 8, 42 + (i % 4) * 10, 32 + (i % 3) * 14, 7),
      ridgeMat,
    );
    m.position.set(OBS.CX + Math.cos(ang) * dist, 3, OBS.CZ + Math.sin(ang) * dist);
    root.add(m);
  }

  return {
    root,
    floorZones,
    occluderMeshes,
    waterMeshes,
    exteriorRing,
    waterwheel,
    opticsAmbientLight,
    undergroundBeamMesh,
    verticalShaftBeamMesh,
    poolGoldenDot,
    poolUnderwaterGlow,
    poolGoldenLight,
    foliageGroups,
    updateDynamic(dt, elapsed, opts) {
      // Gentle slow rotation on Optics Lab exterior astronomical ring
      exteriorRing.rotation.x += dt * 0.14;
      // Subtle organic breeze sway on hanging vines
      for (let i = 0; i < foliageGroups.length; i++) {
        foliageGroups[i].rotation.z = Math.sin(elapsed * 0.9 + i) * 0.035;
      }
      // Indoor ambient light smoothly follows blinds & stone wall state
      opticsAmbientLight.intensity = 0.65 + opts.indoorLightLevel * 2.1;

      // Underground shaft & pool golden dot (driven ONLY by live optical result!)
      const shaftMat = verticalShaftBeamMesh.material as THREE.MeshBasicMaterial;
      const horizMat = undergroundBeamMesh.material as THREE.MeshBasicMaterial;
      const dotMat = poolGoldenDot.material as THREE.MeshBasicMaterial;
      const uwMat = poolUnderwaterGlow.material as THREE.MeshBasicMaterial;
      const causticMat = poolCausticRing.material as THREE.MeshBasicMaterial;
      const shimmerMat = poolSurfaceShimmer.material as THREE.MeshBasicMaterial;

      const targetShaft = opts.holeShaftLit ? 0.68 : 0;
      const targetChannel = opts.undergroundChannelActive ? 0.72 : 0;
      const targetDot = opts.poolGoldenPointActive ? 0.96 : 0;
      const targetUw = opts.poolGoldenPointActive ? 0.36 : 0;
      const targetCaustic = opts.poolGoldenPointActive ? 0.72 : 0;
      const targetShimmer = opts.poolGoldenPointActive ? 0.42 + Math.sin(elapsed * 2.2) * 0.06 : 0;

      shaftMat.opacity += (targetShaft - shaftMat.opacity) * Math.min(1, dt * 6);
      horizMat.opacity += (targetChannel - horizMat.opacity) * Math.min(1, dt * 5);
      dotMat.opacity += (targetDot - dotMat.opacity) * Math.min(1, dt * 4);
      uwMat.opacity += (targetUw - uwMat.opacity) * Math.min(1, dt * 4);
      causticMat.opacity += (targetCaustic - causticMat.opacity) * Math.min(1, dt * 4);
      shimmerMat.opacity += (targetShimmer - shimmerMat.opacity) * Math.min(1, dt * 4);
      poolGoldenLight.intensity +=
        ((opts.poolGoldenPointActive ? 4.2 : 0) - poolGoldenLight.intensity) * Math.min(1, dt * 4);
    },
  };
}
