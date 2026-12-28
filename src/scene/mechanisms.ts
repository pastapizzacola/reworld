// Interactive 3D puzzle mechanisms, steles, live beam raycasting & inspection metadata
import * as THREE from "three";
import { GLYPH_ORDER, type GlyphId } from "../glyphs";
import { computeBeamPath } from "../puzzles";
import type { GameState } from "../state";
import type { TextureBundle } from "../textures";
import type { Collider } from "./architecture";

export type InteractableId =
  | "sundial"
  | "stele-1"
  | "forecourt-gate"
  | "prism-shutter"
  | "mirror-a"
  | "mirror-b"
  | "stele-2"
  | "tablet-light"
  | "tablet-gate"
  | "tablet-mirror"
  | "glyph-lock"
  | "sanctum-mural"
  | "astrolabe"
  | "e0-side-door"
  | "p1-mirror-frame"
  | "p2-float-gauge"
  | "p3-copper-disc"
  | "p5-dev-rack"
  | "p7-well-gate"
  | "p7-thirteenth-slot";

export interface InteractableDef {
  id: InteractableId;
  label: string;
  anchor: THREE.Vector3;
  maxDist: number;
  inspectCamPos: THREE.Vector3;
  inspectTarget: THREE.Vector3;
  rayMesh: THREE.Object3D;
}

export interface WorldMechanisms {
  items: InteractableDef[];
  gateSilverPlane: THREE.Mesh;
  astrolabeResonanceRing: THREE.Mesh;
  updateVisuals(
    dt: number,
    elapsed: number,
    state: GameState,
    silverBlend: number,
  ): void;
}

export function buildMechanisms(
  scene: THREE.Scene,
  tex: TextureBundle,
  colliders: Collider[],
): WorldMechanisms {
  const root = new THREE.Group();
  scene.add(root);

  const stoneMat = new THREE.MeshStandardMaterial({
    map: tex.limestone,
    roughness: 0.84,
    metalness: 0.04,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: "#2b3a4f",
    roughness: 0.56,
    metalness: 0.22,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    map: tex.bronze,
    roughness: 0.34,
    metalness: 0.78,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    map: tex.silver,
    roughness: 0.24,
    metalness: 0.88,
  });

  const items: InteractableDef[] = [];

  // =========================================================================
  // 1. Sundial Pedestal (P1) — (0, 0, 8.0)
  // =========================================================================
  const sundialGroup = new THREE.Group();
  sundialGroup.position.set(0, 0, 8.0);
  root.add(sundialGroup);
  colliders.push({ id: "ped-sundial", minX: -0.95, maxX: 0.95, minZ: 7.05, maxZ: 8.95, active: true });

  const sdBase = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.08, 0.35, 16), stoneMat);
  sdBase.position.y = 0.175;
  sdBase.castShadow = sdBase.receiveShadow = true;
  sundialGroup.add(sdBase);
  const sdShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 0.78, 12), slateMat);
  sdShaft.position.y = 0.72;
  sdShaft.castShadow = sdShaft.receiveShadow = true;
  sundialGroup.add(sdShaft);

  // Top dial disc showing the 8 radial ticks and inlaid gold `sol` glyph at angle 2
  const sdDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.84, 0.88, 0.12, 32),
    new THREE.MeshStandardMaterial({ map: tex.sundialFace, roughness: 0.6 }),
  );
  sdDisc.position.y = 1.15;
  sdDisc.rotation.y = Math.PI / 2;
  sdDisc.receiveShadow = true;
  sundialGroup.add(sdDisc);

  // Rotatable bronze gnomon pointer
  const sundialSpinner = new THREE.Group();
  sundialSpinner.position.y = 1.24;
  sundialGroup.add(sundialSpinner);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 16), bronzeMat);
  sundialSpinner.add(hub);
  const pointerArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.68), bronzeMat);
  pointerArm.position.set(0, 0.04, -0.32);
  sundialSpinner.add(pointerArm);
  const pointerTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.22, 6),
    new THREE.MeshStandardMaterial({ color: "#e5c171", emissive: "#b88224", emissiveIntensity: 0.55 }),
  );
  pointerTip.rotation.x = -Math.PI / 2;
  pointerTip.position.set(0, 0.04, -0.72);
  sundialSpinner.add(pointerTip);
  // Slanted gnomon fin for unmistakable silhouette
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.34), bronzeMat);
  fin.position.set(0, 0.24, -0.14);
  fin.rotation.x = -0.38;
  sundialSpinner.add(fin);

  items.push({
    id: "sundial",
    label: "檢視日晷石座",
    anchor: new THREE.Vector3(0, 1.25, 8.0),
    maxDist: 3.8,
    inspectCamPos: new THREE.Vector3(0, 2.75, 9.65),
    inspectTarget: new THREE.Vector3(0, 1.2, 8.0),
    rayMesh: sundialGroup,
  });

  // =========================================================================
  // 2. Stele I (Forecourt east side) — (4.2, 0, 5.0)
  // =========================================================================
  const stele1Group = new THREE.Group();
  stele1Group.position.set(4.2, 0, 5.0);
  stele1Group.rotation.y = -0.32;
  root.add(stele1Group);
  colliders.push({ id: "stele-1", minX: 3.4, maxX: 5.0, minZ: 4.5, maxZ: 5.5, active: true });

  const s1Body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, 0.32), stoneMat);
  s1Body.position.y = 1.25;
  s1Body.castShadow = s1Body.receiveShadow = true;
  stele1Group.add(s1Body);
  const s1Face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.32, 2.02),
    new THREE.MeshStandardMaterial({ map: tex.stele1, roughness: 0.78 }),
  );
  s1Face.position.set(0, 1.32, 0.17);
  stele1Group.add(s1Face);

  items.push({
    id: "stele-1",
    label: "閱讀石碑 I",
    anchor: new THREE.Vector3(4.2, 1.4, 5.0),
    maxDist: 3.8,
    inspectCamPos: new THREE.Vector3(3.45, 1.5, 7.25),
    inspectTarget: new THREE.Vector3(4.2, 1.35, 5.0),
    rayMesh: stele1Group,
  });

  // =========================================================================
  // 3. Closed Forecourt Gate Silver Etching Overlay (P4 cross-time reveal!)
  // =========================================================================
  const gateSilverMat = new THREE.MeshBasicMaterial({
    map: tex.gateSilverOverlay,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const gateSilverPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 2.55),
    gateSilverMat,
  );
  gateSilverPlane.position.set(0, 2.15, 2.24);
  root.add(gateSilverPlane);

  // Invisible raycast helper covering the central closed gate seam
  const gateHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 3.6, 0.7),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  gateHitbox.position.set(0, 1.9, 2.15);
  root.add(gateHitbox);

  items.push({
    id: "forecourt-gate",
    label: "檢視鏡紋石門",
    anchor: new THREE.Vector3(0, 2.0, 2.25),
    maxDist: 4.5,
    inspectCamPos: new THREE.Vector3(0, 2.1, 5.45),
    inspectTarget: new THREE.Vector3(0, 2.1, 2.2),
    rayMesh: gateHitbox,
  });

  // =========================================================================
  // 4. Prism Shutter Lever (P2 trigger) — (8.4, 0, -5.0)
  // =========================================================================
  const shutterGroup = new THREE.Group();
  shutterGroup.position.set(8.2, 0, -5.0);
  root.add(shutterGroup);
  colliders.push({ id: "prism-emitter", minX: 7.5, maxX: 9.2, minZ: -5.8, maxZ: -4.2, active: true });

  const emPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 1.2), slateMat);
  emPlinth.position.set(0.35, 1.0, 0);
  emPlinth.castShadow = emPlinth.receiveShadow = true;
  shutterGroup.add(emPlinth);

  // Bright gold emitter aperture facing West
  const emitterOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 12),
    new THREE.MeshStandardMaterial({
      color: "#ffe49e",
      emissive: "#d9a236",
      emissiveIntensity: 0.4,
    }),
  );
  emitterOrb.position.set(-0.2, 1.55, 0);
  shutterGroup.add(emitterOrb);

  // Movable sliding bronze shutter blade
  const shutterBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.76), bronzeMat);
  shutterBlade.position.set(-0.34, 1.55, 0);
  shutterGroup.add(shutterBlade);

  const leverHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 8), bronzeMat);
  leverHandle.position.set(-0.48, 1.15, 0.48);
  leverHandle.rotation.z = 0.5;
  shutterGroup.add(leverHandle);

  items.push({
    id: "prism-shutter",
    label: "操作天窗遮光銅閘",
    anchor: new THREE.Vector3(7.9, 1.5, -5.0),
    maxDist: 3.8,
    inspectCamPos: new THREE.Vector3(5.6, 1.85, -3.5),
    inspectTarget: new THREE.Vector3(8.0, 1.48, -5.0),
    rayMesh: shutterGroup,
  });

  // =========================================================================
  // 5. Mirror Pillars A & B (P2) — (3.2, 0, -5.0) & (-3.2, 0, -5.0)
  // =========================================================================
  const buildMirrorPillar = (x: number, z: number, colId: string) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    root.add(g);
    colliders.push({
      id: colId,
      minX: x - 0.7,
      maxX: x + 0.7,
      minZ: z - 0.7,
      maxZ: z + 0.7,
      active: true,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 1.15, 10), stoneMat);
    base.position.y = 0.575;
    base.castShadow = base.receiveShadow = true;
    g.add(base);

    const spinner = new THREE.Group();
    spinner.position.y = 1.55;
    g.add(spinner);

    // Sculpted bronze frame + gleaming silver-blue mirror pane
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.14), bronzeMat);
    frame.castShadow = true;
    spinner.add(frame);
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.76),
      new THREE.MeshStandardMaterial({
        color: "#dcebff",
        emissive: "#5086bf",
        emissiveIntensity: 0.25,
        roughness: 0.08,
        metalness: 0.92,
      }),
    );
    pane.position.z = 0.08;
    spinner.add(pane);
    const paneBack = pane.clone();
    paneBack.position.z = -0.08;
    paneBack.rotation.y = Math.PI;
    spinner.add(paneBack);

    // Clear pointer arrow on top rim showing exact beam direction!
    const dirTick = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 6), bronzeMat);
    dirTick.rotation.x = -Math.PI / 2;
    dirTick.position.set(0, 0.56, -0.14);
    spinner.add(dirTick);

    return { group: g, spinner };
  };

  const mirrorA = buildMirrorPillar(3.2, -5.0, "mirror-a");
  const mirrorB = buildMirrorPillar(-3.2, -5.0, "mirror-b");

  items.push({
    id: "mirror-a",
    label: "旋轉東側鏡柱 A",
    anchor: new THREE.Vector3(3.2, 1.55, -5.0),
    maxDist: 3.8,
    inspectCamPos: new THREE.Vector3(3.2, 2.35, -1.6),
    inspectTarget: new THREE.Vector3(1.2, 1.5, -5.2),
    rayMesh: mirrorA.group,
  });
  items.push({
    id: "mirror-b",
    label: "旋轉西側鏡柱 B",
    anchor: new THREE.Vector3(-3.2, 1.55, -5.0),
    maxDist: 3.8,
    inspectCamPos: new THREE.Vector3(-3.2, 2.45, -1.5),
    inspectTarget: new THREE.Vector3(-3.2, 1.55, -7.2),
    rayMesh: mirrorB.group,
  });

  // Silver Receptor Crystal at North wall (-3.2, 0, -10.6)
  const receptorBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 1.18, 10), slateMat);
  receptorBase.position.set(-3.2, 0.59, -10.6);
  root.add(receptorBase);
  const receptorCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.44, 0),
    new THREE.MeshStandardMaterial({
      color: "#d9ecff",
      emissive: "#6bb4f5",
      emissiveIntensity: 0.3,
      roughness: 0.14,
      metalness: 0.4,
    }),
  );
  receptorCrystal.position.set(-3.2, 1.62, -10.6);
  root.add(receptorCrystal);

  // Live 3D light beam segments (up to 3 bounces)
  const beamMat = new THREE.MeshBasicMaterial({
    color: "#ffe8a3",
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beamSegs: THREE.Mesh[] = Array.from({ length: 3 }, () => {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1, 8), beamMat);
    seg.visible = false;
    root.add(seg);
    return seg;
  });

  // =========================================================================
  // 6. Stele II — Mirror Grammar Relief (Gallery NE wall: 5.0, 0, -11.3)
  // =========================================================================
  const stele2Group = new THREE.Group();
  stele2Group.position.set(5.0, 0, -11.2);
  root.add(stele2Group);
  const s2Body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.75, 0.32), stoneMat);
  s2Body.position.y = 1.45;
  stele2Group.add(s2Body);
  const s2Face = new THREE.Mesh(
    new THREE.PlaneGeometry(2.05, 2.45),
    new THREE.MeshStandardMaterial({ map: tex.stele2, roughness: 0.72 }),
  );
  s2Face.position.set(0, 1.45, 0.17);
  stele2Group.add(s2Face);

  items.push({
    id: "stele-2",
    label: "閱讀鏡像文法石碑 II",
    anchor: new THREE.Vector3(5.0, 1.5, -11.2),
    maxDist: 4.2,
    inspectCamPos: new THREE.Vector3(5.0, 1.55, -8.3),
    inspectTarget: new THREE.Vector3(5.0, 1.45, -11.1),
    rayMesh: stele2Group,
  });

  // =========================================================================
  // 7. Scriptorium Pictograph Tablets (3 stone lecterns)
  // =========================================================================
  const buildTablet = (
    id: InteractableId,
    label: string,
    x: number,
    z: number,
    rotY: number,
    mapTex: THREE.CanvasTexture,
  ) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    root.add(g);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.92, 0.44), stoneMat);
    stand.position.set(0, 0.46, -0.18);
    stand.castShadow = true;
    g.add(stand);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.18, 0.12), slateMat);
    slab.position.set(0, 1.56, 0.08);
    slab.rotation.x = -0.22;
    g.add(slab);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 1.06),
      new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.7 }),
    );
    face.position.set(0, 1.56, 0.15);
    face.rotation.x = -0.22;
    g.add(face);

    const camOffset = new THREE.Vector3(0, 1.65, 1.75).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    items.push({
      id,
      label,
      anchor: new THREE.Vector3(x, 1.42, z),
      maxDist: 3.4,
      inspectCamPos: new THREE.Vector3(x, 0, z).add(camOffset),
      inspectTarget: new THREE.Vector3(x, 1.4, z),
      rayMesh: g,
    });
  };

  buildTablet("tablet-light", "檢視圖示石板：光與影", -14.2, -8.5, 0, tex.tabletLight);
  buildTablet("tablet-gate", "檢視圖示石板：啟與封", -18.5, -6.5, Math.PI / 2, tex.tabletGate);
  buildTablet("tablet-mirror", "檢視圖示石板：源與鏡", -18.5, -3.5, Math.PI / 2, tex.tabletMirror);

  // =========================================================================
  // 8. Scriptorium Tri-Glyph Cylinder Lock (P3) — (-15.5, 0, -1.35)
  // =========================================================================
  const lockGroup = new THREE.Group();
  lockGroup.position.set(-15.5, 0, -1.35);
  lockGroup.rotation.y = Math.PI; // Faces South (-Z -> toward -5 room center!)
  root.add(lockGroup);
  colliders.push({ id: "glyph-lock", minX: -16.9, maxX: -14.1, minZ: -2.0, maxZ: -0.6, active: true });

  const lockBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.35, 0.7), stoneMat);
  lockBody.position.y = 1.18;
  lockBody.castShadow = lockBody.receiveShadow = true;
  lockGroup.add(lockBody);

  // Prompt plaque showing mirrored glyphs [umb, seal, mirror]
  const promptPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 0.76),
    new THREE.MeshStandardMaterial({ map: tex.lockPrompt, roughness: 0.45 }),
  );
  promptPlate.position.set(0, 1.98, 0.37);
  lockGroup.add(promptPlate);

  // 3 live-updating stone drum displays showing currently selected glyphs
  const drumMeshes: THREE.Mesh[] = [-0.7, 0, 0.7].map((dx) => {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.14), bronzeMat);
    bezel.position.set(dx, 1.16, 0.36);
    lockGroup.add(bezel);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.52),
      new THREE.MeshStandardMaterial({ map: tex.drumFace("umb"), roughness: 0.55 }),
    );
    face.position.set(dx, 1.16, 0.44);
    lockGroup.add(face);
    return face;
  });

  items.push({
    id: "glyph-lock",
    label: "操作三聯語義石輪",
    anchor: new THREE.Vector3(-15.5, 1.35, -1.75),
    maxDist: 3.8,
    inspectCamPos: new THREE.Vector3(-15.5, 1.55, -4.15),
    inspectTarget: new THREE.Vector3(-15.5, 1.48, -1.35),
    rayMesh: lockGroup,
  });

  // =========================================================================
  // 9. Sanctum Wall Mural (P4 clue pointing to closed Forecourt Gate!)
  // =========================================================================
  const muralGroup = new THREE.Group();
  muralGroup.position.set(8.8, 0, -19.2);
  muralGroup.rotation.y = -Math.PI / 2;
  root.add(muralGroup);
  const muralFrame = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.75, 0.25), bronzeMat);
  muralFrame.position.y = 2.0;
  muralGroup.add(muralFrame);
  const muralFace = new THREE.Mesh(
    new THREE.PlaneGeometry(4.32, 2.52),
    new THREE.MeshStandardMaterial({
      map: tex.sanctumMural,
      emissive: "#2b425c",
      emissiveIntensity: 0.35,
      roughness: 0.5,
    }),
  );
  muralFace.position.set(0, 2.0, 0.14);
  muralGroup.add(muralFace);

  items.push({
    id: "sanctum-mural",
    label: "檢視聖壇壁畫",
    anchor: new THREE.Vector3(8.5, 2.0, -19.2),
    maxDist: 4.8,
    inspectCamPos: new THREE.Vector3(4.6, 2.0, -19.2),
    inspectTarget: new THREE.Vector3(8.8, 2.0, -19.2),
    rayMesh: muralGroup,
  });

  // =========================================================================
  // 10. Silver Axis Astrolabe Core (P5 Finale) — (0, 0, -19.2)
  // =========================================================================
  const astroGroup = new THREE.Group();
  astroGroup.position.set(0, 0.24, -19.2);
  root.add(astroGroup);
  colliders.push({ id: "astrolabe", minX: -1.15, maxX: 1.15, minZ: -20.35, maxZ: -18.05, active: true });

  const astroPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.32, 0.92, 16), slateMat);
  astroPlinth.position.y = 0.46;
  astroPlinth.castShadow = astroPlinth.receiveShadow = true;
  astroGroup.add(astroPlinth);

  const ringRadii = [1.08, 0.78, 0.5];
  const ringMeshes: THREE.Mesh[] = ringRadii.map((rad, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rad, 0.068, 10, 40),
      i === 1 ? bronzeMat : silverMat,
    );
    ring.position.y = 1.92;
    ring.castShadow = true;
    astroGroup.add(ring);

    // Marker gem showing current aligned glyph slot visually on the ring
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({
        color: i === 2 ? "#dcc18a" : "#dcebff",
        emissive: i === 2 ? "#c79a40" : "#6bb0f0",
        emissiveIntensity: 0.7,
      }),
    );
    gem.position.set(0, rad, 0.08);
    ring.add(gem);
    return ring;
  });

  // Glowing resonance conduit halo visible in Silver Sight or upon completion
  const astrolabeResonanceRing = new THREE.Mesh(
    new THREE.RingGeometry(1.26, 1.38, 40),
    new THREE.MeshBasicMaterial({
      color: "#a9d8ff",
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  astrolabeResonanceRing.rotation.x = -Math.PI / 2;
  astrolabeResonanceRing.position.y = 0.96;
  astroGroup.add(astrolabeResonanceRing);

  const astroCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.26, 0),
    new THREE.MeshStandardMaterial({
      color: "#dcebff",
      emissive: "#a9d8ff",
      emissiveIntensity: 0.6,
      roughness: 0.12,
      metalness: 0.5,
    }),
  );
  astroCore.position.y = 1.92;
  astroGroup.add(astroCore);

  items.push({
    id: "astrolabe",
    label: "檢視銀樹星儀核心",
    anchor: new THREE.Vector3(0, 1.85, -19.2),
    maxDist: 3.9,
    inspectCamPos: new THREE.Vector3(0, 2.35, -15.6),
    inspectTarget: new THREE.Vector3(0, 1.9, -19.2),
    rayMesh: astroGroup,
  });

  // =========================================================================
  // 11. Chapter 1 Interactables: E0, P1, P2, Station K, P5 Rack, F, 13th Slot
  // =========================================================================
  const e0Hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 3.8, 3.1),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  e0Hitbox.position.set(-9.65, 2.0, -19.2);
  root.add(e0Hitbox);
  items.push({
    id: "e0-side-door",
    label: "檢視西牆銀枝接縫",
    anchor: new THREE.Vector3(-9.5, 2.0, -19.2),
    maxDist: 4.5,
    inspectCamPos: new THREE.Vector3(-6.2, 2.0, -19.2),
    inspectTarget: new THREE.Vector3(-10.0, 2.0, -19.2),
    rayMesh: e0Hitbox,
  });

  // P1 Mirror Plaque Frame in Court (-16.2, 0, -24.2)
  const p1Group = new THREE.Group();
  p1Group.position.set(-16.2, 0, -24.2);
  root.add(p1Group);
  colliders.push({ id: "p1-mirror", minX: -17.3, maxX: -15.1, minZ: -24.9, maxZ: -23.5, active: true });
  const p1Stand = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.5), stoneMat);
  p1Stand.position.y = 0.45;
  p1Group.add(p1Stand);
  const p1FramePivot = new THREE.Group();
  p1FramePivot.position.y = 1.55;
  p1Group.add(p1FramePivot);
  const p1Plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.68, 1.05),
    new THREE.MeshStandardMaterial({ map: tex.p1MirrorPlaque, roughness: 0.4 }),
  );
  p1FramePivot.add(p1Plaque);
  items.push({
    id: "p1-mirror-frame",
    label: "檢視鏡框印版（P1）",
    anchor: new THREE.Vector3(-16.2, 1.55, -24.2),
    maxDist: 4.0,
    inspectCamPos: new THREE.Vector3(-16.2, 1.65, -21.5),
    inspectTarget: new THREE.Vector3(-16.2, 1.55, -24.2),
    rayMesh: p1Group,
  });

  // P2 White Ceramic Float Gauge in Court (-19.8, 0, -19.2)
  const p2Group = new THREE.Group();
  p2Group.position.set(-19.8, 0, -19.2);
  root.add(p2Group);
  const p2Back = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.85, 0.24), stoneMat);
  p2Back.position.y = 1.0;
  p2Group.add(p2Back);
  const p2Face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 1.52),
    new THREE.MeshStandardMaterial({ map: tex.p2FloatRuler, roughness: 0.6 }),
  );
  p2Face.position.set(0, 1.0, 0.14);
  p2Group.add(p2Face);
  const p2FloatBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 14, 12),
    new THREE.MeshStandardMaterial({ color: "#8fe1d3", emissive: "#3b8c98", emissiveIntensity: 0.5 }),
  );
  p2FloatBall.position.set(0.32, 0.72, 0.24);
  p2Group.add(p2FloatBall);
  items.push({
    id: "p2-float-gauge",
    label: "操作白陶浮尺（P2）",
    anchor: new THREE.Vector3(-19.8, 1.15, -19.2),
    maxDist: 4.0,
    inspectCamPos: new THREE.Vector3(-19.8, 1.35, -16.6),
    inspectTarget: new THREE.Vector3(-19.8, 1.05, -19.2),
    rayMesh: p2Group,
  });

  // Station K Copper Disc Console in Exposure Room (-30.0, 0, -27.4)
  const kGroup = new THREE.Group();
  kGroup.position.set(-30.0, 0, -27.4);
  root.add(kGroup);
  colliders.push({ id: "station-k", minX: -31.5, maxX: -28.5, minZ: -28.2, maxZ: -26.6, active: true });
  const kBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 1.0), slateMat);
  kBase.position.y = 0.58;
  kGroup.add(kBase);
  const kScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.36),
    new THREE.MeshStandardMaterial({ map: tex.stationKPanel, roughness: 0.35 }),
  );
  kScreen.position.set(0, 1.82, 0.1);
  kGroup.add(kScreen);
  const kBeatLights: THREE.Mesh[] = Array.from({ length: 4 }, (_, i) => {
    const l = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 8),
      new THREE.MeshBasicMaterial({ color: "#3c5970" }),
    );
    l.position.set(-0.66 + i * 0.44, 1.24, 0.46);
    kGroup.add(l);
    return l;
  });
  const kInnerHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.04, 6, 32),
    new THREE.MeshBasicMaterial({ color: "#f5cd83", transparent: true, opacity: 0.15 }),
  );
  kInnerHalo.position.set(0, 1.82, 0.16);
  kGroup.add(kInnerHalo);
  items.push({
    id: "p3-copper-disc",
    label: "操作銅盤 K（閘律實驗）",
    anchor: new THREE.Vector3(-30.0, 1.6, -27.2),
    maxDist: 4.5,
    inspectCamPos: new THREE.Vector3(-30.0, 2.0, -24.0),
    inspectTarget: new THREE.Vector3(-30.0, 1.65, -27.4),
    rayMesh: kGroup,
  });

  // P5 Developing Rack in Exposure Room (-33.8, 0, -24.8)
  const rackGroup = new THREE.Group();
  rackGroup.position.set(-33.8, 0, -24.8);
  rackGroup.rotation.y = Math.PI / 2;
  root.add(rackGroup);
  colliders.push({ id: "dev-rack", minX: -34.6, maxX: -33.0, minZ: -26.0, maxZ: -23.6, active: true });
  const rackStand = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.0, 0.55), stoneMat);
  rackStand.position.y = 0.5;
  rackGroup.add(rackStand);
  const rackFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.2),
    new THREE.MeshStandardMaterial({ map: tex.devRackTex, roughness: 0.4 }),
  );
  rackFace.position.set(0, 1.56, 0.14);
  rackGroup.add(rackFace);
  items.push({
    id: "p5-dev-rack",
    label: "校準顯影架雙孔（P5）",
    anchor: new THREE.Vector3(-33.6, 1.5, -24.8),
    maxDist: 4.0,
    inspectCamPos: new THREE.Vector3(-31.0, 1.65, -24.8),
    inspectTarget: new THREE.Vector3(-33.8, 1.5, -24.8),
    rayMesh: rackGroup,
  });

  // Station F Float Well Gate (-33.2, 0, -16.2)
  const fGroup = new THREE.Group();
  fGroup.position.set(-33.2, 0, -16.2);
  fGroup.rotation.y = Math.PI / 2;
  root.add(fGroup);
  colliders.push({ id: "station-f", minX: -34.1, maxX: -32.4, minZ: -17.5, maxZ: -14.9, active: true });
  const fStand = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.08, 0.8), slateMat);
  fStand.position.y = 0.54;
  fGroup.add(fStand);
  const fScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 1.24),
    new THREE.MeshStandardMaterial({ map: tex.stationFPanel, roughness: 0.35 }),
  );
  fScreen.position.set(0, 1.72, 0.16);
  fGroup.add(fScreen);
  items.push({
    id: "p7-well-gate",
    label: "操作浮井閘門 F（P7）",
    anchor: new THREE.Vector3(-33.0, 1.55, -16.2),
    maxDist: 4.2,
    inspectCamPos: new THREE.Vector3(-30.0, 1.9, -16.2),
    inspectTarget: new THREE.Vector3(-33.2, 1.6, -16.2),
    rayMesh: fGroup,
  });

  // 13th Slot Cache Wall in Float Well South (-30.0, 0, -12.6)
  const s13Group = new THREE.Group();
  s13Group.position.set(-30.0, 0, -12.6);
  s13Group.rotation.y = Math.PI;
  root.add(s13Group);
  const s13Frame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.65, 0.25), bronzeMat);
  s13Frame.position.y = 1.65;
  s13Group.add(s13Frame);
  const s13Face = new THREE.Mesh(
    new THREE.PlaneGeometry(2.68, 1.38),
    new THREE.MeshStandardMaterial({
      map: tex.thirteenthWallTex,
      emissive: "#1b3446",
      emissiveIntensity: 0.3,
      roughness: 0.45,
    }),
  );
  s13Face.position.set(0, 1.65, 0.14);
  s13Group.add(s13Face);
  items.push({
    id: "p7-thirteenth-slot",
    label: "檢視第十三格暗槽",
    anchor: new THREE.Vector3(-30.0, 1.65, -12.8),
    maxDist: 4.4,
    inspectCamPos: new THREE.Vector3(-30.0, 1.75, -15.4),
    inspectTarget: new THREE.Vector3(-30.0, 1.65, -12.6),
    rayMesh: s13Group,
  });

  // Track last rendered drum glyphs to avoid unnecessary material updates
  let lastDrums: [GlyphId, GlyphId, GlyphId] = ["umb", "umb", "umb"];
  let sundialVisAngle = 0;
  let mirrorAVisAngle = 0;
  let mirrorBVisAngle = 0;
  const ringVis = [0, 0, 0];

  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);

  return {
    items,
    gateSilverPlane,
    astrolabeResonanceRing,
    updateVisuals(dt, elapsed, state, silverBlend) {
      const w = state.world;
      const damp = Math.min(1, dt * 8);

      // Sundial smooth spin
      const sdTarget = -w.sundialAngle * (Math.PI / 4);
      sundialVisAngle += (sdTarget - sundialVisAngle) * damp;
      sundialSpinner.rotation.y = sundialVisAngle;

      // Closed Forecourt Gate hidden Silver Sight etching
      gateSilverMat.opacity = w.forecourtGateOpen
        ? 0
        : silverBlend * (0.85 + Math.sin(elapsed * 2.5) * 0.1);

      // Prism shutter & emitter glow
      const bladeTargetY = w.shutterOpen ? 2.28 : 1.55;
      shutterBlade.position.y += (bladeTargetY - shutterBlade.position.y) * damp;
      leverHandle.rotation.z = w.shutterOpen ? -0.55 : 0.5;
      (emitterOrb.material as THREE.MeshStandardMaterial).emissiveIntensity =
        w.shutterOpen ? 1.5 : 0.25;

      // Mirror pillars smooth spin (step 3 = 135°, step 5 = 225°)
      const mATarget = (w.mirrorAngles[0] * Math.PI) / 4;
      const mBTarget = (w.mirrorAngles[1] * Math.PI) / 4;
      mirrorAVisAngle += (mATarget - mirrorAVisAngle) * damp;
      mirrorBVisAngle += (mBTarget - mirrorBVisAngle) * damp;
      mirrorA.spinner.rotation.y = mirrorAVisAngle;
      mirrorB.spinner.rotation.y = mirrorBVisAngle;

      // Live golden light beam path update
      const path = computeBeamPath(w.shutterOpen, w.mirrorAngles[0], w.mirrorAngles[1]);
      for (let i = 0; i < beamSegs.length; i++) {
        const seg = beamSegs[i];
        if (i + 1 < path.points.length) {
          const p0 = path.points[i];
          const p1 = path.points[i + 1];
          tmpA.set(p0.x, 1.55, p0.z);
          tmpB.set(p1.x, 1.55, p1.z);
          tmpDir.subVectors(tmpB, tmpA);
          const len = tmpDir.length();
          if (len > 0.05) {
            seg.visible = true;
            seg.position.copy(tmpA).lerp(tmpB, 0.5);
            seg.scale.set(1, len, 1);
            seg.quaternion.setFromUnitVectors(upVec, tmpDir.normalize());
          } else {
            seg.visible = false;
          }
        } else {
          seg.visible = false;
        }
      }
      receptorCrystal.rotation.y = elapsed * (path.hitReceptor ? 1.8 : 0.5);
      (receptorCrystal.material as THREE.MeshStandardMaterial).emissiveIntensity =
        path.hitReceptor ? 1.65 : 0.25;

      // Update Tri-Glyph Lock stone drum textures when changed
      for (let i = 0; i < 3; i++) {
        if (w.drumGlyphs[i] !== lastDrums[i]) {
          lastDrums[i] = w.drumGlyphs[i];
          (drumMeshes[i].material as THREE.MeshStandardMaterial).map =
            tex.drumFace(w.drumGlyphs[i]);
          (drumMeshes[i].material as THREE.MeshStandardMaterial).needsUpdate = true;
        }
      }

      // Silver Axis Astrolabe rings smooth spin
      for (let i = 0; i < 3; i++) {
        const target = -w.astrolabeRings[i] * (Math.PI / 4);
        ringVis[i] += (target - ringVis[i]) * damp;
        ringMeshes[i].rotation.z = ringVis[i];
        ringMeshes[i].rotation.x = i === 1 ? 0.14 : i === 0 ? -0.06 : 0.08;
      }
      astroCore.rotation.y = elapsed * (w.astrolabeSolved ? 2.1 : 0.7);
      (astroCore.material as THREE.MeshStandardMaterial).emissiveIntensity =
        w.astrolabeSolved ? 1.8 : 0.55 + silverBlend * 0.65;
      (astrolabeResonanceRing.material as THREE.MeshBasicMaterial).opacity =
        w.astrolabeSolved ? 0.85 : 0.12 + silverBlend * 0.55;

      // Chapter 1 mechanism visual sync
      const p1ScaleX = w.p1RivetLeft ? 1 : -1;
      const p1RotZ = w.p1NotchUp ? 0 : Math.PI;
      p1FramePivot.scale.x += (p1ScaleX - p1FramePivot.scale.x) * damp;
      p1FramePivot.rotation.z += (p1RotZ - p1FramePivot.rotation.z) * damp;

      const floatTargetY = w.p2FloatAbove ? 1.34 : 0.62;
      p2FloatBall.position.y += (floatTargetY - p2FloatBall.position.y) * damp;
      (p2FloatBall.material as THREE.MeshStandardMaterial).emissiveIntensity =
        w.p2Solved ? 1.2 : 0.45;

      (kInnerHalo.material as THREE.MeshBasicMaterial).opacity =
        state.knowledge.innerRingUnlocked ? 0.85 : 0.12;
      for (let i = 0; i < 4; i++) {
        const m = kBeatLights[i].material as THREE.MeshBasicMaterial;
        if (!w.kHasRun) {
          m.color.set("#3c5970");
        } else if (w.kSolved) {
          m.color.set("#8fe1d3");
        } else if (i === 1 && !w.kPrintKept) {
          m.color.set("#f27979");
        } else if (i === 2 && !w.kHookCaught) {
          m.color.set("#f5cd83");
        } else {
          m.color.set("#a9d8ff");
        }
      }

      (s13Face.material as THREE.MeshStandardMaterial).emissiveIntensity =
        w.fSolved ? 0.9 + Math.sin(elapsed * 2.2) * 0.18 : 0.18;

      // Ensure GLYPH_ORDER referenced cleanly (lint safety)
      void GLYPH_ORDER;
    },
  };
}
