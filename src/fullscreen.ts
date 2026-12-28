// Fullscreen API helper (standard + webkit prefix) with silent landscape lock
// and graceful iOS Safari fallback guidance (never throws).

export const IOS_FULLSCREEN_HINT =
  "iOS 請點瀏覽器分享 → 加入主畫面，即可全螢幕遊玩";

export interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
}

export interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export interface OrientationLike {
  lock?: (orientation: string) => Promise<void> | void;
}

export interface ScreenLike {
  orientation?: OrientationLike;
}

export interface FullscreenToggleResult {
  ok: boolean;
  active: boolean;
  iosFallback: boolean;
}

export function isFullscreenActive(doc: Document | undefined = globalThis.document): boolean {
  if (!doc) return false;
  const wdoc = doc as WebkitDocument;
  return Boolean(doc.fullscreenElement || wdoc.webkitFullscreenElement);
}

export function isFullscreenSupported(doc: Document | undefined = globalThis.document): boolean {
  if (!doc || !doc.documentElement) return false;
  const wdoc = doc as WebkitDocument;
  if (doc.fullscreenEnabled === false && wdoc.webkitFullscreenEnabled === false) {
    return false;
  }
  const el = doc.documentElement as WebkitElement;
  return (
    typeof el.requestFullscreen === "function" ||
    typeof el.webkitRequestFullscreen === "function"
  );
}

export async function toggleFullscreen(opts: {
  isTouch: boolean;
  doc?: Document;
  screenObj?: ScreenLike;
}): Promise<FullscreenToggleResult> {
  const doc = opts.doc ?? globalThis.document;
  const screenObj = opts.screenObj ?? (globalThis.screen as ScreenLike | undefined);
  if (!doc || !doc.documentElement) {
    return { ok: false, active: false, iosFallback: true };
  }

  const wdoc = doc as WebkitDocument;

  if (isFullscreenActive(doc)) {
    try {
      if (typeof doc.exitFullscreen === "function") {
        await doc.exitFullscreen();
      } else if (typeof wdoc.webkitExitFullscreen === "function") {
        await wdoc.webkitExitFullscreen();
      }
      return { ok: true, active: false, iosFallback: false };
    } catch {
      return { ok: false, active: isFullscreenActive(doc), iosFallback: false };
    }
  }

  if (!isFullscreenSupported(doc)) {
    return { ok: false, active: false, iosFallback: true };
  }

  const el = doc.documentElement as WebkitElement;
  try {
    if (typeof el.requestFullscreen === "function") {
      await el.requestFullscreen();
    } else if (typeof el.webkitRequestFullscreen === "function") {
      await el.webkitRequestFullscreen();
    } else {
      return { ok: false, active: false, iosFallback: true };
    }
  } catch {
    return { ok: false, active: false, iosFallback: true };
  }

  // On touch devices, attempt landscape lock silently (some browsers reject without error)
  if (opts.isTouch && screenObj?.orientation && typeof screenObj.orientation.lock === "function") {
    try {
      await screenObj.orientation.lock("landscape");
    } catch {
      // Silently ignore unsupported or denied orientation lock
    }
  }

  return { ok: true, active: true, iosFallback: false };
}

export function onFullscreenChange(
  cb: () => void,
  doc: Document | undefined = globalThis.document,
): () => void {
  if (!doc) return () => {};
  doc.addEventListener("fullscreenchange", cb);
  doc.addEventListener("webkitfullscreenchange", cb);
  return () => {
    doc.removeEventListener("fullscreenchange", cb);
    doc.removeEventListener("webkitfullscreenchange", cb);
  };
}
