// Exploration Journal (J) — Discoveries, Branch Script & Compound Workbench,
// and Independent Multi-Page Linked Notes (reworld.v04.notes)
// Strictly separated from World Tree mechanical evidence and the user's private Obsidian vault.
import {
  BRANCH_GLYPHS,
  CHAPTER1_NEW_GLYPH_IDS,
  lookupCompound,
  renderBranchGlyphSVG,
  renderCompoundSVG,
} from "./branchScript";
import { GLYPH_DEFS, GLYPH_ORDER, renderGlyphSVG, type GlyphId } from "./glyphs";
import {
  computeLinkGraph,
  createNotePage,
  deleteNotePage,
  exportNotesJSON,
  exportPageMarkdown,
  importNotesJSON,
  renameNotePage,
  saveNotesStore,
  searchNotePages,
  type NotesStoreData,
} from "./notesStore";
import type { GameState, KnowledgeEntry } from "./state";

export interface JournalCallbacks {
  onClose(): void;
  onSave(): void;
  onJumpNode?(nodeId: string): void;
}

type JournalTab = "entries" | "glyphs" | "notes";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtTime(ts: number): string {
  if (!ts) return "";
  return new Date(ts).toLocaleTimeString("zh-Hant", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class JournalView {
  private tab: JournalTab = "entries";
  private hasEditedNote = false;
  private selectedEntryId: string | null = null;
  private searchQuery = "";
  private noteStatus = "";
  private noteError = "";
  private showRename = false;
  private showLinkPicker = false;
  // Compound Workbench state (left × right ordered radicals)
  private wbLeft = 2; // 影
  private wbRight = 6; // 印

  private renderLinksPanelHtml(notes: NotesStoreData, activePageId: string | null): string {
    const graph = activePageId ? computeLinkGraph(notes, activePageId) : null;
    if (!graph) {
      return `<div class="jn-muted">選取或建立筆記後顯示關聯。</div>`;
    }
    const w = 240;
    const h = 154;
    const cx = w / 2;
    const cy = h / 2;
    const nCount = graph.neighbors.length;
    const edges = graph.neighbors
      .map((nb, i) => {
        const a = (i / Math.max(1, nCount)) * Math.PI * 2 - Math.PI / 2;
        const nx = cx + Math.cos(a) * 76;
        const ny = cy + Math.sin(a) * 50;
        const labelY = ny < cy - 8 ? ny - 13 : ny + 19;
        return `
          <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${nb.pageId ? "#8fe1d3" : "rgba(154,169,185,0.4)"}" stroke-width="1.4" ${nb.pageId ? "" : 'stroke-dasharray="4 3"'} />
          <g class="jn-graph-node" data-jump-title="${esc(nb.title)}" style="cursor:pointer">
            <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="7" fill="${nb.pageId ? "#102937" : "#141e2b"}" stroke="${nb.direction === "both" ? "#f5cd83" : "#8fe1d3"}" stroke-width="1.6" />
            <text x="${nx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" fill="#e8edf2" font-size="11">${esc(nb.title.slice(0, 6))}</text>
          </g>
        `;
      })
      .join("");
    const graphSvg = `
      <svg viewBox="0 0 ${w} ${h}" class="jn-graph-svg" aria-label="局部關聯圖">
        ${edges}
        <circle cx="${cx}" cy="${cy}" r="11" fill="#8fe1d3" />
        <text x="${cx}" y="${cy + 24}" text-anchor="middle" fill="#dcebff" font-size="11" font-weight="600">${esc(graph.centerTitle.slice(0, 6))}</text>
      </svg>
    `;
    return `
      <div class="jn-links-box">
        <div class="jn-group-title">局部關聯圖</div>
        ${graphSvg}
      </div>
      <div class="jn-links-box">
        <div class="jn-group-title">出向連結 (${graph.outgoing.length})</div>
        <div class="jn-link-list">
          ${
            graph.outgoing.length
              ? graph.outgoing
                  .map(
                    (o) =>
                      `<button class="jn-chip ${o.pageId ? "" : "is-missing"}" data-jump-title="${esc(o.title)}">${esc(o.title)}${o.pageId ? "" : "（待建立）"}</button>`,
                  )
                  .join("")
              : `<span class="jn-muted">無</span>`
          }
        </div>
      </div>
      <div class="jn-links-box">
        <div class="jn-group-title">反向連結 (${graph.backlinks.length})</div>
        <div class="jn-link-list">
          ${
            graph.backlinks.length
              ? graph.backlinks
                  .map(
                    (b) =>
                      `<button class="jn-chip" data-jump-title="${esc(b.title)}">${esc(b.title)}</button>`,
                  )
                  .join("")
              : `<span class="jn-muted">無</span>`
          }
        </div>
      </div>
    `;
  }

  private bindJumpLinks(
    scope: HTMLElement,
    container: HTMLElement,
    state: GameState,
    notes: NotesStoreData,
    cb: JournalCallbacks,
  ): void {
    scope.querySelectorAll<HTMLElement>("[data-jump-title]").forEach((el) => {
      el.addEventListener("click", () => {
        const title = el.getAttribute("data-jump-title");
        if (!title) return;
        const target = notes.pages.find((p) => p.title === title);
        if (target) {
          notes.activePageId = target.id;
        } else {
          createNotePage(notes, title, "", state.activeNodeId);
          saveNotesStore(notes);
        }
        this.hasEditedNote = true;
        this.noteError = "";
        this.render(container, state, notes, cb);
      });
    });
  }

  render(
    container: HTMLElement,
    state: GameState,
    notes: NotesStoreData,
    cb: JournalCallbacks,
  ): void {
    const entries = Object.values(state.knowledge.entries).sort(
      (a, b) => b.discoveredAt - a.discoveredAt,
    );
    const leads = entries.filter((e) => e.category === "lead" && !e.resolved);
    const verified = entries.filter((e) => e.status === "verified");
    const observed = entries.filter(
      (e) => e.status === "observed" && !(e.category === "lead" && !e.resolved),
    );

    const activeEntry: KnowledgeEntry | undefined = this.selectedEntryId
      ? state.knowledge.entries[this.selectedEntryId]
      : undefined;

    const discoveredGlyphs = GLYPH_ORDER.filter(
      (id) => state.knowledge.glyphs[id].discovered,
    );
    const discoveredBranchIds = state.knowledge.discoveredBranchGlyphs ?? [];

    const renderGroup = (title: string, badge: string, list: KnowledgeEntry[]) => {
      if (!list.length) return "";
      return `
        <section class="jn-group">
          <h4 class="jn-group-title">${title} <span class="jn-count">${list.length}</span></h4>
          <div class="jn-list">
            ${list
              .map(
                (e) => `
              <button class="jn-row ${e.id === this.selectedEntryId ? "is-active" : ""}" data-entry-id="${esc(e.id)}">
                <span class="jn-row-title">${esc(e.title)}</span>
                <span class="jn-row-badge ${badge}">${e.status === "verified" ? "已驗證" : e.category === "lead" && !e.resolved ? "待調查" : "事實"}</span>
              </button>`,
              )
              .join("")}
          </div>
        </section>
      `;
    };

    const entriesBody = `
      <div class="jn-split">
        <div class="jn-col-list">
          ${renderGroup("待調查事項", "badge-lead", leads)}
          ${renderGroup("已驗證知識", "badge-verified", verified)}
          ${renderGroup("已觀察事實", "badge-fact", observed)}
        </div>
        <div class="jn-col-detail">
          ${
            activeEntry
              ? `
            <div class="jn-detail-card">
              <div class="jn-detail-meta">
                <span>來源：${esc(activeEntry.source)}</span>
                <span>${fmtTime(activeEntry.discoveredAt)}</span>
              </div>
              <h3>${esc(activeEntry.title)}</h3>
              <p class="jn-detail-fact">${esc(activeEntry.fact)}</p>
              <div class="jn-entry-actions">
                <button class="btn-ghost" data-cite-entry="${esc(activeEntry.id)}">引用至筆記</button>
              </div>
              ${
                activeEntry.relatedIds.length
                  ? `<div class="jn-related">
                      <span class="jn-related-label">關聯線索</span>
                      <div class="jn-related-chips">
                        ${activeEntry.relatedIds
                          .map((rid) => state.knowledge.entries[rid])
                          .filter(Boolean)
                          .map(
                            (re) =>
                              `<button class="jn-chip" data-entry-id="${esc(re.id)}">${esc(re.title)}</button>`,
                          )
                          .join("")}
                      </div>
                    </div>`
                  : ""
              }
            </div>
          `
              : `<div class="jn-empty">從左側選取一條紀錄，檢視來源與相關線索。</div>`
          }
        </div>
      </div>
    `;

    // Compound workbench preview (strictly ordered left × right!)
    const wbCompound = lookupCompound(this.wbLeft, this.wbRight);
    const wbChoices = BRANCH_GLYPHS.filter(
      (g) =>
        [1, 2, 3, 4, 5, 6, 7, 8, 19, 20, 23, 24].includes(g.num),
    );
    const glyphsBody = `
      <div class="jn-workbench">
        <div class="jn-wb-head">
          <strong>枝刻文合字臺</strong>
          <span>左限定來源／用途 · 右決定類別（順序會改變意義）</span>
        </div>
        <div class="jn-wb-row">
          <label>左字
            <select id="wb-left">
              ${wbChoices.map((g) => `<option value="${g.num}" ${g.num === this.wbLeft ? "selected" : ""}>${g.id} ${esc(g.name)}</option>`).join("")}
            </select>
          </label>
          <span class="jn-wb-plus">×</span>
          <label>右字
            <select id="wb-right">
              ${wbChoices.map((g) => `<option value="${g.num}" ${g.num === this.wbRight ? "selected" : ""}>${g.id} ${esc(g.name)}</option>`).join("")}
            </select>
          </label>
          <button class="btn-ghost" id="wb-swap" title="交換左右順序">交換順序</button>
          <div class="jn-wb-preview">
            ${renderCompoundSVG(this.wbLeft, this.wbRight, { width: 118, color: wbCompound ? "#DCEBFF" : "#9AA9B9" })}
            <div class="jn-wb-meta">
              <strong class="jn-wb-name">${wbCompound ? `${esc(wbCompound.id)} ${esc(wbCompound.name)}` : "尚未辨義"}</strong>
              <span>${wbCompound ? esc(wbCompound.meaning) : "此排列尚未登錄已知合字"}</span>
            </div>
          </div>
        </div>
      </div>

      <h4 class="jn-group-title" style="margin-top:16px">舊有字紋（${discoveredGlyphs.length}/${GLYPH_ORDER.length}）</h4>
      <div class="jn-glyph-grid">
        ${
          discoveredGlyphs.length
            ? discoveredGlyphs
                .map((id: GlyphId) => {
                  const def = GLYPH_DEFS[id];
                  const k = state.knowledge.glyphs[id];
                  return `
                <div class="jn-glyph-item ${k.verified ? "is-verified" : ""}">
                  <div class="jn-glyph-art">
                    ${renderGlyphSVG(id, { size: 52, color: k.verified ? "#DCEBFF" : "#A9D8FF", glow: k.verified })}
                  </div>
                  <div class="jn-glyph-info">
                    <div class="jn-glyph-head">
                      <span class="jn-glyph-code">${esc(def.neutralCode)}</span>
                      <span class="jn-row-badge ${k.verified ? "badge-verified" : "badge-guess"}">${k.verified ? `已驗證：${esc(def.verifiedMeaning)}` : "推測"}</span>
                    </div>
                    <div class="jn-glyph-source">${esc(k.source)} · ${fmtTime(k.discoveredAt)}</div>
                    <input class="jn-guess-input" type="text" maxlength="40" placeholder="寫下你的推測…" value="${esc(k.guess)}" data-glyph-guess="${id}" />
                  </div>
                </div>
              `;
                })
                .join("")
            : `<div class="jn-empty">尚未記錄任何舊有字紋。</div>`
        }
      </div>

      ${
        discoveredBranchIds.length
          ? `<h4 class="jn-group-title" style="margin-top:16px">第一章新增枝刻字根（${discoveredBranchIds.length}/${CHAPTER1_NEW_GLYPH_IDS.length}）</h4>
             <div class="jn-glyph-grid">
               ${discoveredBranchIds
                 .map((gid) => BRANCH_GLYPHS.find((g) => g.id === gid))
                 .filter((g): g is NonNullable<typeof g> => Boolean(g))
                 .map(
                   (g) => `
                 <div class="jn-glyph-item is-verified">
                   <div class="jn-glyph-art">${renderBranchGlyphSVG(g.id, { size: 46, color: "#8fe1d3" })}</div>
                   <div class="jn-glyph-info">
                     <div class="jn-glyph-head">
                       <span class="jn-glyph-code">${esc(g.id)} · ${esc(g.name)}</span>
                       <span class="jn-row-badge badge-verified">已收錄</span>
                     </div>
                     <div class="jn-glyph-source">${esc(g.clue)}</div>
                   </div>
                 </div>`,
                 )
                 .join("")}
             </div>`
          : ""
      }
    `;

    // Multi-page Linked Notes Tab
    const filteredPages = searchNotePages(notes, this.searchQuery);
    const activePage =
      notes.pages.find((p) => p.id === notes.activePageId) ?? notes.pages[0] ?? null;
    if (activePage) notes.activePageId = activePage.id;

    const notesBody = `
      <div class="jn-notes-layout">
        <aside class="jn-notes-sidebar">
          <div class="jn-notes-side-top">
            <input type="search" id="jn-search" class="jn-search-input" placeholder="搜尋標題或內文…" value="${esc(this.searchQuery)}" />
            <button class="btn-primary jn-new-btn" id="jn-new-page">＋ 新增筆記</button>
          </div>
          <div class="jn-page-list">
            ${
              filteredPages.length
                ? filteredPages
                    .map(
                      (p) => `
                    <button class="jn-row ${activePage?.id === p.id ? "is-active" : ""}" data-page-id="${esc(p.id)}">
                      <span class="jn-row-title">${esc(p.title)}</span>
                      <span class="jn-row-badge badge-fact">${fmtTime(p.updatedAt)}</span>
                    </button>`,
                    )
                    .join("")
                : `<div class="jn-empty" style="padding:10px 4px">尚無符合的筆記。</div>`
            }
          </div>
          <div class="jn-notes-io">
            <button class="btn-ghost" id="jn-export-json">匯出 JSON</button>
            <button class="btn-ghost" id="jn-import-json-btn">匯入副本</button>
            <input type="file" id="jn-import-file" accept=".json,application/json" style="display:none" />
          </div>
        </aside>

        <section class="jn-notes-editor">
          ${
            activePage
              ? `
            <div class="jn-editor-head">
              ${
                this.showRename
                  ? `<input type="text" id="jn-rename-input" class="jn-rename-input" value="${esc(activePage.title)}" maxlength="80" />
                     <button class="btn-primary" id="jn-rename-save">儲存名稱</button>
                     <button class="btn-ghost" id="jn-rename-cancel">取消</button>`
                  : `<h3 class="jn-editor-title">${esc(activePage.title)}</h3>
                     <button class="btn-ghost" id="jn-rename-open">改名</button>`
              }
              <button class="btn-ghost" id="jn-link-open">連到筆記</button>
              <button class="btn-ghost" id="jn-export-md">匯出 MD</button>
              <button class="btn-ghost" id="jn-delete-page">刪除</button>
              <span class="jn-save-status" id="jn-save-status">${esc(this.noteStatus || "已自動儲存")}</span>
            </div>
            ${this.noteError ? `<div class="jn-note-error" role="alert">${esc(this.noteError)}</div>` : ""}
            ${
              this.showLinkPicker
                ? `<div class="jn-link-picker">
                     <span>插入 [[頁名]]：</span>
                     ${notes.pages
                       .filter((p) => p.id !== activePage.id)
                       .map((p) => `<button class="jn-chip" data-insert-link="${esc(p.title)}">${esc(p.title)}</button>`)
                       .join("") || "<span>尚無其他頁面</span>"}
                     <button class="btn-ghost" id="jn-link-close">關閉</button>
                   </div>`
                : ""
            }
            <textarea id="jn-notes-area" class="jn-notes-area" placeholder="自由記錄觀察與推測；使用 [[筆記標題]] 建立雙向連結…">${esc(activePage.body)}</textarea>
          `
              : `<div class="jn-empty">點擊左側「＋ 新增筆記」建立你的第一頁個人筆記。即使完全不寫筆記也能正常通關。</div>`
          }
        </section>

        <aside class="jn-notes-links" id="jn-notes-links">
          ${this.renderLinksPanelHtml(notes, activePage?.id ?? null)}
        </aside>
      </div>
    `;

    container.innerHTML = `
      <div class="jn-overlay" role="dialog" aria-label="探索筆記">
        <div class="jn-shell">
          <header class="jn-header">
            <div class="jn-title-wrap">
              <span class="jn-title">探索筆記</span>
              <span class="jn-note-sep">推測與證據分離 · 獨立本機儲存</span>
            </div>
            <div class="jn-tabs" role="tablist">
              <button class="jn-tab ${this.tab === "entries" ? "is-active" : ""}" data-tab="entries">發現紀錄</button>
              <button class="jn-tab ${this.tab === "glyphs" ? "is-active" : ""}" data-tab="glyphs">古代文字 (${discoveredGlyphs.length}/${GLYPH_ORDER.length})</button>
              <button class="jn-tab ${this.tab === "notes" ? "is-active" : ""}" data-tab="notes">自由筆記 (${notes.pages.length})</button>
            </div>
            <button class="btn-ghost" data-jn-close="1">返回</button>
          </header>
          <div class="jn-body">
            ${this.tab === "entries" ? entriesBody : this.tab === "glyphs" ? glyphsBody : notesBody}
          </div>
        </div>
      </div>
    `;

    // Restore cursor & scrollTop when re-entering active note editor
    const notesArea = container.querySelector<HTMLTextAreaElement>("#jn-notes-area");
    if (notesArea && activePage) {
      notesArea.scrollTop = activePage.scrollTop;
      const safePos = Math.min(activePage.cursorPos ?? 0, notesArea.value.length);
      notesArea.setSelectionRange(safePos, safePos);
      notesArea.addEventListener("input", (e) => {
        activePage.body = notesArea.value;
        activePage.updatedAt = Date.now();
        activePage.cursorPos = notesArea.selectionStart ?? activePage.body.length;
        activePage.scrollTop = notesArea.scrollTop;
        this.hasEditedNote = true;
        const sr = saveNotesStore(notes);
        this.noteStatus = sr.message;
        const stEl = container.querySelector("#jn-save-status");
        if (stEl) stEl.textContent = sr.message;
        if (!(e as InputEvent).isComposing) {
          const linksPanel = container.querySelector<HTMLElement>("#jn-notes-links");
          if (linksPanel) {
            linksPanel.innerHTML = this.renderLinksPanelHtml(notes, activePage.id);
            this.bindJumpLinks(linksPanel, container, state, notes, cb);
          }
        }
      });
      notesArea.addEventListener("scroll", () => {
        activePage.scrollTop = notesArea.scrollTop;
      });
      notesArea.addEventListener("keyup", () => {
        activePage.cursorPos = notesArea.selectionStart ?? activePage.body.length;
      });
      notesArea.addEventListener("click", () => {
        activePage.cursorPos = notesArea.selectionStart ?? activePage.body.length;
      });
    }

    container.querySelector("[data-jn-close]")?.addEventListener("click", () => {
      if (activePage && notesArea) {
        activePage.cursorPos = notesArea.selectionStart ?? activePage.body.length;
        activePage.scrollTop = notesArea.scrollTop;
        saveNotesStore(notes);
      }
      cb.onClose();
    });

    container.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.getAttribute("data-tab") as JournalTab;
        if (next) {
          this.tab = next;
          this.noteError = "";
          this.render(container, state, notes, cb);
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>("[data-entry-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-entry-id");
        if (id) {
          this.selectedEntryId = id;
          this.render(container, state, notes, cb);
        }
      });
    });

    container.querySelector("[data-cite-entry]")?.addEventListener("click", (e) => {
      const id = (e.currentTarget as HTMLElement).getAttribute("data-cite-entry");
      const ent = id ? state.knowledge.entries[id] : undefined;
      if (!ent) return;
      const snippet = `> 【引用證據】${ent.title}（${ent.source}）：${ent.fact}\n\n`;
      if (activePage) {
        activePage.body = `${activePage.body}${activePage.body ? "\n" : ""}${snippet}`;
        activePage.updatedAt = Date.now();
      } else {
        createNotePage(notes, ent.title, snippet, state.activeNodeId);
      }
      saveNotesStore(notes);
      this.hasEditedNote = true;
      this.tab = "notes";
      this.render(container, state, notes, cb);
    });

    // Workbench bindings
    container.querySelector<HTMLSelectElement>("#wb-left")?.addEventListener("change", (e) => {
      this.wbLeft = Number((e.target as HTMLSelectElement).value);
      this.render(container, state, notes, cb);
    });
    container.querySelector<HTMLSelectElement>("#wb-right")?.addEventListener("change", (e) => {
      this.wbRight = Number((e.target as HTMLSelectElement).value);
      this.render(container, state, notes, cb);
    });
    container.querySelector("#wb-swap")?.addEventListener("click", () => {
      const tmp = this.wbLeft;
      this.wbLeft = this.wbRight;
      this.wbRight = tmp;
      this.render(container, state, notes, cb);
    });

    container.querySelectorAll<HTMLInputElement>("[data-glyph-guess]").forEach((input) => {
      input.addEventListener("input", () => {
        const id = input.getAttribute("data-glyph-guess") as GlyphId;
        if (id && state.knowledge.glyphs[id]) {
          state.knowledge.glyphs[id].guess = input.value;
          cb.onSave();
        }
      });
    });

    // Notes sidebar & editor actions
    container.querySelector<HTMLInputElement>("#jn-search")?.addEventListener("input", (e) => {
      this.searchQuery = (e.target as HTMLInputElement).value;
      this.render(container, state, notes, cb);
    });
    container.querySelector("#jn-new-page")?.addEventListener("click", () => {
      let baseTitle = "未命名筆記";
      let n = 2;
      while (notes.pages.some((p) => p.title === baseTitle)) {
        baseTitle = `未命名筆記 ${n++}`;
      }
      createNotePage(notes, baseTitle, "", state.activeNodeId);
      saveNotesStore(notes);
      this.hasEditedNote = true;
      this.showRename = true;
      this.noteError = "";
      this.render(container, state, notes, cb);
    });
    container.querySelectorAll<HTMLButtonElement>("[data-page-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        notes.activePageId = btn.getAttribute("data-page-id");
        this.showRename = false;
        this.noteError = "";
        this.render(container, state, notes, cb);
      });
    });
    container.querySelector("#jn-rename-open")?.addEventListener("click", () => {
      this.showRename = true;
      this.render(container, state, notes, cb);
    });
    container.querySelector("#jn-rename-cancel")?.addEventListener("click", () => {
      this.showRename = false;
      this.noteError = "";
      this.render(container, state, notes, cb);
    });
    container.querySelector("#jn-rename-save")?.addEventListener("click", () => {
      if (!activePage) return;
      const inp = container.querySelector<HTMLInputElement>("#jn-rename-input");
      const res = renameNotePage(notes, activePage.id, inp?.value ?? "");
      if (!res.ok) {
        this.noteError = res.error;
      } else {
        this.showRename = false;
        this.noteError = "";
        this.noteStatus = res.updatedRefs > 0 ? `已改名並更新 ${res.updatedRefs} 處連結` : "已改名";
        saveNotesStore(notes);
      }
      this.render(container, state, notes, cb);
    });
    container.querySelector("#jn-link-open")?.addEventListener("click", () => {
      this.showLinkPicker = !this.showLinkPicker;
      this.render(container, state, notes, cb);
    });
    container.querySelector("#jn-link-close")?.addEventListener("click", () => {
      this.showLinkPicker = false;
      this.render(container, state, notes, cb);
    });
    container.querySelectorAll<HTMLButtonElement>("[data-insert-link]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!activePage) return;
        const t = btn.getAttribute("data-insert-link");
        if (!t) return;
        activePage.body += `[[${t}]]`;
        activePage.updatedAt = Date.now();
        saveNotesStore(notes);
        this.showLinkPicker = false;
        this.render(container, state, notes, cb);
      });
    });
    container.querySelector("#jn-delete-page")?.addEventListener("click", () => {
      if (!activePage) return;
      deleteNotePage(notes, activePage.id);
      saveNotesStore(notes);
      this.showRename = false;
      this.render(container, state, notes, cb);
    });
    container.querySelector("#jn-export-md")?.addEventListener("click", () => {
      if (!activePage) return;
      downloadText(
        `${activePage.title}.md`,
        exportPageMarkdown(activePage),
        "text/markdown;charset=utf-8",
      );
    });
    container.querySelector("#jn-export-json")?.addEventListener("click", () => {
      downloadText(
        "reworld-notes.json",
        exportNotesJSON(notes),
        "application/json;charset=utf-8",
      );
    });
    const fileInput = container.querySelector<HTMLInputElement>("#jn-import-file");
    container.querySelector("#jn-import-json-btn")?.addEventListener("click", () => {
      fileInput?.click();
    });
    fileInput?.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = importNotesJSON(notes, String(reader.result ?? ""));
        if (!res.ok) {
          this.noteError = res.error;
        } else {
          this.noteError = "";
          this.noteStatus = `已匯入 ${res.addedCount} 頁副本`;
          saveNotesStore(notes);
        }
        this.render(container, state, notes, cb);
      };
      reader.readAsText(file);
    });

    // Clickable outgoing / backlink / graph node navigation
    const linksRoot = container.querySelector<HTMLElement>("#jn-notes-links");
    if (linksRoot) {
      this.bindJumpLinks(linksRoot, container, state, notes, cb);
    }
  }

  prepareOpen(): void {
    // First open enters 發現紀錄; after editing notes, return directly to last edited note!
    if (this.hasEditedNote) {
      this.tab = "notes";
    }
  }
}
