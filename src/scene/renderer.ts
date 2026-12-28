// Three.js WebGL renderer, sunlit atmosphere, dust motes & Silver Sight shift
import * as THREE from "three";

export interface SceneEnv {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  dustPoints: THREE.Points;
  silverMotes: THREE.Points;
  setSilverBlend(blend: number): void;
  setQuality(quality: "standard" | "smooth", isTouch: boolean): void;
  updateAtmosphere(elapsed: number): void;
  captureThumbnail(): string;
  dispose(): void;
}

const DAY_FOG = new THREE.Color("#d0e1eb");
const SILVER_FOG = new THREE.Color("#1f334b");
const DAY_HEMI_SKY = new THREE.Color("#e3f2ff");
const DAY_HEMI_GROUND = new THREE.Color("#73886a");
const SILVER_HEMI_SKY = new THREE.Color("#9bc7f2");
const SILVER_HEMI_GROUND = new THREE.Color("#293d54");
const DAY_SUN = new THREE.Color("#fff0cf");
const SILVER_SUN = new THREE.Color("#a9d8ff");

function createSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(140, 32, 18);
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#4b85be");
  grad.addColorStop(0.32, "#8dc0e5");
  grad.addColorStop(0.54, "#dceaf0");
  grad.addColorStop(0.68, "#f0e3cf");
  grad.addColorStop(1.0, "#a9b7aa");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  return new THREE.Mesh(geo, mat);
}

function createMoteSprite(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, "rgba(255,255,255,1)");
  g.addColorStop(0.28, "rgba(255,255,255,0.72)");
  g.addColorStop(0.62, "rgba(255,255,255,0.2)");
  g.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

function createMoteField(
  count: number,
  bounds: { x: [number, number]; y: [number, number]; z: [number, number] },
  color: string,
  size: number,
  opacity: number,
  sprite: THREE.CanvasTexture,
): THREE.Points {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = bounds.x[0] + Math.random() * (bounds.x[1] - bounds.x[0]);
    positions[i * 3 + 1] = bounds.y[0] + Math.random() * (bounds.y[1] - bounds.y[0]);
    positions[i * 3 + 2] = bounds.z[0] + Math.random() * (bounds.z[1] - bounds.z[0]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    map: sprite,
    color,
    size,
    transparent: true,
    opacity,
    alphaTest: 0.02,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geo, mat);
}

export function createSceneEnv(canvas: HTMLCanvasElement): SceneEnv {
  const isHeadless = navigator.userAgent.includes("Headless");
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(DAY_FOG.getHex(), 0.014);
  scene.fog = fog;
  scene.background = DAY_FOG.clone();

  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.08,
    220,
  );

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isHeadless,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true, // Needed for instant crisp World Tree thumbnail capture
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = !isHeadless;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const skyDome = createSkyDome();
  scene.add(skyDome);

  const hemiLight = new THREE.HemisphereLight(
    DAY_HEMI_SKY.getHex(),
    DAY_HEMI_GROUND.getHex(),
    1.28,
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(DAY_SUN.getHex(), 2.15);
  sunLight.position.set(18, 28, 16);
  sunLight.castShadow = !isHeadless;
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, {
    left: -26,
    right: 26,
    top: 26,
    bottom: -26,
    near: 1,
    far: 90,
  });
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);

  // Subtle sunlit warm bounce from the south courtyard
  const fillLight = new THREE.DirectionalLight("#c5def5", 0.55);
  fillLight.position.set(-14, 12, -24);
  scene.add(fillLight);

  // Floating sunlit dust motes across the ruins (soft round orbs)
  const moteSprite = createMoteSprite();
  const dustPoints = createMoteField(
    180,
    { x: [-18, 10], y: [0.6, 7.2], z: [-24, 15] },
    "#fff4cf",
    0.16,
    0.55,
    moteSprite,
  );
  scene.add(dustPoints);

  // Delicate silver particles centered around the Sanctum Rotunda
  const silverMotes = createMoteField(
    140,
    { x: [-6, 6], y: [0.8, 8.2], z: [-24, -13] },
    "#dcebff",
    0.2,
    0.72,
    moteSprite,
  );
  scene.add(silverMotes);

  let currentQuality: "standard" | "smooth" = "standard";
  let currentIsTouch = false;

  const applyQualityAndSize = () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const rawDpr = window.devicePixelRatio || 1;
    const maxDpr = currentQuality === "smooth" ? 1.0 : currentIsTouch ? 1.5 : 1.75;
    const dpr = isHeadless ? 1 : Math.min(rawDpr, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);

    const shadowsOn = !isHeadless && currentQuality === "standard";
    renderer.shadowMap.enabled = shadowsOn;
    sunLight.castShadow = shadowsOn;
    if (shadowsOn) {
      const smSize = currentIsTouch ? 1024 : 2048;
      if (sunLight.shadow.mapSize.x !== smSize) {
        sunLight.shadow.mapSize.set(smSize, smSize);
        sunLight.shadow.map?.dispose();
        sunLight.shadow.map = null;
      }
    }
  };
  const onFullscreenResize = () => {
    applyQualityAndSize();
    requestAnimationFrame(applyQualityAndSize);
  };
  applyQualityAndSize();
  window.addEventListener("resize", applyQualityAndSize);
  window.addEventListener("orientationchange", applyQualityAndSize);
  document.addEventListener("fullscreenchange", onFullscreenResize);
  document.addEventListener("webkitfullscreenchange", onFullscreenResize);

  const thumbCanvas = document.createElement("canvas");
  thumbCanvas.width = 320;
  thumbCanvas.height = 180;
  const thumbCtx = thumbCanvas.getContext("2d")!;

  const tmpColor = new THREE.Color();

  return {
    scene,
    camera,
    renderer,
    sunLight,
    hemiLight,
    fog,
    dustPoints,
    silverMotes,
    setSilverBlend(blend: number) {
      const b = Math.min(1, Math.max(0, blend));
      tmpColor.copy(DAY_FOG).lerp(SILVER_FOG, b * 0.72);
      fog.color.copy(tmpColor);
      fog.density = 0.014 + b * 0.008;
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(tmpColor);
      }
      hemiLight.color.copy(DAY_HEMI_SKY).lerp(SILVER_HEMI_SKY, b);
      hemiLight.groundColor.copy(DAY_HEMI_GROUND).lerp(SILVER_HEMI_GROUND, b);
      hemiLight.intensity = 1.28 - b * 0.34;
      sunLight.color.copy(DAY_SUN).lerp(SILVER_SUN, b);
      sunLight.intensity = 2.15 - b * 0.85;
      renderer.toneMappingExposure = 1.08 - b * 0.06;
    },
    setQuality(quality: "standard" | "smooth", isTouch: boolean) {
      currentQuality = quality;
      currentIsTouch = isTouch;
      applyQualityAndSize();
    },
    updateAtmosphere(elapsed: number) {
      dustPoints.rotation.y = elapsed * 0.008;
      dustPoints.position.y = Math.sin(elapsed * 0.32) * 0.22;
      silverMotes.rotation.y = -elapsed * 0.018;
      silverMotes.position.y = Math.sin(elapsed * 0.45) * 0.3;
    },
    captureThumbnail(): string {
      try {
        renderer.render(scene, camera);
        thumbCtx.drawImage(canvas, 0, 0, 320, 180);
        return thumbCanvas.toDataURL("image/jpeg", 0.68);
      } catch {
        return "";
      }
    },
    dispose() {
      window.removeEventListener("resize", applyQualityAndSize);
      window.removeEventListener("orientationchange", applyQualityAndSize);
      document.removeEventListener("fullscreenchange", onFullscreenResize);
      document.removeEventListener("webkitfullscreenchange", onFullscreenResize);
      renderer.dispose();
    },
  };
}
