// Exploration Journal (J) — strictly separated from World Tree (T) and external Obsidian
import { GLYPH_DEFS, GLYPH_ORDER, renderGlyphSVG, type GlyphId } from "./glyphs";
import type { GameState, KnowledgeEntry } from "./state";

export interface JournalCallbacks {
  onClose(): void;
  onSave(): void;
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

export class JournalView {
  private tab: JournalTab = "entries";
  private selectedEntryId: string | null = null;

  render(container: HTMLElement, state: GameState, cb: JournalCallbacks): void {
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

    const glyphsBody = `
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
                    ${renderGlyphSVG(id, { size: 54, color: k.verified ? "#DCEBFF" : "#A9D8FF", glow: k.verified })}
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
            : `<div class="jn-empty">尚未記錄任何古代文字符號。在遺跡中檢視石碑、石板或開啟銀光視界後將自動收錄於此。</div>`
        }
      </div>
    `;

    const notesBody = `
      <div class="jn-notes-wrap">
        <label class="jn-notes-label" for="jn-notes-area">個人推測筆記（僅存於本機遊戲存檔）</label>
        <textarea id="jn-notes-area" class="jn-notes-area" maxlength="4000" placeholder="記下你的觀察、符號對照或想測試的想法…">${esc(state.knowledge.playerNotes)}</textarea>
      </div>
    `;

    container.innerHTML = `
      <div class="jn-overlay" role="dialog" aria-label="探索筆記">
        <div class="jn-shell">
          <header class="jn-header">
            <div class="jn-title-wrap">
              <span class="jn-title">探索筆記</span>
              <span class="jn-note-sep">知識跨回溯保留</span>
            </div>
            <div class="jn-tabs" role="tablist">
              <button class="jn-tab ${this.tab === "entries" ? "is-active" : ""}" data-tab="entries">發現紀錄</button>
              <button class="jn-tab ${this.tab === "glyphs" ? "is-active" : ""}" data-tab="glyphs">古代文字 (${discoveredGlyphs.length}/${GLYPH_ORDER.length})</button>
              <button class="jn-tab ${this.tab === "notes" ? "is-active" : ""}" data-tab="notes">自由筆記</button>
            </div>
            <button class="btn-ghost" data-jn-close="1">返回</button>
          </header>
          <div class="jn-body">
            ${this.tab === "entries" ? entriesBody : this.tab === "glyphs" ? glyphsBody : notesBody}
          </div>
        </div>
      </div>
    `;

    container.querySelector("[data-jn-close]")?.addEventListener("click", cb.onClose);

    container.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.getAttribute("data-tab") as JournalTab;
        if (next) {
          this.tab = next;
          this.render(container, state, cb);
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>("[data-entry-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-entry-id");
        if (id) {
          this.selectedEntryId = id;
          this.render(container, state, cb);
        }
      });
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

    const notesArea = container.querySelector<HTMLTextAreaElement>("#jn-notes-area");
    if (notesArea) {
      notesArea.addEventListener("input", () => {
        state.knowledge.playerNotes = notesArea.value;
        cb.onSave();
      });
    }
  }
}
