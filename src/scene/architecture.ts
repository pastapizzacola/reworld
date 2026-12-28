// Architectural ruins, water basins, foliage, skylight shafts & AABB colliders
import * as THREE from "three";
import type { TextureBundle } from "../textures";

export interface Collider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  active: boolean;
}

export interface WorldArchitecture {
  root: THREE.Group;
  colliders: Collider[];
  waterMeshes: THREE.Mesh[];
  silverConduits: THREE.Mesh[];
  forecourtLeftDoor: THREE.Mesh;
  forecourtRightDoor: THREE.Mesh;
  forecourtDoorCollider: Collider;
  scriptoriumDoor: THREE.Mesh;
  scriptoriumDoorCollider: Collider;
  sanctumLeftDoor: THREE.Mesh;
  sanctumRightDoor: THREE.Mesh;
  sanctumDoorCollider: Collider;
  e0SideDoor: THREE.Mesh;
  e0SideDoorCollider: Collider;
  e0SeamGlow: THREE.Mesh;
  wellLiftDoor: THREE.Mesh;
  wellLiftDoorCollider: Collider;
  silverTreeGroup: THREE.Group;
  silverTreeLeaves: THREE.Mesh[];
  silverTreeGlow: THREE.Sprite;
  sanctumLight: THREE.PointLight;
  galleryLight: THREE.PointLight;
  lensCrystal: THREE.Mesh;
  lensGlow: THREE.Sprite;
  updateDynamic(
    dt: number,
    elapsed: number,
    state: {
      forecourtGateOpen: boolean;
      scriptoriumDoorOpen: boolean;
      sanctumDoorOpen: boolean;
      lightBeamSolved: boolean;
      silverSightAwakened: boolean;
      astrolabeSolved: boolean;
      e0SideDoorOpen: boolean;
      canOpenE0: boolean;
      liftUnlocked: boolean;
      silverBlend: number;
    },
  ): void;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

function addColumn(
  parent: THREE.Object3D,
  x: number,
  z: number,
  height: number,
  stoneMat: THREE.Material,
  trimMat: THREE.Material,
  r = 0.42,
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  // Base plinth
  addBox(g, r * 2.5, 0.34, r * 2.5, 0, 0.17, 0, stoneMat);
  // Fluted-feel cylindrical shaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.88, r, height - 0.68, 12),
    stoneMat,
  );
  shaft.position.y = height / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);
  // Capital
  addBox(g, r * 2.4, 0.34, r * 2.4, 0, height - 0.17, 0, trimMat);
  parent.add(g);
}

function addFernCluster(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  scale = 1,
  seed = 1,
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  const leafColors = ["#517746", "#648b53", "#46683e"];
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshLambertMaterial({
      color: leafColors[(i + seed) % leafColors.length],
      side: THREE.DoubleSide,
    });
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 4), mat);
    const angle = (i / 6) * Math.PI * 2 + seed * 0.5;
    blade.position.set(Math.cos(angle) * 0.18, 0.24, Math.sin(angle) * 0.18);
    blade.rotation.z = -Math.cos(angle) * 0.82;
    blade.rotation.x = Math.sin(angle) * 0.82;
    g.add(blade);
  }
  parent.add(g);
}

function addCypress(
  parent: THREE.Object3D,
  x: number,
  z: number,
  h = 6.2,
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 1.4, 7),
    new THREE.MeshLambertMaterial({ color: "#6a5240" }),
  );
  trunk.position.y = 0.7;
  g.add(trunk);
  const foliageMat = new THREE.MeshLambertMaterial({
    color: "#3f6544",
    flatShading: true,
  });
  for (let i = 0; i < 3; i++) {
    const tier = new THREE.Mesh(
      new THREE.ConeGeometry(1.05 - i * 0.24, h * (0.48 - i * 0.08), 8),
      foliageMat,
    );
    tier.position.y = 1.9 + i * (h * 0.22);
    tier.castShadow = true;
    g.add(tier);
  }
  parent.add(g);
}

function addHangingVine(
  parent: THREE.Object3D,
  x: number,
  topY: number,
  z: number,
  len: number,
): void {
  const stemMat = new THREE.MeshLambertMaterial({ color: "#436038" });
  const leafPalette = ["#4d7843", "#628e50", "#3e6437"];
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.015, len, 5),
    stemMat,
  );
  stem.position.set(x, topY - len / 2, z);
  parent.add(stem);

  const count = Math.max(5, Math.floor(len / 0.28));
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const mat = new THREE.MeshLambertMaterial({
      color: leafPalette[i % leafPalette.length],
      side: THREE.DoubleSide,
    });
    const leaf = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11 + (1 - t) * 0.05, 0),
      mat,
    );
    const side = i % 2 === 0 ? 1 : -1;
    leaf.position.set(
      x + side * (0.06 + Math.sin(i * 1.9) * 0.05),
      topY - t * len,
      z + Math.cos(i * 2.1) * 0.05,
    );
    leaf.scale.set(1.3, 0.45, 0.8);
    leaf.rotation.set(0.3, i * 0.8, side * 0.5);
    parent.add(leaf);
  }
}

function addSunbeamShaft(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  topR: number,
  botR: number,
  height: number,
  color = "#fff1c7",
  opacity = 0.095,
  tiltX = 0.22,
  tiltZ = -0.18,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(topR, botR, height, 18, 1, true),
    mat,
  );
  shaft.position.set(x, y, z);
  shaft.rotation.set(tiltX, 0, tiltZ);
  parent.add(shaft);
  return shaft;
}

export function buildArchitecture(
  scene: THREE.Scene,
  tex: TextureBundle,
): WorldArchitecture {
  const root = new THREE.Group();
  scene.add(root);

  const colliders: Collider[] = [];
  const waterMeshes: THREE.Mesh[] = [];
  const silverConduits: THREE.Mesh[] = [];

  const pushWall = (
    id: string,
    w: number,
    h: number,
    d: number,
    x: number,
    z: number,
    mat: THREE.Material,
    collide = true,
  ) => {
    const mesh = addBox(root, w, h, d, x, h / 2, z, mat);
    if (collide) {
      colliders.push({
        id,
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        active: true,
      });
    }
    return mesh;
  };

  // Cohesive warm limestone, travertine, moss, bronze, and silver palette
  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.travertine,
    roughness: 0.82,
    metalness: 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: tex.limestone,
    roughness: 0.86,
    metalness: 0.03,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: "#e2d6be",
    roughness: 0.74,
    metalness: 0.05,
  });
  const darkSlateMat = new THREE.MeshStandardMaterial({
    color: "#334357",
    roughness: 0.6,
    metalness: 0.18,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    map: tex.mossStone,
    roughness: 0.92,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    map: tex.bronze,
    roughness: 0.38,
    metalness: 0.72,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    map: tex.silver,
    roughness: 0.25,
    metalness: 0.85,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    map: tex.water,
    color: "#6bc1cb",
    roughness: 0.14,
    metalness: 0.15,
    transparent: true,
    opacity: 0.84,
  });

  // Outer grassy meadow terrain extending beyond ruins for open horizon
  const meadow = new THREE.Mesh(
    new THREE.CircleGeometry(95, 36),
    new THREE.MeshLambertMaterial({ color: "#769168" }),
  );
  meadow.rotation.x = -Math.PI / 2;
  meadow.position.y = -0.18;
  meadow.receiveShadow = true;
  root.add(meadow);

  // Subtle distant mountain silhouettes for atmospheric perspective
  const hillMat = new THREE.MeshLambertMaterial({ color: "#7e95a3", flatShading: true });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const dist = 62 + (i % 3) * 10;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(16 + (i % 4) * 5, 18 + (i % 3) * 8, 6),
      hillMat,
    );
    hill.position.set(Math.cos(a) * dist, 7, Math.sin(a) * dist - 4);
    root.add(hill);
  }

  // Cypress trees framing the sunlit courtyard exterior
  addCypress(root, -12, 13, 8.2);
  addCypress(root, 12.2, 12, 7.4);
  addCypress(root, -13, 5, 6.8);
  addCypress(root, 13, 4.5, 9.0);
  addCypress(root, 14.5, -4, 7.5);
  addCypress(root, -22.5, -1, 8.0);
  addCypress(root, -22.5, -9, 7.2);

  // =========================================================================
  // ROOM 1: 晨光前庭 (Forecourt)  x: -9..9, z: 2..16
  // =========================================================================
  const f1 = tex.travertine.clone();
  f1.needsUpdate = true;
  f1.repeat.set(4, 3.5);
  const f1Floor = addBox(
    root,
    18.8,
    0.3,
    14.6,
    0,
    -0.15,
    9,
    new THREE.MeshStandardMaterial({ map: f1, roughness: 0.8 }),
    false,
    true,
  );
  f1Floor.receiveShadow = true;

  // Low courtyard outer balustrade walls (open to bright blue sky!)
  pushWall("f1-south", 18.8, 2.2, 0.7, 0, 16.0, wallMat);
  pushWall("f1-west", 0.7, 3.6, 14.6, -9.0, 9.0, wallMat);
  pushWall("f1-east", 0.7, 3.6, 14.6, 9.0, 9.0, wallMat);
  // Decorative colonnade columns along courtyard sides
  for (const z of [4.8, 8.6, 12.4]) {
    addColumn(root, -7.8, z, 5.2, wallMat, trimMat);
    addColumn(root, 7.8, z, 5.2, wallMat, trimMat);
  }
  // Open-air stone cornice beams crowning the colonnades
  addBox(root, 1.3, 0.55, 13.8, -7.8, 5.48, 9.0, trimMat);
  addBox(root, 1.3, 0.55, 13.8, 7.8, 5.48, 9.0, trimMat);

  // Symmetrical shallow turquoise reflecting basins flanking the central causeway
  for (const sx of [-4.2, 4.2]) {
    // Low stone rim
    addBox(root, 3.2, 0.18, 5.6, sx, 0.09, 10.2, trimMat);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.1), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(sx, 0.19, 10.2);
    root.add(water);
    waterMeshes.push(water);
  }

  // Ornamental central stone runner leading directly to Sundial -> Gate
  addBox(root, 2.8, 0.04, 13.2, 0, 0.02, 8.8, trimMat, false, true);

  // Silver Lens Stand ornament (awakens soft glow when P1 completes)
  addBox(root, 1.1, 0.9, 1.1, -4.4, 0.45, 5.0, darkSlateMat);
  addBox(root, 1.26, 0.14, 1.26, -4.4, 0.97, 5.0, bronzeMat);
  const lensCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({
      color: "#c8e0ff",
      emissive: "#6ca6df",
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.3,
    }),
  );
  lensCrystal.position.set(-4.4, 1.48, 5.0);
  root.add(lensCrystal);
  const lensGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: "#a9d8ff",
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lensGlow.position.set(-4.4, 1.48, 5.0);
  lensGlow.scale.setScalar(1.8);
  root.add(lensGlow);

  // Courtyard lush greenery & mossy corners
  addFernCluster(root, -6.9, 0, 14.5, 1.25, 1);
  addFernCluster(root, 6.8, 0, 14.4, 1.35, 2);
  addFernCluster(root, -6.8, 0, 3.6, 1.15, 3);
  addFernCluster(root, 6.8, 0, 3.4, 1.2, 4);
  addFernCluster(root, -2.5, 0, 6.8, 0.8, 5);
  addFernCluster(root, 2.5, 0, 6.8, 0.85, 6);
  addHangingVine(root, -7.2, 5.2, 6.2, 2.4);
  addHangingVine(root, 7.2, 5.2, 10.6, 2.8);
  addHangingVine(root, -2.8, 5.9, 2.4, 2.2);
  addHangingVine(root, 3.2, 5.9, 2.4, 2.6);

  // Partition wall between Forecourt & Gallery (z = 2.0) with lower flank walls so sunlit sky & cypresses frame the gate!
  pushWall("f1-north-L", 7.6, 4.6, 0.9, -5.45, 2.0, wallMat);
  pushWall("f1-north-R", 7.6, 4.6, 0.9, 5.45, 2.0, wallMat);
  addBox(root, 7.8, 0.34, 1.1, -5.45, 4.77, 2.0, trimMat);
  addBox(root, 7.8, 0.34, 1.1, 5.45, 4.77, 2.0, trimMat);
  // Monumental central gate portal + stepped pediment + bronze-silver medallion crest
  addBox(root, 0.72, 5.4, 1.25, -2.02, 2.7, 2.0, trimMat);
  addBox(root, 0.72, 5.4, 1.25, 2.02, 2.7, 2.0, trimMat);
  addBox(root, 4.9, 1.25, 1.32, 0, 5.05, 2.0, trimMat);
  addBox(root, 3.6, 0.52, 1.15, 0, 5.9, 2.0, trimMat);
  addBox(root, 2.1, 0.38, 1.0, 0, 6.32, 2.0, mossMat);
  const crestRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.06, 8, 24),
    bronzeMat,
  );
  crestRing.position.set(0, 5.12, 2.7);
  root.add(crestRing);
  const crestCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    silverMat,
  );
  crestCore.position.set(0, 5.12, 2.72);
  root.add(crestCore);
  // Tall distant cypresses peeking gracefully above the courtyard flank walls
  addCypress(root, -6.2, -0.4, 8.8);
  addCypress(root, 6.4, -0.4, 8.4);
  // Soft volumetric golden sunbeam falling diagonally across the Sundial Pedestal
  addSunbeamShaft(root, 0.4, 4.5, 8.2, 0.85, 2.25, 9.4, "#fff2cc", 0.095, 0.16, -0.22);

  // Monumental sliding Forecourt Gate leaves (鏡紋石門)
  const forecourtLeftDoor = addBox(root, 1.68, 4.2, 0.42, -0.84, 2.1, 2.0, darkSlateMat);
  const forecourtRightDoor = addBox(root, 1.68, 4.2, 0.42, 0.84, 2.1, 2.0, darkSlateMat);
  // Decorative bronze edging on gate leaves
  const lEdge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.9, 0.52), bronzeMat);
  lEdge.position.set(0.78, 0, 0);
  forecourtLeftDoor.add(lEdge);
  const rEdge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.9, 0.52), bronzeMat);
  rEdge.position.set(-0.78, 0, 0);
  forecourtRightDoor.add(rEdge);

  const forecourtDoorCollider: Collider = {
    id: "door-forecourt",
    minX: -1.7,
    maxX: 1.7,
    minZ: 1.55,
    maxZ: 2.45,
    active: true,
  };
  colliders.push(forecourtDoorCollider);

  // =========================================================================
  // ROOM 2: 鏡影迴廊 (Hall of Reflections)  x: -11..11, z: -12..2
  // =========================================================================
  addBox(root, 22.8, 0.3, 14.8, 0, -0.15, -5.0, floorMat, false, true);
  // Outer walls
  pushWall("f2-east", 0.8, 6.4, 14.8, 11.0, -5.0, wallMat);
  pushWall("f2-south-L", 2.0, 6.2, 0.8, -10.2, 2.0, wallMat);
  pushWall("f2-south-R", 2.0, 6.2, 0.8, 10.2, 2.0, wallMat);

  // West wall with Scriptorium archway gap (z: -6.6..-3.4)
  pushWall("f2-west-N", 0.8, 6.4, 5.8, -11.0, -9.5, wallMat);
  pushWall("f2-west-S", 0.8, 6.4, 5.8, -11.0, -0.5, wallMat);
  addBox(root, 1.1, 2.4, 3.8, -11.0, 5.2, -5.0, trimMat);
  const scriptoriumDoor = addBox(root, 0.4, 4.0, 3.2, -11.0, 2.0, -5.0, darkSlateMat);
  const scriptoriumDoorCollider: Collider = {
    id: "door-scriptorium",
    minX: -11.4,
    maxX: -10.6,
    minZ: -6.65,
    maxZ: -3.35,
    active: true,
  };
  colliders.push(scriptoriumDoorCollider);

  // North wall between Gallery and Sanctum (z = -12.0), central gap (-1.85..1.85)
  pushWall("f2-north-L", 9.6, 6.6, 0.9, -6.65, -12.0, wallMat);
  pushWall("f2-north-R", 9.6, 6.6, 0.9, 6.65, -12.0, wallMat);
  addBox(root, 4.8, 2.2, 1.25, 0, 5.5, -12.0, trimMat);
  const sanctumLeftDoor = addBox(root, 1.88, 4.4, 0.46, -0.94, 2.2, -12.0, darkSlateMat);
  const sanctumRightDoor = addBox(root, 1.88, 4.4, 0.46, 0.94, 2.2, -12.0, darkSlateMat);
  const sanctumDoorCollider: Collider = {
    id: "door-sanctum",
    minX: -1.9,
    maxX: 1.9,
    minZ: -12.45,
    maxZ: -11.55,
    active: true,
  };
  colliders.push(sanctumDoorCollider);

  // Skylight vaulted ribs overhead (leaving open sky strips so sunlight pours in brightly!)
  for (const x of [-7.5, -3.2, 3.2, 7.5]) {
    addBox(root, 0.75, 0.55, 14.0, x, 6.25, -5.0, trimMat);
    addColumn(root, x, -10.8, 6.0, wallMat, trimMat, 0.36);
    addColumn(root, x, 0.8, 6.0, wallMat, trimMat, 0.36);
  }
  // Partial roof eaves so room feels richly interior while still luminous
  addBox(root, 22.8, 0.35, 3.6, 0, 6.55, 0.2, trimMat, false, true);
  addBox(root, 22.8, 0.35, 3.6, 0, 6.55, -10.2, trimMat, false, true);

  // Shallow reflecting channel along z = -8.4 with central stone bridge
  for (const sx of [-6.0, 6.0]) {
    addBox(root, 7.6, 0.14, 1.5, sx, 0.07, -8.4, trimMat);
    const ch = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.1), waterMat);
    ch.rotation.x = -Math.PI / 2;
    ch.position.set(sx, 0.15, -8.4);
    root.add(ch);
    waterMeshes.push(ch);
  }
  addBox(root, 4.4, 0.06, 2.2, 0, 0.03, -8.4, trimMat, false, true);

  // Silver floor conduit lines leading from Forecourt -> Mirrors -> Receptor -> Sanctum
  const conduitMat = new THREE.MeshBasicMaterial({
    color: "#a9d8ff",
    transparent: true,
    opacity: 0.22,
  });
  const addConduit = (w: number, d: number, x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), conduitMat.clone());
    m.position.set(x, 0.02, z);
    root.add(m);
    silverConduits.push(m);
  };
  addConduit(0.14, 5.4, 0, 5.0);
  addConduit(0.14, 12.6, 0, -5.0);
  addConduit(6.6, 0.12, 0, -5.0);
  addConduit(0.12, 5.8, -3.2, -7.8);

  // Subtle Silver-Sight-only geometric runes on Hall of Reflections north arch & pillars
  const addSilverRune = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({
        color: "#a9d8ff",
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    m.position.set(x, y, z);
    root.add(m);
    silverConduits.push(m);
  };
  for (const x of [-3.2, 3.2]) {
    addSilverRune(0.08, 3.8, 0.08, x, 2.6, -10.4);
    addSilverRune(0.5, 0.08, 0.08, x, 3.6, -10.4);
  }
  addSilverRune(3.8, 0.09, 0.08, 0, 4.55, -11.45);
  const archHalo = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.045, 6, 28),
    new THREE.MeshBasicMaterial({
      color: "#dcebff",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  archHalo.position.set(0, 5.15, -11.45);
  root.add(archHalo);
  silverConduits.push(archHalo);
  // Volumetric skylight shaft pouring into Gallery center
  addSunbeamShaft(root, 0.0, 3.6, -5.0, 1.35, 2.9, 7.6, "#fff2cf", 0.075, 0.08, -0.14);

  const galleryLight = new THREE.PointLight("#ffefd2", 1.8, 22, 1.2);
  galleryLight.position.set(0, 4.8, -5.0);
  root.add(galleryLight);

  addFernCluster(root, 9.6, 0, -1.0, 1.15, 2);
  addFernCluster(root, -9.6, 0, -10.4, 1.2, 5);
  addHangingVine(root, 4.5, 6.2, -10.8, 2.0);
  addHangingVine(root, -5.8, 6.2, 0.8, 1.9);

  // =========================================================================
  // ROOM 3: 星環書庫 (Scriptorium)  x: -20..-11, z: -10..0
  // =========================================================================
  addBox(root, 9.8, 0.3, 10.8, -15.5, -0.15, -5.0, floorMat, false, true);
  pushWall("f3-west", 0.8, 5.8, 10.8, -20.0, -5.0, wallMat);
  pushWall("f3-north", 9.8, 5.8, 0.8, -15.5, -10.0, wallMat);
  pushWall("f3-south", 9.8, 5.8, 0.8, -15.5, 0.0, wallMat);

  // Partial roof ring with sunlit oculus directly over the reading room
  addBox(root, 9.8, 0.35, 3.0, -15.5, 5.8, -8.5, trimMat);
  addBox(root, 9.8, 0.35, 3.0, -15.5, 5.8, -1.5, trimMat);
  addBox(root, 2.8, 0.35, 4.6, -18.8, 5.8, -5.0, trimMat);
  addColumn(root, -12.2, -8.8, 5.5, wallMat, trimMat, 0.34);
  addColumn(root, -12.2, -1.2, 5.5, wallMat, trimMat, 0.34);
  addColumn(root, -18.8, -8.8, 5.5, wallMat, trimMat, 0.34);
  addColumn(root, -18.8, -1.2, 5.5, wallMat, trimMat, 0.34);
  addFernCluster(root, -18.6, 0, -8.4, 1.1, 3);
  addFernCluster(root, -18.6, 0, -1.6, 1.1, 7);
  addHangingVine(root, -16.8, 5.6, -3.2, 1.8);
  addHangingVine(root, -14.2, 5.6, -7.2, 1.6);

  const scriptoriumLight = new THREE.PointLight("#fff2d6", 1.5, 16, 1.3);
  scriptoriumLight.position.set(-15.5, 4.2, -5.0);
  root.add(scriptoriumLight);

  // =========================================================================
  // ROOM 4: 銀樹聖壇 (Silver Tree Sanctum)  x: -10..10, z: -26..-12
  // =========================================================================
  addBox(root, 20.8, 0.3, 14.8, 0, -0.15, -19.0, floorMat, false, true);
  // Circular sculpted marble floor dais
  const dais1 = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 7.6, 0.14, 24),
    trimMat,
  );
  dais1.position.set(0, 0.07, -19.4);
  dais1.receiveShadow = true;
  root.add(dais1);

  const dais2 = new THREE.Mesh(
    new THREE.CylinderGeometry(4.4, 4.7, 0.14, 24),
    darkSlateMat,
  );
  dais2.position.set(0, 0.18, -19.4);
  dais2.receiveShadow = true;
  root.add(dais2);

  // Outer Sanctum perimeter walls (West wall split for E0 secret side door at z: -20.8..-17.6)
  pushWall("f4-north", 20.8, 7.6, 0.9, 0, -26.0, wallMat);
  pushWall("f4-west-N", 0.9, 7.6, 5.2, -10.0, -23.4, wallMat);
  pushWall("f4-west-S", 0.9, 7.6, 5.6, -10.0, -14.8, wallMat);
  addBox(root, 1.1, 2.8, 3.6, -10.0, 6.2, -19.2, trimMat);
  const e0SideDoor = addBox(root, 0.44, 4.8, 3.2, -10.0, 2.4, -19.2, darkSlateMat);
  const e0SideDoorCollider: Collider = {
    id: "door-e0-side",
    minX: -10.45,
    maxX: -9.55,
    minZ: -20.85,
    maxZ: -17.55,
    active: true,
  };
  colliders.push(e0SideDoorCollider);
  // Subtle silver seam glowing on the Sanctum side ONLY when canOpenE0 && silverSight active
  const e0SeamGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.14, 4.1),
    new THREE.MeshBasicMaterial({
      color: "#8fe1d3",
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  e0SeamGlow.rotation.y = Math.PI / 2;
  e0SeamGlow.position.set(-9.72, 2.1, -19.2);
  root.add(e0SeamGlow);
  pushWall("f4-east", 0.9, 7.6, 14.8, 10.0, -19.0, wallMat);

  // =========================================================================
  // ROOM 5: 無聲觀測庭 (Silent Observation Court)  x: -24..-10, z: -28..-12
  // =========================================================================
  const pushStaticWall = (w: number, h: number, d: number, x: number, z: number, mat: THREE.Material) => {
    const mesh = addBox(root, w, h, d, x, h / 2, z, mat, false, true);
    colliders.push({
      id: `cwall-${x}-${z}`,
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      active: true,
    });
    return mesh;
  };
  const courtFloorMat = new THREE.MeshStandardMaterial({
    color: "#ebe5d8",
    roughness: 0.85,
    metalness: 0.02,
  });
  addBox(root, 14.4, 0.3, 16.4, -17.0, -0.15, -20.0, courtFloorMat, false, true);
  pushStaticWall(14.4, 4.2, 0.8, -17.0, -28.0, wallMat);
  pushStaticWall(14.4, 4.2, 0.8, -17.0, -12.0, wallMat);
  // West partition connecting ONLY to Exposure Room (z=-25); Float Well entry is strictly gated by wellLiftDoor
  pushStaticWall(0.8, 5.2, 1.4, -24.0, -27.3, wallMat);
  pushStaticWall(0.8, 5.2, 11.2, -24.0, -17.6, wallMat);
  addBox(root, 1.0, 1.4, 3.0, -24.0, 4.5, -25.0, trimMat, false, true);

  // Shallow cyan observation channel running across the sunlit courtyard
  addBox(root, 11.4, 0.12, 1.8, -17.0, 0.06, -19.2, trimMat);
  const courtWater = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 1.4), waterMat);
  courtWater.rotation.x = -Math.PI / 2;
  courtWater.position.set(-17.0, 0.13, -19.2);
  root.add(courtWater);
  waterMeshes.push(courtWater);

  // 12 carved square shadow plaques + 13th dry empty spot along north terrace
  for (let i = 0; i < 13; i++) {
    const px = -22.2 + i * 0.88;
    const is13th = i === 12;
    const tile = addBox(
      root,
      0.56,
      is13th ? 0.05 : 0.1,
      0.56,
      px,
      is13th ? 0.025 : 0.05,
      -26.2,
      is13th ? darkSlateMat : bronzeMat,
      false,
      true,
    );
    if (is13th) {
      const outline = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.31, 4),
        new THREE.MeshBasicMaterial({ color: "#8fe1d3", side: THREE.DoubleSide }),
      );
      outline.rotation.x = -Math.PI / 2;
      outline.rotation.z = Math.PI / 4;
      outline.position.set(px, 0.06, -26.2);
      root.add(outline);
    }
    void tile;
  }

  // Distant White Tower silhouette rising beyond the court wall (Chapter 1 landmark)
  const whiteTower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 2.3, 22, 8),
    new THREE.MeshLambertMaterial({ color: "#eef2f4" }),
  );
  whiteTower.position.set(-40, 11, -36);
  root.add(whiteTower);
  const towerBand = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.18, 6, 16),
    new THREE.MeshBasicMaterial({ color: "#8fe1d3" }),
  );
  towerBand.rotation.x = Math.PI / 2;
  towerBand.position.set(-40, 13.5, -36);
  root.add(towerBand);
  addFernCluster(root, -12.0, 0, -26.4, 1.2, 2);
  addFernCluster(root, -22.2, 0, -13.6, 1.2, 4);
  addCypress(root, -16, -31.5, 8.6);
  addSunbeamShaft(root, -17.0, 4.6, -21.2, 1.6, 3.2, 9.2, "#fff5db", 0.09, 0.12, -0.14);

  // =========================================================================
  // ROOM 6: 曝光室 (Exposure Chamber)  x: -36..-24, z: -30..-20
  // =========================================================================
  addBox(root, 12.6, 0.3, 10.6, -30.0, -0.15, -25.0, floorMat, false, true);
  pushStaticWall(12.6, 5.4, 0.8, -30.0, -30.0, wallMat);
  pushStaticWall(0.8, 5.4, 10.6, -36.0, -25.0, wallMat);
  // South divider between Exposure Room & Float Well with central lift doorway (x: -31.6..-28.4)
  pushStaticWall(4.6, 5.4, 0.8, -33.7, -20.0, wallMat);
  pushStaticWall(4.6, 5.4, 0.8, -26.3, -20.0, wallMat);
  addBox(root, 3.8, 1.4, 1.0, -30.0, 4.7, -20.0, trimMat, false, true);
  const wellLiftDoor = addBox(root, 3.2, 4.0, 0.4, -30.0, 2.0, -20.0, darkSlateMat, false, true);
  const wellLiftDoorCollider: Collider = {
    id: "door-well-lift",
    minX: -31.65,
    maxX: -28.35,
    minZ: -20.45,
    maxZ: -19.55,
    active: true,
  };
  colliders.push(wellLiftDoorCollider);
  // Lightweight emissive skylight aperture (no extra per-pixel PointLight cost)
  const exposureAperture = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 3.6),
    new THREE.MeshBasicMaterial({ color: "#fff1cc", side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
  );
  exposureAperture.rotation.x = Math.PI / 2;
  exposureAperture.position.set(-30.0, 5.35, -25.0);
  root.add(exposureAperture);
  addSunbeamShaft(root, -30.0, 3.2, -26.4, 1.2, 2.4, 5.8, "#fff1cc", 0.08, 0.06, 0.0);

  // =========================================================================
  // ROOM 7: 下層浮井 (Lower Float Well)  x: -36..-24, z: -20..-12
  // =========================================================================
  addBox(root, 12.6, 0.3, 8.6, -30.0, -0.15, -16.0, darkSlateMat, false, true);
  pushStaticWall(0.8, 5.4, 8.6, -36.0, -16.0, wallMat);
  pushStaticWall(12.6, 5.4, 0.8, -30.0, -12.0, wallMat);
  // Central glowing turquoise water shaft
  addBox(root, 3.8, 0.28, 3.8, -30.0, 0.14, -16.2, trimMat, false, true);
  const wellWater = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), waterMat);
  wellWater.rotation.x = -Math.PI / 2;
  wellWater.position.set(-30.0, 0.29, -16.2);
  root.add(wellWater);
  waterMeshes.push(wellWater);
  // Lightweight emissive cyan rim glow around Float Well shaft (no extra PointLight)
  const wellRimGlow = new THREE.Mesh(
    new THREE.RingGeometry(1.72, 2.02, 4),
    new THREE.MeshBasicMaterial({ color: "#8fe1d3", side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
  );
  wellRimGlow.rotation.x = -Math.PI / 2;
  wellRimGlow.rotation.z = Math.PI / 4;
  wellRimGlow.position.set(-30.0, 0.31, -16.2);
  root.add(wellRimGlow);
  addSunbeamShaft(root, -30.0, 2.8, -16.2, 1.3, 2.2, 5.4, "#8fe1d3", 0.085, 0.0, 0.0);

  // Grand rotunda columns encircling the oculus
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const cx = Math.cos(a) * 7.8;
    const cz = -19.2 + Math.sin(a) * 5.6;
    addColumn(root, cx, cz, 7.2, wallMat, trimMat, 0.42);
  }
  // Open ring skylight crown overhead
  const oculusRing = new THREE.Mesh(
    new THREE.TorusGeometry(5.6, 0.52, 8, 28),
    trimMat,
  );
  oculusRing.rotation.x = Math.PI / 2;
  oculusRing.position.set(0, 7.4, -19.2);
  root.add(oculusRing);

  // Sculpted crystalline Silver Tree rising behind the Astrolabe
  const silverTreeGroup = new THREE.Group();
  silverTreeGroup.position.set(0, 0.24, -22.8);
  root.add(silverTreeGroup);

  const trunkMat = silverMat.clone();
  const mainTrunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.62, 4.6, 10),
    trunkMat,
  );
  mainTrunk.position.y = 2.3;
  mainTrunk.castShadow = true;
  silverTreeGroup.add(mainTrunk);

  const silverTreeLeaves: THREE.Mesh[] = [];
  const branchDirs = [
    [-1.6, 4.6, 0.6],
    [1.7, 4.8, 0.4],
    [-2.4, 5.4, -0.4],
    [2.3, 5.6, -0.5],
    [0.0, 5.9, -0.8],
    [-0.9, 5.3, 1.3],
    [1.1, 5.1, 1.2],
  ];
  for (let i = 0; i < branchDirs.length; i++) {
    const [bx, by, bz] = branchDirs[i];
    const end = new THREE.Vector3(bx, by, bz);
    const start = new THREE.Vector3(0, 3.2 + (i % 2) * 0.4, 0);
    const dir = end.clone().sub(start);
    const limb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.16, dir.length(), 7),
      trunkMat,
    );
    limb.position.copy(start).lerp(end, 0.5);
    limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    silverTreeGroup.add(limb);

    // Translucent crystal canopy clusters (dormant muted silver -> blooming radiant ice-blue!)
    const leafMat = new THREE.MeshStandardMaterial({
      color: "#c6dcf5",
      emissive: "#6ca6df",
      emissiveIntensity: 0.18,
      roughness: 0.18,
      metalness: 0.35,
      transparent: true,
      opacity: 0.62,
    });
    const cluster = new THREE.Mesh(new THREE.OctahedronGeometry(0.72 + (i % 3) * 0.18, 1), leafMat);
    cluster.position.copy(end);
    cluster.scale.set(1.25, 0.78, 1.15);
    silverTreeGroup.add(cluster);
    silverTreeLeaves.push(cluster);
  }

  const silverTreeGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color: "#dcebff",
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  silverTreeGlow.position.set(0, 5.2, 0);
  silverTreeGlow.scale.setScalar(5.5);
  silverTreeGroup.add(silverTreeGlow);

  // Subtle decorative roots curving across the dais
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const rootBeam = addBox(root, 0.26, 0.08, 3.6, Math.cos(a) * 1.4, 0.22, -22.2 + Math.sin(a) * 1.2, silverMat, false, true);
    rootBeam.rotation.y = a;
  }

  const sanctumLight = new THREE.PointLight("#dcebff", 2.0, 26, 1.1);
  sanctumLight.position.set(0, 5.4, -19.2);
  root.add(sanctumLight);
  // Radiant oculus sunbeam bathing the Silver Axis Astrolabe & blooming Silver Tree
  addSunbeamShaft(root, 0, 4.4, -20.4, 1.85, 3.6, 9.2, "#dcebff", 0.11, 0.04, 0.0);

  addFernCluster(root, -7.2, 0, -24.2, 1.4, 1);
  addFernCluster(root, 7.2, 0, -24.2, 1.35, 3);
  addFernCluster(root, -7.8, 0, -13.6, 1.15, 5);
  addFernCluster(root, 7.8, 0, -13.6, 1.15, 2);

  // Smooth door animation state
  let forecourtOpenLerp = 0;
  let scriptoriumOpenLerp = 0;
  let sanctumOpenLerp = 0;
  let e0OpenLerp = 0;
  let wellLiftLerp = 0;

  return {
    root,
    colliders,
    waterMeshes,
    silverConduits,
    forecourtLeftDoor,
    forecourtRightDoor,
    forecourtDoorCollider,
    scriptoriumDoor,
    scriptoriumDoorCollider,
    sanctumLeftDoor,
    sanctumRightDoor,
    sanctumDoorCollider,
    e0SideDoor,
    e0SideDoorCollider,
    e0SeamGlow,
    wellLiftDoor,
    wellLiftDoorCollider,
    silverTreeGroup,
    silverTreeLeaves,
    silverTreeGlow,
    sanctumLight,
    galleryLight,
    lensCrystal,
    lensGlow,
    updateDynamic(dt, elapsed, st) {
      // Gentle turquoise water ripples
      tex.water.offset.x = (elapsed * 0.018) % 1;
      tex.water.offset.y = (elapsed * 0.011) % 1;

      // Animate Forecourt Gate splitting cleanly apart
      const fTarget = st.forecourtGateOpen ? 1 : 0;
      forecourtOpenLerp += (fTarget - forecourtOpenLerp) * Math.min(1, dt * 3.8);
      forecourtLeftDoor.position.x = -0.84 - forecourtOpenLerp * 1.55;
      forecourtRightDoor.position.x = 0.84 + forecourtOpenLerp * 1.55;
      forecourtDoorCollider.active = !st.forecourtGateOpen;

      // Animate Scriptorium Archway Door sliding downward into floor
      const scTarget = st.scriptoriumDoorOpen ? 1 : 0;
      scriptoriumOpenLerp += (scTarget - scriptoriumOpenLerp) * Math.min(1, dt * 3.8);
      scriptoriumDoor.position.y = 2.0 - scriptoriumOpenLerp * 3.85;
      scriptoriumDoorCollider.active = !st.scriptoriumDoorOpen;

      // Animate Sanctum Gate splitting cleanly apart
      const saTarget = st.sanctumDoorOpen ? 1 : 0;
      sanctumOpenLerp += (saTarget - sanctumOpenLerp) * Math.min(1, dt * 3.8);
      sanctumLeftDoor.position.x = -0.94 - sanctumOpenLerp * 1.72;
      sanctumRightDoor.position.x = 0.94 + sanctumOpenLerp * 1.72;
      sanctumDoorCollider.active = !st.sanctumDoorOpen;

      // Animate E0 Secret Side Door sliding downward into Sanctum floor
      const e0Target = st.e0SideDoorOpen ? 1 : 0;
      e0OpenLerp += (e0Target - e0OpenLerp) * Math.min(1, dt * 3.8);
      e0SideDoor.position.y = 2.4 - e0OpenLerp * 4.7;
      e0SideDoorCollider.active = !st.e0SideDoorOpen;
      (e0SeamGlow.material as THREE.MeshBasicMaterial).opacity =
        !st.e0SideDoorOpen && st.canOpenE0
          ? Math.max(0.28, st.silverBlend * 0.95)
          : 0;

      // Animate Float Well Lift Door (unlocked after K 影止)
      const liftTarget = st.liftUnlocked ? 1 : 0;
      wellLiftLerp += (liftTarget - wellLiftLerp) * Math.min(1, dt * 3.8);
      wellLiftDoor.position.y = 2.0 - wellLiftLerp * 3.85;
      wellLiftDoorCollider.active = !st.liftUnlocked;

      // Floating Silver Lens crystal
      lensCrystal.rotation.y = elapsed * 0.65;
      lensCrystal.position.y = 1.48 + Math.sin(elapsed * 2.1) * 0.08;
      (lensCrystal.material as THREE.MeshStandardMaterial).emissiveIntensity =
        st.silverSightAwakened ? 1.15 : 0.25;
      (lensGlow.material as THREE.SpriteMaterial).opacity = st.silverSightAwakened
        ? 0.68 + Math.sin(elapsed * 2.6) * 0.14
        : 0.18;

      // Floor silver conduits glow stronger in Silver Sight or after beam solved
      const conduitOpacity = Math.max(
        st.lightBeamSolved ? 0.68 : 0.12,
        st.silverBlend * 0.88,
      );
      for (const c of silverConduits) {
        (c.material as THREE.MeshBasicMaterial).opacity = conduitOpacity;
      }

      // Blooming Crystalline Silver Tree upon Finale
      const bloom = st.astrolabeSolved ? 1 : 0;
      silverTreeLeaves.forEach((leaf, i) => {
        const mat = leaf.material as THREE.MeshStandardMaterial;
        const targetEmissive = bloom ? 1.35 + Math.sin(elapsed * 1.8 + i) * 0.22 : 0.18 + st.silverBlend * 0.55;
        mat.emissiveIntensity += (targetEmissive - mat.emissiveIntensity) * Math.min(1, dt * 2.5);
        mat.opacity = bloom ? 0.9 : 0.62;
        const sc = bloom ? 1.16 : 1.0;
        leaf.scale.lerp(new THREE.Vector3(1.25 * sc, 0.82 * sc, 1.15 * sc), Math.min(1, dt * 2.2));
      });
      (silverTreeGlow.material as THREE.SpriteMaterial).opacity = bloom
        ? 0.82 + Math.sin(elapsed * 1.4) * 0.12
        : 0.2 + st.silverBlend * 0.35;
      silverTreeGlow.scale.setScalar(bloom ? 10.5 : 5.2);
      sanctumLight.intensity = bloom ? 3.8 : 2.0;
    },
  };
}
