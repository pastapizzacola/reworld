// First-person dual-track controller: Pointer Lock primary + RMB drag & Arrow keys backup
// Includes strict input hygiene, focus clearing, and circle-vs-AABB sliding collision.
import type { Collider } from "./scene/architecture";

export interface PlayerPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

const EYE_HEIGHT = 1.65;
const PLAYER_RADIUS = 0.44;
const WALK_SPEED = 4.6;
const SPRINT_SPEED = 7.4;
const ARROW_TURN_SPEED = 1.75;
const PITCH_LIMIT = Math.PI * 0.42;

// World outer safety clamp so player can never leave the ruins map
const WORLD_BOUNDS = {
  minX: -35.4,
  maxX: 10.4,
  minZ: -29.4,
  maxZ: 15.4,
};

export function isTypingInField(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || (el as HTMLElement).isContentEditable;
}

export class PlayerController {
  readonly keys = new Set<string>();
  pointerLocked = false;
  private rmbDragging = false;
  private lastX = 0;
  private lastY = 0;
  private stepAccum = 0;
  private virtualForward = 0;
  private virtualStrafe = 0;
  private virtualSprint = false;

  constructor(
    private readonly stage: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly canMove: () => boolean,
    private readonly getSensitivity: () => number,
    private readonly onFootstep: () => void,
    private readonly onMoved: () => void,
  ) {
    this.bind();
  }

  private bind(): void {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.clearInputs);
    document.addEventListener("visibilitychange", this.onVisibility);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
    this.canvas.addEventListener("mousedown", this.onMouseDown);
    window.addEventListener("mousemove", this.onMouseMove);
    window.addEventListener("mouseup", this.onMouseUp);
    // Intercept contextmenu ONLY on the game stage (keep inputs editable normally)
    this.stage.addEventListener("contextmenu", this.onContextMenu);
    this.stage.addEventListener("dragstart", this.onDragStart);
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.clearInputs);
    document.removeEventListener("visibilitychange", this.onVisibility);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
    this.canvas.removeEventListener("mousedown", this.onMouseDown);
    window.removeEventListener("mousemove", this.onMouseMove);
    window.removeEventListener("mouseup", this.onMouseUp);
    this.stage.removeEventListener("contextmenu", this.onContextMenu);
    this.stage.removeEventListener("dragstart", this.onDragStart);
  }

  readonly clearInputs = (): void => {
    this.keys.clear();
    this.rmbDragging = false;
    this.virtualForward = 0;
    this.virtualStrafe = 0;
    this.virtualSprint = false;
  };

  addLookDelta(yawDelta: number, pitchDelta: number): void {
    this.pendingYawDelta += yawDelta;
    this.pendingPitchDelta += pitchDelta;
  }

  setVirtualMove(forward: number, strafe: number, sprint: boolean): void {
    this.virtualForward = Math.max(-1, Math.min(1, forward));
    this.virtualStrafe = Math.max(-1, Math.min(1, strafe));
    this.virtualSprint = sprint;
  }

  requestPointerLockSafe(): void {
    try {
      const fn = this.canvas.requestPointerLock;
      if (typeof fn === "function") {
        const res = fn.call(this.canvas) as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === "function") {
          res.catch(() => {
            // Smooth fallback to RMB drag & arrow keys when Pointer Lock is declined
          });
        }
      }
    } catch {
      // Smooth fallback
    }
  }

  releasePointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (isTypingInField()) return;
    if (!this.canMove()) return;
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onVisibility = (): void => {
    if (document.hidden) this.clearInputs();
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (!this.pointerLocked) {
      this.rmbDragging = false;
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.canMove()) return;
    if (e.button === 2) {
      e.preventDefault();
      this.rmbDragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    }
  };

  private pendingYawDelta = 0;
  private pendingPitchDelta = 0;

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.canMove()) return;
    const sens = 0.0024 * this.getSensitivity();
    if (this.pointerLocked) {
      this.pendingYawDelta -= e.movementX * sens;
      this.pendingPitchDelta -= e.movementY * sens;
    } else if (this.rmbDragging) {
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.pendingYawDelta -= dx * sens * 1.35;
      this.pendingPitchDelta -= dy * sens * 1.35;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      this.rmbDragging = false;
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target) {
      const tag = target.tagName.toLowerCase();
      if (tag === "input" || tag === "textarea") return;
    }
    e.preventDefault();
  };

  private onDragStart = (e: DragEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target) {
      const tag = target.tagName.toLowerCase();
      if (tag === "input" || tag === "textarea") return;
    }
    e.preventDefault();
  };

  update(dt: number, pose: PlayerPose, colliders: Collider[]): void {
    if (!this.canMove()) {
      this.pendingYawDelta = 0;
      this.pendingPitchDelta = 0;
      return;
    }

    // Apply mouse look deltas
    pose.yaw += this.pendingYawDelta;
    pose.pitch += this.pendingPitchDelta;
    this.pendingYawDelta = 0;
    this.pendingPitchDelta = 0;

    // Backup arrow-key look turning
    if (this.keys.has("ArrowLeft")) pose.yaw += ARROW_TURN_SPEED * dt;
    if (this.keys.has("ArrowRight")) pose.yaw -= ARROW_TURN_SPEED * dt;
    if (this.keys.has("ArrowUp")) pose.pitch += ARROW_TURN_SPEED * 0.72 * dt;
    if (this.keys.has("ArrowDown")) pose.pitch -= ARROW_TURN_SPEED * 0.72 * dt;
    pose.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pose.pitch));

    // WASD horizontal movement + virtual joystick vector relative to yaw (yaw = 0 looks toward -Z)
    let forward = this.virtualForward;
    let strafe = this.virtualStrafe;
    if (this.keys.has("KeyW")) forward += 1;
    if (this.keys.has("KeyS")) forward -= 1;
    if (this.keys.has("KeyD")) strafe += 1;
    if (this.keys.has("KeyA")) strafe -= 1;

    if (Math.abs(forward) > 0.01 || Math.abs(strafe) > 0.01) {
      const len = Math.hypot(forward, strafe);
      if (len > 1) {
        forward /= len;
        strafe /= len;
      }
      const sprint =
        this.virtualSprint ||
        this.keys.has("ShiftLeft") ||
        this.keys.has("ShiftRight");
      const speed = sprint ? SPRINT_SPEED : WALK_SPEED;

      const sinY = Math.sin(pose.yaw);
      const cosY = Math.cos(pose.yaw);
      // Forward vector = (-sinY, -cosY); Right vector = (cosY, -sinY)
      const vx = (-sinY * forward + cosY * strafe) * speed * dt;
      const vz = (-cosY * forward - sinY * strafe) * speed * dt;

      // Separate axis sliding resolution for silky wall gliding
      let nx = pose.x + vx;
      let nz = pose.z;
      if (!collides(nx, nz, PLAYER_RADIUS, colliders)) {
        pose.x = nx;
      }
      nx = pose.x;
      nz = pose.z + vz;
      if (!collides(nx, nz, PLAYER_RADIUS, colliders)) {
        pose.z = nz;
      }

      pose.x = Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, pose.x));
      pose.z = Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, pose.z));

      this.onMoved();
      this.stepAccum += Math.hypot(vx, vz);
      if (this.stepAccum > 1.75) {
        this.stepAccum = 0;
        this.onFootstep();
      }
    } else {
      this.stepAccum = 0;
    }

    pose.y = EYE_HEIGHT;
  }
}

export function collides(
  x: number,
  z: number,
  radius: number,
  colliders: Collider[],
): boolean {
  if (
    x < WORLD_BOUNDS.minX ||
    x > WORLD_BOUNDS.maxX ||
    z < WORLD_BOUNDS.minZ ||
    z > WORLD_BOUNDS.maxZ
  ) {
    return true;
  }
  for (const c of colliders) {
    if (!c.active) continue;
    const cx = Math.max(c.minX, Math.min(x, c.maxX));
    const cz = Math.max(c.minZ, Math.min(z, c.maxZ));
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < radius * radius) {
      return true;
    }
  }
  return false;
}
