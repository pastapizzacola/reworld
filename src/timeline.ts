// Silver Horizontal World Tree (T) — single main timeline with organic silver glow
import { isRewound } from "./puzzles";
import { ROOM_LABELS, type GameState, type TimelineNode } from "./state";

export interface TimelineCallbacks {
  onClose(): void;
  onConfirmRewind(nodeId: string): void;
  onReturnFurthest(): void;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export class WorldTreeView {
  private selectedNodeId: string | null = null;
  private panX = 0;
  private panY = 0;
  private zoom = 1;
  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private panStartX = 0;
  private panStartY = 0;
  private activeContainer: HTMLElement | null = null;
  private activePointerId: number | null = null;
  private globalsBound = false;

  private readonly onWindowMove = (e: PointerEvent): void => {
    if (!this.dragging || !this.activeContainer) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    this.panX = this.panStartX + (e.clientX - this.dragStartX);
    this.panY = this.panStartY + (e.clientY - this.dragStartY);
    this.applyTransform(this.activeContainer);
  };

  private readonly onWindowUp = (e: PointerEvent): void => {
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    this.dragging = false;
    this.activePointerId = null;
  };

  render(container: HTMLElement, state: GameState, cb: TimelineCallbacks): void {
    const rewound = isRewound(state);
    if (!this.selectedNodeId || !state.nodes.some((n) => n.nodeId === this.selectedNodeId)) {
      this.selectedNodeId = state.activeNodeId;
    }
    const selected: TimelineNode | undefined = state.nodes.find(
      (n) => n.nodeId === this.selectedNodeId,
    );

    const svgW = 1200;
    const svgH = 440;
    const count = state.nodes.length;

    // Position nodes horizontally left -> right along a gentle organic S-wave
    const nodeCoords = state.nodes.map((n, i) => {
      const t = count === 1 ? 0.5 : i / Math.max(1, count - 1);
      const padL = 130;
      const padR = 130;
      const span = Math.max(480, svgW - padL - padR);
      const x = count === 1 ? svgW * 0.34 : padL + t * Math.min(span, (count - 1) * 185);
      const wave = Math.sin(i * 1.15) * 34;
      const y = svgH * 0.5 + wave;
      return { node: n, x, y };
    });

    // Organic silver main branch path extending beyond the latest node toward the unknown horizon
    const last = nodeCoords[nodeCoords.length - 1];
    const startX = Math.max(36, nodeCoords[0].x - 95);
    const startY = nodeCoords[0].y + 8;

    let mainPath = `M ${startX.toFixed(1)} ${startY.toFixed(1)} `;
    const pts = [{ x: startX, y: startY }, ...nodeCoords.map((c) => ({ x: c.x, y: c.y }))];
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const cx1 = prev.x + (curr.x - prev.x) * 0.48;
      const cy1 = prev.y;
      const cx2 = prev.x + (curr.x - prev.x) * 0.52;
      const cy2 = curr.y;
      mainPath += `C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} `;
    }
    // Delicate tapering silver extension tip past the latest node
    const tipX = Math.min(svgW - 40, last.x + 135);
    const tipY = last.y - 12;
    const tipPath = `M ${last.x.toFixed(1)} ${last.y.toFixed(1)} C ${(last.x + 55).toFixed(1)} ${(last.y - 2).toFixed(1)}, ${(tipX - 45).toFixed(1)} ${(tipY - 12).toFixed(1)}, ${tipX.toFixed(1)} ${tipY.toFixed(1)}`;

    // Subtle organic silver tendrils branching gracefully (pure visual texture, NO clickable fake branches!)
    const tendrils = nodeCoords
      .map((c, idx) => {
        const up = idx % 2 === 0 ? -1 : 1;
        const dx = 48 + (idx % 3) * 14;
        const dy = up * (42 + (idx % 2) * 18);
        return `<path class="wt-tendril" d="M ${c.x.toFixed(1)} ${c.y.toFixed(1)} Q ${(c.x + dx * 0.45).toFixed(1)} ${(c.y + dy * 0.15).toFixed(1)}, ${(c.x + dx).toFixed(1)} ${(c.y + dy).toFixed(1)}" />`;
      })
      .join("");

    // Sparse ambient floating silver particles
    const particles = Array.from({ length: 14 }, (_, i) => {
      const px = 60 + ((i * 89) % (svgW - 120));
      const py = 48 + ((i * 67) % (svgH - 96));
      const r = 1.1 + (i % 3) * 0.7;
      const delay = (i * 0.65).toFixed(2);
      return `<circle class="wt-particle" cx="${px}" cy="${py}" r="${r}" style="animation-delay:${delay}s" />`;
    }).join("");

    const nodesSvg = nodeCoords
      .map(({ node, x, y }) => {
        const isCurrent = node.nodeId === state.activeNodeId;
        const isFurthest = node.nodeId === state.furthestNodeId;
        const isSelected = node.nodeId === this.selectedNodeId;
        return `
          <g class="wt-node ${isCurrent ? "is-current" : ""} ${isSelected ? "is-selected" : ""}" data-node-id="${escapeHtml(node.nodeId)}" tabindex="0" role="button" aria-label="${escapeHtml(node.title)}">
            ${isCurrent ? `<circle class="wt-halo" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="22" />` : ""}
            ${isFurthest && rewound ? `<circle class="wt-furthest-ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16" />` : ""}
            ${isSelected ? `<circle class="wt-select-ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="14" />` : ""}
            <circle class="wt-hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="26" />
            <circle class="wt-dot-glow" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isCurrent ? 9 : 7}" />
            <circle class="wt-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isCurrent ? 5.2 : 4.2}" />
            <text class="wt-label ${isSelected || isCurrent ? "show" : ""}" x="${x.toFixed(1)}" y="${(y + 34).toFixed(1)}" text-anchor="middle">${escapeHtml(node.title)}</text>
          </g>
        `;
      })
      .join("");

    const canRewind = selected && selected.nodeId !== state.activeNodeId;
    const formattedTime = selected
      ? new Date(selected.timestamp).toLocaleTimeString("zh-Hant", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "";

    container.innerHTML = `
      <div class="wt-overlay" role="dialog" aria-label="世界樹">
        <div class="wt-topbar">
          <div class="wt-heading">
            <span class="wt-kicker">世界樹</span>
            <span class="wt-sub">${rewound ? "已回溯至歷史時刻 · 知識完整保留" : "主世界線"}</span>
          </div>
          <div class="wt-actions">
            ${rewound ? `<button class="btn-accent" data-wt-action="return-furthest">返回最遠進度</button>` : ""}
            <button class="btn-ghost" data-wt-action="locate" title="定位目前世界">定位</button>
            <button class="btn-ghost" data-wt-action="zoom-out" aria-label="縮小">−</button>
            <button class="btn-ghost" data-wt-action="zoom-in" aria-label="放大">＋</button>
            <button class="btn-ghost" data-wt-action="close" aria-label="關閉">返回</button>
          </div>
        </div>

        <div class="wt-viewport" id="wt-viewport">
          <svg class="wt-svg" id="wt-svg" viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="xMidYMid meet">
            <defs>
              <filter id="silverGlow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <linearGradient id="branchGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#8eb8e0" stop-opacity="0.45" />
                <stop offset="40%" stop-color="#dcebff" stop-opacity="0.96" />
                <stop offset="100%" stop-color="#a9d8ff" stop-opacity="0.88" />
              </linearGradient>
              <linearGradient id="tipGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#a9d8ff" stop-opacity="0.7" />
                <stop offset="100%" stop-color="#a9d8ff" stop-opacity="0" />
              </linearGradient>
            </defs>
            <g id="wt-transform" transform="translate(${this.panX.toFixed(1)}, ${this.panY.toFixed(1)}) scale(${this.zoom.toFixed(2)})">
              ${particles}
              ${tendrils}
              <path class="wt-branch-aura" d="${mainPath}" filter="url(#silverGlow)" />
              <path class="wt-branch-core" d="${mainPath}" stroke="url(#branchGrad)" />
              <path class="wt-branch-flow" d="${mainPath}" />
              <path class="wt-branch-tip" d="${tipPath}" stroke="url(#tipGrad)" />
              ${nodesSvg}
            </g>
          </svg>
        </div>

        ${
          selected
            ? `
          <div class="wt-preview" id="wt-preview">
            ${
              selected.thumbnail
                ? `<img class="wt-thumb" src="${selected.thumbnail}" alt="${escapeHtml(selected.title)}" />`
                : `<div class="wt-thumb wt-thumb-empty"><span>${escapeHtml(ROOM_LABELS[selected.roomId])}</span></div>`
            }
            <div class="wt-preview-body">
              <div class="wt-preview-meta">
                <span>${escapeHtml(ROOM_LABELS[selected.roomId])}</span>
                <span>${escapeHtml(formattedTime)}</span>
                ${selected.nodeId === state.activeNodeId ? `<span class="badge-silver">目前位置</span>` : ""}
                ${selected.nodeId === state.furthestNodeId && rewound ? `<span class="badge-gold">最遠進度</span>` : ""}
              </div>
              <h3 class="wt-preview-title">${escapeHtml(selected.title)}</h3>
              <p class="wt-preview-summary">${escapeHtml(selected.summary)}</p>
            </div>
            <div class="wt-preview-cta">
              ${
                canRewind
                  ? `<button class="btn-primary" data-wt-action="confirm-rewind" data-target="${escapeHtml(selected.nodeId)}">回溯至此時刻</button>`
                  : `<span class="wt-here-note">目前正位於此節點</span>`
              }
            </div>
          </div>
        `
            : ""
        }
      </div>
    `;

    this.bindEvents(container, state, cb);
  }

  private bindEvents(
    container: HTMLElement,
    state: GameState,
    cb: TimelineCallbacks,
  ): void {
    container.querySelectorAll<HTMLElement>("[data-node-id]").forEach((el) => {
      const select = (e: Event) => {
        e.stopPropagation();
        const id = el.getAttribute("data-node-id");
        if (!id) return;
        // Tap already-selected historical node to confirm rewind immediately; first tap previews only
        if (this.selectedNodeId === id && id !== state.activeNodeId) {
          cb.onConfirmRewind(id);
          return;
        }
        this.selectedNodeId = id;
        this.render(container, state, cb);
      };
      el.addEventListener("click", select);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select(e);
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>("[data-wt-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-wt-action");
        if (act === "close") cb.onClose();
        else if (act === "return-furthest") cb.onReturnFurthest();
        else if (act === "confirm-rewind") {
          const target = btn.getAttribute("data-target");
          if (target) cb.onConfirmRewind(target);
        } else if (act === "zoom-in") {
          this.zoom = Math.min(2.2, this.zoom + 0.18);
          this.applyTransform(container);
        } else if (act === "zoom-out") {
          this.zoom = Math.max(0.65, this.zoom - 0.18);
          this.applyTransform(container);
        } else if (act === "locate") {
          this.panX = 0;
          this.panY = 0;
          this.zoom = 1;
          this.selectedNodeId = state.activeNodeId;
          this.render(container, state, cb);
        }
      });
    });

    const viewport = container.querySelector<HTMLElement>("#wt-viewport");
    if (viewport) {
      viewport.addEventListener("wheel", (e) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        this.zoom = Math.min(2.2, Math.max(0.65, this.zoom + delta));
        this.applyTransform(container);
      });
      viewport.addEventListener("pointerdown", (e) => {
        if ((e.target as HTMLElement).closest("[data-node-id]")) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        this.dragging = true;
        this.activePointerId = e.pointerId;
        this.activeContainer = container;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.panStartX = this.panX;
        this.panStartY = this.panY;
        try {
          viewport.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      });
      if (!this.globalsBound) {
        this.globalsBound = true;
        window.addEventListener("pointermove", this.onWindowMove);
        window.addEventListener("pointerup", this.onWindowUp);
        window.addEventListener("pointercancel", this.onWindowUp);
      }
    }
  }

  private applyTransform(container: HTMLElement): void {
    const g = container.querySelector<SVGGElement>("#wt-transform");
    if (g) {
      g.setAttribute(
        "transform",
        `translate(${this.panX.toFixed(1)}, ${this.panY.toFixed(1)}) scale(${this.zoom.toFixed(2)})`,
      );
    }
  }

  resetSelection(): void {
    this.selectedNodeId = null;
  }
}
