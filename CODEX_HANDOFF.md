# RE:WORLD v0.4.0 ｜ 技術交接文件（CODEX_HANDOFF.md）

本文件專為下一位接手開發的模型或工程師撰寫。在不讀取歷史對話的前提下，可依本文件完整理解架構、狀態機、存檔契約與測試方式。

## 1. 版本基線與檢查點
- **當前版本**：`v0.4.0`（`mobile-touch` 分支，完整第一章《第十三道影子》＋觸控＋全螢幕＋內嵌 Web App Manifest）；桌機基線 `v0.2.0` 位於 `main` 分支
- **開發目錄**：`d:\REWORLD\REWORLD-new\`
- **唯讀參考目錄**：`d:\REWORLD\REWORLD-v0.1.2-ref\`、`d:\REWORLD\REWORLD-Silver\`（禁止修改，且嚴禁複製進 `dist/` 或公開發佈）
- **發布封存**：`d:\REWORLD\REWORLD-new\_release\REWORLD-v0.4.0.zip`（並保留既有封存）
- **專案環境**：Windows 11、Node.js `v22.14.0`、npm `10.9.2`、Microsoft Edge `159.0.4402.78`、Three.js `^0.180.0`、Vite `^6.2.0`（鎖定 `6.4.6`）、TypeScript `^5.8.0`、`playwright-core ^1.50.0`

> **本機環境備忘**：開發機裝有 Avast Web/Mail Shield SSL 攔截，因此在此機器上執行 `npm install` / `npm ci` 時若遇到 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`，需透過 `NODE_EXTRA_CA_CERTS` 指向匯出的 Windows 信任根憑證 PEM。Vite 設定含 `resolve: { preserveSymlinks: true }` 以避免 Windows 沙箱的 `EPERM: realpath`。

## 2. 目錄結構與模組責任

| 路徑 | 責任 |
|---|---|
| `src/glyphs.ts` | 8 枚原創左右不對稱幾何文字（4 組水平鏡像對偶），同時輸出 SVG（UI／筆記）與 Canvas 繪圖（3D 貼圖） |
| `src/branchScript.ts` | （v0.4.0）枝刻文 35 字根／24 有序合字資料與繪製，舊有 8 字委派 `src/glyphs.ts` 保留原索引與幾何 |
| `src/chapter1.ts` | （v0.4.0）四拍離散閘律演算（`simulateGate`，對齊 `verify.py`）、嚴格 `canOpenE0SideDoor`（沿 `parentId` 鏈檢驗 `n5-awakened`）、P1–P7 處理器、`compareSiblingNodes` 與第一章三級提示 |
| `src/notesStore.ts` | （v0.4.0）獨立多頁雙向連結筆記儲存（`NOTES_KEY = "reworld.v04.notes"`）、精準改名同步 `[[頁名]]`、1 層連結圖計算、JSON/MD 匯出、JSON 匯入副本重寫與 `reworld.v02.save` 無截斷唯讀遷移 |
| `src/state.ts` | 純 TypeScript 型別與初始狀態：`WorldSnapshot`、`TimelineNode`、`KnowledgeState`、`GameState`、房間判定與安全重生點 |
| `src/puzzles.ts` | 純函式謎題規則（P1–P5）、2D 光束折射計算（`computeBeamPath`）、回溯／返回最遠進度、三級提示（`getHintForState`） |
| `src/save.ts` | 獨立存檔系統（`SAVE_KEY = "reworld.v02.save"`）、嚴格結構驗證、配額不足自動去縮圖重試、損壞不覆寫 |
| `src/textures.ts` | 確定性種子程序化 `CanvasTexture`（洞石、石灰岩、青苔、青銅、銀材、水波、日晷盤、石碑 I/II、書庫石板、聖壇壁畫、門面銀光顯影） |
| `src/audio.ts` | Web Audio API 合成環境音（風聲、水聲）與互動音效（腳步、青銅刻度、石門、鐘聲、銀光切換、回溯脈衝、結局和弦） |
| `src/scene/renderer.ts` | WebGLRenderer、ACESFilmic 色調映射、天空穹頂、霧效、平行光陰影、柔化圓形微粒、銀光視界氛圍漸變、縮圖擷取 |
| `src/scene/architecture.ts` | 4 個連通空間幾何、水池、植被、細緻藤蔓、體積光柱、動態石門、銀光隱藏紋路、結晶銀樹與顯式 AABB 碰撞箱 |
| `src/scene/mechanisms.ts` | 13 個可互動物件定義、日晷、閉合石門銀紋覆蓋層、遮光銅閘、雙鏡柱與即時 3D 光束、三聯語義石輪、聖壇壁畫、銀樹星儀 |
| `src/player.ts` | 第一人稱雙軌控制（Pointer Lock + 右鍵拖曳／方向鍵）、`contextmenu`／`dragstart` 攔截、輸入框熱鍵隔離、失焦清鍵、圓柱對 AABB 滑動碰撞 |
| `src/timeline.ts` | 銀色橫向世界樹（`T`）：有機 SVG 曲線與光流、拖曳平移／縮放／定位、呼吸光環、預覽抽屜與確認回溯 |
| `src/journal.ts` | 探索筆記（`J`）：發現紀錄（待查／已驗證／事實）、古代文字（玩家自填推測與已驗證對照）、自由筆記 |
| `src/style.css` | 全域極簡深藍銀色系樣式（`#080F1B` / `#141E2B` / `#E8EDF2` / `#9AA9B9` / `#DCEBFF` / `#A9D8FF` / `#DCC18A`） |
| `src/main.ts` | 遊戲主迴圈、模式狀態機、觀察模式直接拖曳與滾輪縮放、HUD、設定選單、結局與唯讀除錯介面 `window.__REWORLD_DEBUG__` |
| `src/fullscreen.ts` | （v0.2.2）Fullscreen API 封裝（標準＋`webkit`）、觸控裝置靜默橫向鎖定、iOS Safari 降級引導與事件訂閱 |
| `src/touch.ts` | （v0.2.1）`TouchController`：左半浮動虛擬搖桿（推到底自動奔跑）＋右半拖曳轉視角，支援真正多點觸控與安全區限制 |
| `scripts/serve-lan.mjs` | （v0.2.1）區網試玩伺服器，綁定 `0.0.0.0` 服務 `dist/` 並列印 IPv4 網址 |
| `tests/touch-e2e.mjs` | （v0.2.1）手機／平板觸控模擬 E2E 與 6 張實機版面截圖（`evidence/v0.2.1/`） |
| `.github/workflows/deploy-pages.yml` | GitHub Pages 雙分支自動部署（`main` → `/`、`mobile-touch` → `/mobile/`），支援雙倉庫保護原始碼與單倉庫 `gh-pages` 備援 |
| `scripts/standalone.mjs` | 將單一 JS + 單一 CSS 之 `dist/` 封裝為離線單檔 `REWORLD-v0.2.1.html` |
| `scripts/package-release.mjs` | 收集交付物、產生 `SHA256SUMS`、打包 `_release/` 下所有發布檔 |
| `tests/game.test.ts` | Node 單元測試：鏡像對偶對合性、P1–P5 完整狀態轉移、回溯保留知識、存檔隔離與損壞保護 |
| `tests/browser.mjs` | 自動偵測本機 Edge / Chrome / Chromium 並以 SwiftShader 啟動無頭瀏覽器 |
| `tests/e2e.mjs` | 全程真實鍵鼠操作通關測試（含右鍵攔截、碰撞、失焦、輸入隔離、回溯、重整、`1024×640`、舊檔隔離、零 404／錯誤）並擷取 10 張截圖 |
| `tests/release-check.mjs` | 驗證 `dist/` HTTP、`REWORLD-v0.2.0.html` HTTP 與 `file://` URL（零錯誤、零外部請求） |

## 3. 核心狀態、世界樹與存檔契約

### 世界樹節點結構（`TimelineNode`）
```ts
{
  nodeId: string;        // 例：n0-arrival, n1-gate, n2-light, n3-script, n4-sanctum, n5-awakened
  parentId: string|null; // 預留未來分支能力；v0.2.0 為單線鏈
  order: number;
  relPos: { x: number; y: number };
  title: string;
  summary: string;
  roomId: RoomId;
  timestamp: number;
  thumbnail?: string;    // 320x180 JPEG data URL
  worldSnapshot: WorldSnapshot;
}
```

### 回溯不變量（`src/puzzles.ts`）
- 預覽節點只改變 UI 的 `selectedNodeId`，絕不修改 `state.world` 或 `state.activeNodeId`。
- `rewindToNode()`：若離開 `furthestNodeId`，先將當前 `state.world` 深拷貝進 `state.furthestSnapshot`；僅覆蓋 `state.world` 與 `state.activeNodeId`。
- `knowledge`（含 `silverSightAwakened`、`pastSealObserved`、`entries`、`glyphs.*.guess`、`playerNotes`）與 `nodes` **永不因回溯而清除**。
- `returnToFurthest()` 直接將 `furthestSnapshot` 還原至 `state.world`，並保留在回溯期間取得的新發現。

### 獨立存檔鍵（`src/save.ts`、`src/notesStore.ts`）
- 遊戲存檔：`localStorage["reworld.v04.save"]`（`schemaVersion: 2`）；若不存在則唯讀回退遷移 `localStorage["reworld.v02.save"]`（不改寫舊檔）。
- 自由筆記：`localStorage["reworld.v04.notes"]`（與世界快照完全分離）；首次載入讀取原始 `reworld.v02.save` 的 `knowledge.playerNotes`（不經過 4000 字截斷）建立「銀鏡聖所・舊筆記」，嚴禁重複匯入。
- 若內容損壞或解析失敗，回傳 `{ ok: false, reason }` 並進入 `readonlySave = true`，不會覆寫既有資料。
- 絕不讀寫或刪除 `reworld.v01*` 或覆寫 `reworld.v02.save`。

### 唯讀測試掛鉤
`window.__REWORLD_DEBUG__` 僅暴露唯讀 getter（`getMode`、`getSilverSight`、`getState` 深拷貝、`getPlayerPose`、`getHoveredId`、`getInteractables`），**不提供任何修改狀態的方法**，確保 `tests/e2e.mjs` 必須透過真實輸入操作通關。

## 4. 建置與驗證指令
```powershell
npm ci
node --import tsx --test tests/*.test.ts   # 單元測試
npm run build                               # tsc --noEmit && vite build
node scripts/standalone.mjs                 # 產出單檔 REWORLD-v0.2.0.html
node tests/e2e.mjs                          # 真實操作通關 + 10 張截圖
node tests/release-check.mjs                # HTTP / 單檔 / file:// 煙霧測試
node scripts/package-release.mjs            # 打包 _release/
```

## 5. 已知限制與下一輪優先事項
- **未實測項目**：實體 GPU、Safari、Firefox、手機觸控、真人音效聽感、真人盲玩時間統計。
- **建議下一輪優先工作**：
  1. 依據真人試玩紀錄（`REWORLD-Notes/進度/REWORLD-我的試玩.md`）調整謎題提示措辭與空間視覺引導。
  2. 將 `src/main.ts` 的 UI 渲染函式適度拆分至獨立 `src/ui.ts` 模組，便於長期擴充。
  3. 實作純前端 JSON 存檔匯出／匯入功能。
  4. 若規劃進入 `v0.3`，可基於 `TimelineNode.parentId` 與 `relPos` 擴充真正的多分支世界線介面。
