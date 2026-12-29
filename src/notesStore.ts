// Independent Multi-Page Linked Player Notes Store (reworld.v04.notes)
// Completely separate from World Tree snapshots, mechanical evidence, and the user's private Obsidian vault.

import type { StorageLike } from "./save";

export const NOTES_KEY = "reworld.v045.notes";
export const QUICKTEST_NOTES_KEY = "reworld.v045.quicktest.notes";
export const LEGACY_V04_NOTES_KEY = "reworld.v04.notes";
export const LEGACY_V04_SAVE_KEY = "reworld.v04.save";
export const LEGACY_V02_SAVE_KEY = "reworld.v02.save";

export interface NotePage {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
  cursorPos: number;
  scrollTop: number;
  sourceNodeId?: string;
  importedFrom?: string;
}

export interface NotesStoreData {
  schemaVersion: 1;
  revision: number;
  activePageId: string | null;
  pages: NotePage[];
  legacyV02Imported: boolean;
}

export interface NotesSaveResult {
  ok: boolean;
  message: string;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function makeId(prefix = "note"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createEmptyNotesStore(): NotesStoreData {
  return {
    schemaVersion: 1,
    revision: 1,
    activePageId: null,
    pages: [],
    legacyV02Imported: false,
  };
}

export function validateNoteTitle(
  rawTitle: string,
  pages: readonly NotePage[],
  excludePageId?: string,
): { ok: true; title: string } | { ok: false; error: string } {
  const title = rawTitle.trim();
  if (!title) return { ok: false, error: "標題不可為空白。" };
  if (/[[\]\r\n]/.test(title)) {
    return { ok: false, error: "標題不可包含方括號 [ ] 或換行。" };
  }
  if (title.length > 80) {
    return { ok: false, error: "標題長度請勿超過 80 字。" };
  }
  const dup = pages.some((p) => p.id !== excludePageId && p.title === title);
  if (dup) return { ok: false, error: `已有同名筆記「${title}」。` };
  return { ok: true, title };
}

export function loadNotesStore(
  storage: StorageLike | null = getDefaultStorage(),
  storageKey = NOTES_KEY,
): { data: NotesStoreData; error?: string } {
  if (!storage) return { data: createEmptyNotesStore() };
  let raw: string | null = null;
  try {
    raw = storage.getItem(storageKey);
  } catch {
    return {
      data: createEmptyNotesStore(),
      error: "無法讀取本機筆記空間（唯讀或已停用），編輯只會保留在本頁，請匯出。",
    };
  }
  if (!raw) return { data: createEmptyNotesStore() };
  try {
    const parsed = JSON.parse(raw) as Partial<NotesStoreData>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.pages)) {
      return {
        data: createEmptyNotesStore(),
        error: "筆記資料格式異常，未覆蓋原資料。",
      };
    }
    const pages: NotePage[] = [];
    for (const p of parsed.pages) {
      if (p && typeof p === "object" && typeof p.id === "string" && typeof p.title === "string") {
        pages.push({
          id: p.id,
          title: p.title,
          body: typeof p.body === "string" ? p.body : "",
          updatedAt: typeof p.updatedAt === "number" ? p.updatedAt : Date.now(),
          cursorPos: typeof p.cursorPos === "number" ? p.cursorPos : 0,
          scrollTop: typeof p.scrollTop === "number" ? p.scrollTop : 0,
          sourceNodeId: typeof p.sourceNodeId === "string" ? p.sourceNodeId : undefined,
          importedFrom: typeof p.importedFrom === "string" ? p.importedFrom : undefined,
        });
      }
    }
    const activePageId =
      typeof parsed.activePageId === "string" && pages.some((p) => p.id === parsed.activePageId)
        ? parsed.activePageId
        : pages[0]?.id ?? null;
    return {
      data: {
        schemaVersion: 1,
        revision: typeof parsed.revision === "number" ? parsed.revision : 1,
        activePageId,
        pages,
        legacyV02Imported: Boolean(parsed.legacyV02Imported),
      },
    };
  } catch {
    return {
      data: createEmptyNotesStore(),
      error: "筆記內容無法解析（已保留原資料）。",
    };
  }
}

export function saveNotesStore(
  data: NotesStoreData,
  storage: StorageLike | null = getDefaultStorage(),
  storageKey = NOTES_KEY,
): NotesSaveResult {
  if (!storage) {
    return { ok: false, message: "只保留在本頁，請匯出" };
  }
  try {
    data.revision = (data.revision ?? 0) + 1;
    const serialized = JSON.stringify(data);
    storage.setItem(storageKey, serialized);
    // Read-back verification (per 02_UI與玩家筆記.md)
    const verify = storage.getItem(storageKey);
    if (verify !== serialized) {
      return { ok: false, message: "寫入驗證失敗，請匯出" };
    }
    return { ok: true, message: "已自動儲存" };
  } catch {
    return { ok: false, message: "只保留在本頁，請匯出" };
  }
}

/**
 * Non-truncating read-only migration of legacy notes (reworld.v04.notes and/or reworld.v02.save).
 * Reads raw JSON strings directly (NEVER truncates at 4000 chars).
 * Never mutates legacy keys, never duplicate-imports, and NEVER runs in quick-test mode.
 */
export function migrateLegacyV02Notes(
  data: NotesStoreData,
  storage: StorageLike | null = getDefaultStorage(),
  now = Date.now(),
  storageKey = NOTES_KEY,
): { imported: boolean; page?: NotePage } {
  if (storageKey !== NOTES_KEY) return { imported: false };
  if (data.legacyV02Imported || !storage) return { imported: false };
  let importedAny = false;
  let firstImported: NotePage | undefined;

  // 1. Read-only copy from reworld.v04.notes (if present & not already imported)
  try {
    const v04Raw = storage.getItem(LEGACY_V04_NOTES_KEY);
    if (v04Raw) {
      const parsed = JSON.parse(v04Raw) as { pages?: NotePage[] };
      if (Array.isArray(parsed?.pages)) {
        for (const p of parsed.pages) {
          if (
            !p ||
            typeof p.title !== "string" ||
            typeof p.body !== "string" ||
            p.body.trim().length === 0
          ) {
            continue;
          }
          if (data.pages.some((ex) => ex.importedFrom === `${LEGACY_V04_NOTES_KEY}:${p.id}`)) {
            continue;
          }
          let title = p.title;
          let n = 2;
          while (data.pages.some((ex) => ex.title === title)) {
            title = `${p.title}（舊版 ${n++}）`;
          }
          const copy: NotePage = {
            id: `legacy-v04-${p.id}`,
            title,
            body: p.body,
            updatedAt: typeof p.updatedAt === "number" ? p.updatedAt : now,
            cursorPos: 0,
            scrollTop: 0,
            sourceNodeId: p.sourceNodeId,
            importedFrom: `${LEGACY_V04_NOTES_KEY}:${p.id}`,
          };
          data.pages.push(copy);
          if (!firstImported) firstImported = copy;
          importedAny = true;
        }
      }
    }
  } catch {
    // Ignore malformed legacy v04 notes
  }

  // 2. Read-only copy from reworld.v02.save playerNotes (if not already imported)
  if (!data.pages.some((p) => p.importedFrom === LEGACY_V02_SAVE_KEY)) {
    try {
      const raw = storage.getItem(LEGACY_V02_SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { knowledge?: { playerNotes?: unknown } };
        const notes = parsed?.knowledge?.playerNotes;
        if (typeof notes === "string" && notes.trim().length > 0) {
          let title = "銀鏡聖所・舊筆記";
          let n = 2;
          while (data.pages.some((p) => p.title === title)) {
            title = `銀鏡聖所・舊筆記（${n++}）`;
          }
          const page: NotePage = {
            id: "legacy-v02-notes",
            title,
            body: notes, // Exact unmodified full string (>4000 chars preserved)
            updatedAt: now,
            cursorPos: 0,
            scrollTop: 0,
            importedFrom: LEGACY_V02_SAVE_KEY,
          };
          data.pages.unshift(page);
          if (!firstImported) firstImported = page;
          importedAny = true;
        }
      }
    } catch {
      // Ignore malformed legacy v02 save
    }
  }

  data.legacyV02Imported = true;
  if (importedAny) {
    if (!data.activePageId && firstImported) data.activePageId = firstImported.id;
    saveNotesStore(data, storage, storageKey);
    return { imported: true, page: firstImported };
  }
  return { imported: false };
}

export function createNotePage(
  data: NotesStoreData,
  title: string,
  body = "",
  sourceNodeId?: string,
  now = Date.now(),
): { ok: true; page: NotePage } | { ok: false; error: string } {
  const check = validateNoteTitle(title, data.pages);
  if (!check.ok) return check;
  const page: NotePage = {
    id: makeId(),
    title: check.title,
    body,
    updatedAt: now,
    cursorPos: body.length,
    scrollTop: 0,
    sourceNodeId,
  };
  data.pages.unshift(page);
  data.activePageId = page.id;
  return { ok: true, page };
}

export function deleteNotePage(data: NotesStoreData, pageId: string): boolean {
  const idx = data.pages.findIndex((p) => p.id === pageId);
  if (idx === -1) return false;
  data.pages.splice(idx, 1);
  if (data.activePageId === pageId) {
    data.activePageId = data.pages[0]?.id ?? null;
  }
  return true;
}

/** Extracts exact `[[Title]]` wikilink targets (deduped in first-seen order). */
export function extractLinks(body: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const re = /\[\[([^\[\]\r\n]+)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const target = m[1].trim();
    if (target && !seen.has(target)) {
      seen.add(target);
      out.push(target);
    }
  }
  return out;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Replaces exact `[[oldTitle]]` references without corrupting similar titles. */
function replaceExactWikilink(body: string, oldTitle: string, newTitle: string): string {
  const re = new RegExp(`\\[\\[\\s*${escapeRegExp(oldTitle)}\\s*\\]\\]`, "g");
  return body.replace(re, `[[${newTitle}]]`);
}

export function renameNotePage(
  data: NotesStoreData,
  pageId: string,
  newRawTitle: string,
  now = Date.now(),
): { ok: true; updatedRefs: number; title: string } | { ok: false; error: string } {
  const page = data.pages.find((p) => p.id === pageId);
  if (!page) return { ok: false, error: "找不到該筆記。" };
  const check = validateNoteTitle(newRawTitle, data.pages, pageId);
  if (!check.ok) return check;
  const oldTitle = page.title;
  if (oldTitle === check.title) {
    return { ok: true, updatedRefs: 0, title: check.title };
  }
  page.title = check.title;
  page.updatedAt = now;
  let updatedRefs = 0;
  for (const p of data.pages) {
    const nextBody = replaceExactWikilink(p.body, oldTitle, check.title);
    if (nextBody !== p.body) {
      p.body = nextBody;
      p.updatedAt = now;
      updatedRefs++;
    }
  }
  return { ok: true, updatedRefs, title: check.title };
}

export interface LinkGraphNeighbor {
  title: string;
  pageId: string | null; // null if unresolved wikilink
  direction: "out" | "in" | "both";
}

export interface LocalLinkGraph {
  centerId: string;
  centerTitle: string;
  outgoing: LinkGraphNeighbor[];
  backlinks: LinkGraphNeighbor[];
  neighbors: LinkGraphNeighbor[]; // deduped 1-hop (never recurses, safe for mutual/self links)
}

export function computeLinkGraph(
  data: NotesStoreData,
  pageId: string,
): LocalLinkGraph | null {
  const center = data.pages.find((p) => p.id === pageId);
  if (!center) return null;
  const byTitle = new Map<string, NotePage>();
  for (const p of data.pages) byTitle.set(p.title, p);

  const outTitles = extractLinks(center.body).filter((t) => t !== center.title);
  const outSet = new Set(outTitles);

  const backPages: NotePage[] = [];
  for (const p of data.pages) {
    if (p.id === center.id) continue;
    const links = extractLinks(p.body);
    if (links.includes(center.title)) {
      backPages.push(p);
    }
  }
  const backTitleSet = new Set(backPages.map((p) => p.title));

  const outgoing: LinkGraphNeighbor[] = outTitles.map((t) => ({
    title: t,
    pageId: byTitle.get(t)?.id ?? null,
    direction: backTitleSet.has(t) ? "both" : "out",
  }));

  const backlinks: LinkGraphNeighbor[] = backPages.map((p) => ({
    title: p.title,
    pageId: p.id,
    direction: outSet.has(p.title) ? "both" : "in",
  }));

  const neighborMap = new Map<string, LinkGraphNeighbor>();
  for (const o of outgoing) neighborMap.set(o.title, o);
  for (const b of backlinks) {
    if (!neighborMap.has(b.title)) neighborMap.set(b.title, b);
  }

  return {
    centerId: center.id,
    centerTitle: center.title,
    outgoing,
    backlinks,
    neighbors: Array.from(neighborMap.values()),
  };
}

export function searchNotePages(data: NotesStoreData, query: string): NotePage[] {
  const q = query.trim().toLowerCase();
  if (!q) return data.pages;
  return data.pages.filter(
    (p) =>
      p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q),
  );
}

export function exportNotesJSON(data: NotesStoreData): string {
  return JSON.stringify(
    {
      format: "reworld-notes-v1",
      exportedAt: new Date().toISOString(),
      pages: data.pages.map((p) => ({
        title: p.title,
        body: p.body,
        sourceNodeId: p.sourceNodeId,
        updatedAt: p.updatedAt,
      })),
    },
    null,
    2,
  );
}

export function exportPageMarkdown(page: NotePage): string {
  const header = page.sourceNodeId
    ? `---\nsource_node: ${page.sourceNodeId}\nupdated_at: ${new Date(page.updatedAt).toISOString()}\n---\n\n`
    : "";
  return `${header}# ${page.title}\n\n${page.body}\n`;
}

/**
 * Strict JSON import: creates unique copy suffixes on title collision and rewrites
 * internal `[[...]]` links within the imported batch so imported copies stay linked to each other.
 * Never touches existing pages or executes code/HTML.
 */
export function importNotesJSON(
  data: NotesStoreData,
  rawJson: string,
  now = Date.now(),
): { ok: true; addedCount: number; renamedMap: Record<string, string> } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "匯入檔案不是合法的 JSON 格式。" };
  }
  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "匯入內容格式錯誤。" };
  }
  const rec = parsed as { pages?: unknown };
  if (!Array.isArray(rec.pages) || rec.pages.length === 0) {
    return { ok: false, error: "匯入檔案缺少有效的 pages 陣列。" };
  }
  const incoming: { title: string; body: string; sourceNodeId?: string }[] = [];
  for (const item of rec.pages) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "匯入項目結構損壞。" };
    }
    const r = item as Record<string, unknown>;
    if (typeof r.title !== "string" || typeof r.body !== "string") {
      return { ok: false, error: "匯入筆記缺少標題或內文。" };
    }
    const trimmed = r.title.trim();
    if (!trimmed || /[[\]\r\n]/.test(trimmed)) {
      return { ok: false, error: `無效的筆記標題：「${r.title}」。` };
    }
    incoming.push({
      title: trimmed,
      body: r.body,
      sourceNodeId: typeof r.sourceNodeId === "string" ? r.sourceNodeId : undefined,
    });
  }

  // First pass: assign unique titles (keep original if free; else append （匯入副本） / numbered)
  const existingTitles = new Set(data.pages.map((p) => p.title));
  const renamedMap: Record<string, string> = {};
  for (const inc of incoming) {
    let candidate = inc.title;
    if (existingTitles.has(candidate)) {
      candidate = `${inc.title}（匯入副本）`;
      let n = 2;
      while (existingTitles.has(candidate)) {
        candidate = `${inc.title}（匯入副本 ${n++}）`;
      }
    }
    existingTitles.add(candidate);
    renamedMap[inc.title] = candidate;
  }

  // Second pass: rewrite internal wikilinks across imported copies
  for (const inc of incoming) {
    let body = inc.body;
    for (const [oldT, newT] of Object.entries(renamedMap)) {
      if (oldT !== newT) {
        body = replaceExactWikilink(body, oldT, newT);
      }
    }
    data.pages.push({
      id: makeId("imp"),
      title: renamedMap[inc.title],
      body,
      updatedAt: now,
      cursorPos: 0,
      scrollTop: 0,
      sourceNodeId: inc.sourceNodeId,
      importedFrom: "json-import",
    });
  }

  return { ok: true, addedCount: incoming.length, renamedMap };
}
