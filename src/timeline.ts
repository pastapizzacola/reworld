// Branching Silver Horizontal World Tree (T)
// Shows ONLY discovered historical nodes, true organic branches under c1-k-origin,
// preview-before-rewind, return-to-origin (K), return-to-furthest, and same-origin diff drawer.
import { compareSiblingNodes } from "./chapter1";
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

interface NodeCoord {
  node: TimelineNode;
  x: number;
  y: number;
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
  private showDiff = false;
  private diffA = "c1-k-sun-rise";
  private diffB = "c1-k-echo-rise";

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

  private computeLayout(nodes: TimelineNode[], svgW: number, svgH: number): {
    coords: NodeCoord[];
    viewW: number;
    viewH: number;
  } {
    const midY = svgH * 0.5;
    const coords = new Map<string, { x: number; y: number }>();

    // Spine nodes (original mainline + c1-k-origin)
    const spineOrder = [
      "n0-arrival",
      "n1-gate",
      "n2-light",
      "n3-script",
      "n4-sanctum",
      "n5-awakened",
      "c1-k-origin",
    ];
    const spineSet = new Set(spineOrder);
    const spine = spineOrder
      .map((id) => nodes.find((n) => n.nodeId === id))
      .filter((n): n is TimelineNode => Boolean(n));

    const hasBranches = nodes.some((n) => !spineSet.has(n.nodeId));
    const spineSpan = hasBranches ? Math.min(520, svgW * 0.42) : Math.min(920, (spine.length - 1) * 180);
    const startX = hasBranches ? 64 : Math.max(120, (svgW - spineSpan) * 0.5);

    spine.forEach((n, i) => {
      const t = spine.length <= 1 ? 0 : i / (spine.length - 1);
      const x = spine.length === 1 ? svgW * 0.34 : startX + t * spineSpan;
      const y = midY + Math.sin(i * 1.1) * 20;
      coords.set(n.nodeId, { x, y });
    });

    // Build real parent -> children adjacency list for all non-spine nodes (P1-05: ZERO disconnected edges!)
    const childrenMap = new Map<string, TimelineNode[]>();
    for (const n of nodes) {
      if (spineSet.has(n.nodeId)) continue;
      const pId =
        n.parentId && nodes.some((p) => p.nodeId === n.parentId)
          ? n.parentId
          : spine[spine.length - 1]?.nodeId ?? nodes[0]?.nodeId;
      if (!pId) continue;
      const arr = childrenMap.get(pId) ?? [];
      arr.push(n);
      childrenMap.set(pId, arr);
    }

    // Measure subtree leaf count so sibling branches never overlap vertically
    const leafCache = new Map<string, number>();
    const countLeaves = (id: string, visited = new Set<string>()): number => {
      if (visited.has(id)) return 1;
      visited.add(id);
      if (leafCache.has(id)) return leafCache.get(id)!;
      const ch = childrenMap.get(id) ?? [];
      const sum = ch.length === 0 ? 1 : ch.reduce((acc, c) => acc + countLeaves(c.nodeId, visited), 0);
      leafCache.set(id, sum);
      return sum;
    };

    const rowGap = 98;
    const colGap = 152;
    const layoutSubtree = (parentId: string, baseX: number, centerY: number, visited = new Set<string>()) => {
      const ch = childrenMap.get(parentId) ?? [];
      if (ch.length === 0) return;
      const totalLeaves = ch.reduce((acc, c) => acc + countLeaves(c.nodeId), 0);
      let cursorY = centerY - ((totalLeaves - 1) * rowGap) / 2;
      for (const child of ch) {
        if (visited.has(child.nodeId)) continue;
        visited.add(child.nodeId);
        const w = countLeaves(child.nodeId);
        const cy = cursorY + ((w - 1) * rowGap) / 2;
        const cx = baseX + colGap;
        coords.set(child.nodeId, { x: cx, y: cy });
        layoutSubtree(child.nodeId, cx, cy, visited);
        cursorY += w * rowGap;
      }
    };

    // Layout all branches hanging off any spine node (e.g. n5-awakened or c1-k-origin)
    for (const s of spine) {
      const p = coords.get(s.nodeId);
      if (p && (childrenMap.get(s.nodeId)?.length ?? 0) > 0) {
        layoutSubtree(s.nodeId, p.x, p.y);
      }
    }

    // Any remaining unplaced nodes fallback safely
    nodes.forEach((n, idx) => {
      if (!coords.has(n.nodeId)) {
        const parentPos = n.parentId ? coords.get(n.parentId) : undefined;
        coords.set(n.nodeId, {
          x: parentPos ? parentPos.x + colGap : 120 + idx * 120,
          y: parentPos ? parentPos.y + 42 : midY,
        });
      }
    });

    // Normalize vertical padding & compute dynamic viewBox so multi-branch trees never clip!
    let minY = Infinity;
    let maxY = -Infinity;
    let maxX = svgW;
    for (const p of coords.values()) {
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (p.x + 150 > maxX) maxX = p.x + 150;
    }
    const padY = 66;
    const viewH = Math.max(svgH, maxY - minY + padY * 2);
    const shiftY = minY < padY ? padY - minY : (viewH - (maxY - minY)) / 2 - minY;
    for (const p of coords.values()) {
      p.y += shiftY;
    }

    return {
      coords: nodes.map((node) => {
        const p = coords.get(node.nodeId)!;
        return { node, x: p.x, y: p.y };
      }),
      viewW: Math.max(svgW, maxX),
      viewH,
    };
  }

  render(container: HTMLElement, state: GameState, cb: TimelineCallbacks): void {
    const rewound = isRewound(state);
    if (!this.selectedNodeId || !state.nodes.some((n) => n.nodeId === this.selectedNodeId)) {
      this.selectedNodeId = state.activeNodeId;
    }
    const selected: TimelineNode | undefined = state.nodes.find(
      (n) => n.nodeId === this.selectedNodeId,
    );

    const kChildren = state.nodes.filter((n) => n.parentId === "c1-k-origin");
    const canCompare = kChildren.length >= 2;
    const hasKOrigin = state.nodes.some((n) => n.nodeId === "c1-k-origin");
    if (canCompare) {
      if (!kChildren.some((n) => n.nodeId === this.diffA)) this.diffA = kChildren[0].nodeId;
      if (!kChildren.some((n) => n.nodeId === this.diffB) || this.diffB === this.diffA) {
        this.diffB = kChildren.find((n) => n.nodeId !== this.diffA)?.nodeId ?? kChildren[0].nodeId;
      }
    }

    const layout = this.computeLayout(state.nodes, 1280, 440);
    const svgW = layout.viewW;
    const svgH = layout.viewH;
    const nodeCoords = layout.coords;
    const coordMap = new Map(nodeCoords.map((c) => [c.node.nodeId, c]));

    // Build smooth cubic Bezier edges for every parent -> child link
    const edgePaths = nodeCoords
      .map((c) => {
        if (!c.node.parentId) return "";
        const parent = coordMap.get(c.node.parentId);
        if (!parent) return "";
        const dx = c.x - parent.x;
        const flatBump = Math.abs(c.y - parent.y) < 1 ? 1.5 : 0;
        const cx1 = parent.x + dx * 0.48;
        const cy1 = parent.y - flatBump;
        const cx2 = parent.x + dx * 0.52;
        const cy2 = c.y + flatBump;
        const d = `M ${parent.x.toFixed(1)} ${parent.y.toFixed(1)} C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
        return `
          <path class="wt-branch-aura" d="${d}" filter="url(#silverGlow)" />
          <path class="wt-branch-core" d="${d}" stroke="url(#branchGrad)" />
          <path class="wt-branch-flow" d="${d}" />
        `;
      })
      .join("");

    // Delicate tapering silver lead-in & horizon tip
    const rootCoord = coordMap.get(state.nodes[0].nodeId) ?? nodeCoords[0];
    const startX = Math.max(24, rootCoord.x - 70);
    const leadPath = `M ${startX.toFixed(1)} ${(rootCoord.y + 8).toFixed(1)} C ${(startX + 26).toFixed(1)} ${(rootCoord.y + 4).toFixed(1)}, ${(rootCoord.x - 24).toFixed(1)} ${rootCoord.y.toFixed(1)}, ${rootCoord.x.toFixed(1)} ${rootCoord.y.toFixed(1)}`;
    const rightMost = nodeCoords.reduce((a, b) => (b.x > a.x ? b : a), nodeCoords[0]);
    const tipX = Math.min(svgW - 24, rightMost.x + 88);
    const tipPath = `M ${rightMost.x.toFixed(1)} ${rightMost.y.toFixed(1)} C ${(rightMost.x + 36).toFixed(1)} ${(rightMost.y - 4).toFixed(1)}, ${(tipX - 32).toFixed(1)} ${(rightMost.y - 10).toFixed(1)}, ${tipX.toFixed(1)} ${(rightMost.y - 12).toFixed(1)}`;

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
        const isBranch = node.parentId === "c1-k-origin";
        const labelOffset = node.nodeId === "c1-k-sun-rise" ? -24 : 32;
        return `
          <g class="wt-node ${isCurrent ? "is-current" : ""} ${isSelected ? "is-selected" : ""} ${isBranch ? "is-branch" : ""}" data-node-id="${escapeHtml(node.nodeId)}" tabindex="0" role="button" aria-label="${escapeHtml(node.title)}">
            ${isCurrent ? `<circle class="wt-halo" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="21" />` : ""}
            ${isFurthest && rewound ? `<circle class="wt-furthest-ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16" />` : ""}
            ${isSelected ? `<polygon class="wt-select-diamond" points="${x.toFixed(1)},${(y - 14).toFixed(1)} ${(x + 14).toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${(y + 14).toFixed(1)} ${(x - 14).toFixed(1)},${y.toFixed(1)}" />` : ""}
            <circle class="wt-hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="26" />
            <circle class="wt-dot-glow" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isCurrent ? 9 : 7}" />
            <circle class="wt-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isCurrent ? 5.2 : 4.2}" />
            <text class="wt-label ${isSelected || isCurrent || isBranch ? "show" : ""}" x="${x.toFixed(1)}" y="${(y + labelOffset).toFixed(1)}" text-anchor="middle">${escapeHtml(node.title)}</text>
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

    const diffHtml = (() => {
      if (!this.showDiff || !canCompare) return "";
      const diff = compareSiblingNodes(state, this.diffA, this.diffB);
      if (!diff) return "";
      return `
        <div class="wt-diff-drawer" id="wt-diff-drawer" role="region" aria-label="同源比較">
          <div class="wt-diff-head">
            <span class="wt-diff-title">同源比較 · 最早差異拍：${diff.earliestDiffBeat !== null ? `第 ${diff.earliestDiffBeat} 拍` : "完全相同"}</span>
            <span class="wt-diff-change">${escapeHtml(diff.changedField)}</span>
            <button class="btn-ghost" data-wt-action="toggle-diff">收起</button>
          </div>
          <div class="wt-diff-pickers">
            <select id="wt-diff-a" aria-label="比較分支 A">
              ${kChildren.map((n) => `<option value="${escapeHtml(n.nodeId)}" ${n.nodeId === this.diffA ? "selected" : ""}>${escapeHtml(n.title)}</option>`).join("")}
            </select>
            <span>↔</span>
            <select id="wt-diff-b" aria-label="比較分支 B">
              ${kChildren.map((n) => `<option value="${escapeHtml(n.nodeId)}" ${n.nodeId === this.diffB ? "selected" : ""}>${escapeHtml(n.title)}</option>`).join("")}
            </select>
          </div>
          <div class="wt-diff-grid">
            <div class="wt-diff-row is-head"><span>拍</span><span>${escapeHtml(diff.labelA)}</span><span>${escapeHtml(diff.labelB)}</span><span>差異</span></div>
            ${diff.rows
              .map(
                (r) => `
              <div class="wt-diff-row ${r.differs ? "is-diff" : ""} ${r.beat === diff.earliestDiffBeat ? "is-first" : ""}">
                <span>第 ${r.beat} 拍</span>
                <span>訊號 ${r.aSignalVal} · 閘${r.aGate ? "開" : "閉"} · ${escapeHtml(r.aEvent)}</span>
                <span>訊號 ${r.bSignalVal} · 閘${r.bGate ? "開" : "閉"} · ${escapeHtml(r.bEvent)}</span>
                <span>${r.beat === diff.earliestDiffBeat ? "△ 最早差異" : r.differs ? "≠" : "＝"}</span>
              </div>`,
              )
              .join("")}
          </div>
        </div>
      `;
    })();

    container.innerHTML = `
      <div class="wt-overlay" role="dialog" aria-label="世界樹">
        <div class="wt-topbar">
          <div class="wt-heading">
            <span class="wt-kicker">世界樹</span>
            <span class="wt-sub">${rewound ? "已回溯至歷史時刻 · 知識與筆記完整保留" : "銀白主線與已探索分支"}</span>
          </div>
          <div class="wt-actions">
            ${canCompare ? `<button class="btn-ghost ${this.showDiff ? "is-selected" : ""}" data-wt-action="toggle-diff">同源比較</button>` : ""}
            ${hasKOrigin && state.activeNodeId !== "c1-k-origin" ? `<button class="btn-ghost" data-wt-action="rewind-k">回到分歧前 (K)</button>` : ""}
            ${rewound ? `<button class="btn-accent" data-wt-action="return-furthest">返回最遠進度</button>` : ""}
            <button class="btn-ghost" data-wt-action="locate" title="定位目前世界">定位</button>
            <button class="btn-ghost" data-wt-action="zoom-out" aria-label="縮小">−</button>
            <button class="btn-ghost" data-wt-action="zoom-in" aria-label="放大">＋</button>
            <button class="btn-ghost" data-wt-action="close" aria-label="關閉">返回</button>
          </div>
        </div>

        ${diffHtml}

        <div class="wt-viewport" id="wt-viewport">
          <svg class="wt-svg" id="wt-svg" viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="xMidYMid meet">
            <defs>
              <filter id="silverGlow" filterUnits="userSpaceOnUse" x="-40" y="-40" width="${svgW + 80}" height="${svgH + 80}">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <linearGradient id="branchGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#8eb8e0" stop-opacity="0.45" />
                <stop offset="40%" stop-color="#dcebff" stop-opacity="0.96" />
                <stop offset="100%" stop-color="#8fe1d3" stop-opacity="0.9" />
              </linearGradient>
              <linearGradient id="tipGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#8fe1d3" stop-opacity="0.7" />
                <stop offset="100%" stop-color="#8fe1d3" stop-opacity="0" />
              </linearGradient>
            </defs>
            <g id="wt-transform" transform="translate(${this.panX.toFixed(1)}, ${this.panY.toFixed(1)}) scale(${this.zoom.toFixed(2)})">
              ${particles}
              <path class="wt-branch-core" d="${leadPath}" stroke="url(#branchGrad)" />
              ${edgePaths}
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
        else if (act === "rewind-k") cb.onConfirmRewind("c1-k-origin");
        else if (act === "toggle-diff") {
          this.showDiff = !this.showDiff;
          this.render(container, state, cb);
        } else if (act === "confirm-rewind") {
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

    container.querySelector<HTMLSelectElement>("#wt-diff-a")?.addEventListener("change", (e) => {
      this.diffA = (e.target as HTMLSelectElement).value;
      this.render(container, state, cb);
    });
    container.querySelector<HTMLSelectElement>("#wt-diff-b")?.addEventListener("change", (e) => {
      this.diffB = (e.target as HTMLSelectElement).value;
      this.render(container, state, cb);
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

  focusNode(nodeId: string): void {
    this.selectedNodeId = nodeId;
  }
}
