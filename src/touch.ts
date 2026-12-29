// Multi-touch virtual joystick (left half) + smooth drag look (right half)
// Supports simultaneous move + camera rotation with Pointer Events and safe-area clamping.
import type { TouchMode } from "./state";

export function detectTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
      return true;
    }
  } catch {
    // ignore
  }
  return (navigator.maxTouchPoints ?? 0) > 0 || "ontouchstart" in window;
}

export function resolveTouchEnabled(mode: TouchMode): boolean {
  if (mode === "on") return true;
  if (mode === "off") return false;
  return detectTouchDevice();
}

export interface TouchControllerHooks {
  isActive(): boolean;
  canMove?(): boolean;
  getSensitivity(): number;
  onMove(forward: number, strafe: number, sprint: boolean): void;
  onLook(yawDelta: number, pitchDelta: number): void;
  onFirstGesture(): void;
}

const MAX_RADIUS = 46;
const DEADZONE = 0.12;
const SPRINT_THRESHOLD = 0.85;

export class TouchController {
  private movePointerId: number | null = null;
  private moveOriginX = 0;
  private moveOriginY = 0;

  private lookPointerId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;

  private padEl: HTMLElement | null = null;
  private baseEl: HTMLElement | null = null;
  private knobEl: HTMLElement | null = null;

  constructor(private readonly hooks: TouchControllerHooks) {
    window.addEventListener("blur", this.resetAll);
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  attach(
    padEl: HTMLElement | null,
    baseEl: HTMLElement | null,
    knobEl: HTMLElement | null,
  ): void {
    this.detach();
    this.padEl = padEl;
    this.baseEl = baseEl;
    this.knobEl = knobEl;
    if (!padEl) return;
    padEl.addEventListener("pointerdown", this.onPointerDown);
    padEl.addEventListener("pointermove", this.onPointerMove);
    padEl.addEventListener("pointerup", this.onPointerUp);
    padEl.addEventListener("pointercancel", this.onPointerUp);
  }

  detach(): void {
    if (this.padEl) {
      this.padEl.removeEventListener("pointerdown", this.onPointerDown);
      this.padEl.removeEventListener("pointermove", this.onPointerMove);
      this.padEl.removeEventListener("pointerup", this.onPointerUp);
      this.padEl.removeEventListener("pointercancel", this.onPointerUp);
    }
    this.padEl = null;
    this.baseEl = null;
    this.knobEl = null;
    this.resetAll();
  }

  dispose(): void {
    this.detach();
    window.removeEventListener("blur", this.resetAll);
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  private onVisibility = (): void => {
    if (document.hidden) this.resetAll();
  };

  readonly resetAll = (): void => {
    this.movePointerId = null;
    this.lookPointerId = null;
    this.hooks.onMove(0, 0, false);
    this.resetJoystickVisual();
  };

  private resetJoystickVisual(): void {
    if (this.baseEl) {
      this.baseEl.classList.remove("is-active", "is-sprint");
      this.baseEl.style.left = "";
      this.baseEl.style.top = "";
      this.baseEl.style.bottom = "";
    }
    if (this.knobEl) {
      this.knobEl.style.transform = "translate(-50%, -50%)";
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.hooks.isActive()) return;
    // Let mouse right-click drag handle desktop fallback look untouched
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const target = e.target as HTMLElement | null;
    if (
      target &&
      target.closest("button, input, textarea, .touch-btn, .inspect-bar, .menu-sheet")
    ) {
      return;
    }

    this.hooks.onFirstGesture();
    e.preventDefault();

    const half = window.innerWidth * 0.5;
    const allowMove = this.hooks.canMove ? this.hooks.canMove() : true;
    if (e.clientX < half && allowMove && this.movePointerId === null) {
      this.movePointerId = e.pointerId;
      const clampedX = Math.max(72, Math.min(half - 24, e.clientX));
      const clampedY = Math.max(72, Math.min(window.innerHeight - 72, e.clientY));
      this.moveOriginX = clampedX;
      this.moveOriginY = clampedY;
      if (this.baseEl) {
        this.baseEl.classList.add("is-active");
        this.baseEl.classList.remove("is-sprint");
        this.baseEl.style.left = `${clampedX}px`;
        this.baseEl.style.top = `${clampedY}px`;
        this.baseEl.style.bottom = "auto";
      }
      if (this.knobEl) {
        this.knobEl.style.transform = "translate(-50%, -50%)";
      }
      try {
        this.padEl?.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported in synthetic event
      }
    } else if (e.clientX >= half && this.lookPointerId === null) {
      this.lookPointerId = e.pointerId;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
      try {
        this.padEl?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.hooks.isActive()) return;

    if (e.pointerId === this.movePointerId) {
      e.preventDefault();
      let dx = e.clientX - this.moveOriginX;
      let dy = e.clientY - this.moveOriginY;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, MAX_RADIUS);
      if (dist > MAX_RADIUS && dist > 0) {
        dx = (dx / dist) * MAX_RADIUS;
        dy = (dy / dist) * MAX_RADIUS;
      }

      if (this.knobEl) {
        this.knobEl.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;
      }

      const mag = clampedDist / MAX_RADIUS;
      if (mag < DEADZONE) {
        this.baseEl?.classList.remove("is-sprint");
        this.hooks.onMove(0, 0, false);
      } else {
        const sprint = mag >= SPRINT_THRESHOLD;
        this.baseEl?.classList.toggle("is-sprint", sprint);
        this.hooks.onMove(-dy / MAX_RADIUS, dx / MAX_RADIUS, sprint);
      }
    } else if (e.pointerId === this.lookPointerId) {
      e.preventDefault();
      const dx = e.clientX - this.lookLastX;
      const dy = e.clientY - this.lookLastY;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
      const sens = 0.0042 * this.hooks.getSensitivity();
      this.hooks.onLook(-dx * sens, -dy * sens);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.movePointerId) {
      this.movePointerId = null;
      this.hooks.onMove(0, 0, false);
      this.resetJoystickVisual();
    } else if (e.pointerId === this.lookPointerId) {
      this.lookPointerId = null;
    }
  };
}
