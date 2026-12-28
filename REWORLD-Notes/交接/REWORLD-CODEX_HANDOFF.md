# CODEX_HANDOFF ｜ 技術接手

**最新狀態（2026-12-27）**：`v0.2.0`「銀鏡聖所」已完成開發、Phase 7 視覺修正、單元測試、建置、單檔 HTML 打包、全流程真實輸入 E2E 與 HTTP／單檔／`file://` 煙霧測試，皆以 `exit 0` 通過、零瀏覽器錯誤、零 404。完整技術規格以專案根目錄 `CODEX_HANDOFF.md` 為準，測試報告見 `TEST_REPORT.md`。

## 舊版可用資訊（唯讀保留）
舊版位於 `REWORLD-v0.1.2-ref/`，舊存檔位於 `reworld.v01*`。新版完全隔離，不讀寫舊版存檔。

## v0.2.0 摘要
- **版本與目錄**：`v0.2.0`，開發目錄 `d:\REWORLD\REWORLD-new\`，交付包 `d:\REWORLD\REWORLD-new\_release\`。
- **環境**：Windows 11、Node.js `v22.14.0`、Edge `159.0.4402.78`（SwiftShader）、Three.js `^0.180.0`、Vite `6.4.6`、TypeScript `^5.8.0`。
- **存檔格式**：`localStorage["reworld.v02.save"]`（`schemaVersion: 1`），損壞進入唯讀模式不覆寫。
- **主要模組**：`src/glyphs.ts`、`src/state.ts`、`src/puzzles.ts`、`src/save.ts`、`src/textures.ts`、`src/audio.ts`、`src/player.ts`、`src/scene/*`、`src/timeline.ts`、`src/journal.ts`、`src/main.ts`。
- **已跑驗證**：`tests/game.test.ts`（3/3）、`npm run build`、`scripts/standalone.mjs`（590 KB）、`tests/e2e.mjs`（exit 0，10 張截圖）、`tests/release-check.mjs`（HTTP / 單檔 / `file://` 全過）。
- **未跑項目**：實體 GPU、Safari / Firefox、手機觸控、真人試聽音效與盲玩時長。
- **下一步**：依 [[REWORLD-我的試玩|我的試玩]] 回饋微調空間引導與提示，並考慮拆分 `src/ui.ts` 與新增 JSON 存檔匯出／匯入。

## v0.2.1 更新摘要（2026-12-28，分支 `mobile-touch`）
- **新增模組與腳本**：`src/touch.ts`（`TouchController` 多點觸控）、`scripts/serve-lan.mjs`（`npm run serve:lan`）、`tests/touch-e2e.mjs`（`npm run test:touch`）、`.gitignore`、`.github/workflows/deploy-pages.yml`。
- **設定擴充（相容 `v0.2.0` 存檔）**：`GameSettings` 新增 `touchMode: "auto" | "on" | "off"` 與 `quality: "standard" | "smooth"`。
- **已跑驗證**：單元測試 4/4、建置與單檔 `REWORLD-v0.2.1.html`（605 KB）、區網自測 `SELF_TEST_OK`、觸控 E2E（6 張截圖，零錯誤零 404）與 `release-check.mjs` 全數通過。

## v0.2.2 更新摘要（2026-12-28，分支 `mobile-touch`）
- **新增模組與設定**：`src/fullscreen.ts`（標準＋`webkit` Fullscreen API、靜默橫向鎖定、iOS 降級引導）、`index.html` 內嵌 data URI Web App Manifest（`standalone` + `landscape`）、`src/scene/renderer.ts` 監聽 `fullscreenchange` / `webkitfullscreenchange` 即時重算畫布尺寸。
- **已跑驗證**：單元測試 7/7、建置與單檔 `REWORLD-v0.2.2.html`（609 KB）、觸控＋全螢幕＋iOS 降級 E2E（7 張截圖，零錯誤零 404）與 `release-check.mjs` 全過。

## v0.4.0 更新摘要（2026-12-28，分支 `mobile-touch`）
- **新增模組**：`src/branchScript.ts`（35 字根／24 有序合字，舊 8 字委派 `src/glyphs.ts`）、`src/chapter1.ts`（四拍離散演算、嚴格 `E0` 歷史守門、P1–P7、`compareSiblingNodes` 與三級提示）、`src/notesStore.ts`（`reworld.v04.notes` 多頁雙向連結筆記＋無截斷唯讀遷移）。
- **場景與存檔升級**：`src/state.ts`（`schemaVersion: 2`，新增 `court` / `exposure` / `well`）、`src/save.ts`（`reworld.v04.save` 唯讀遷移 `reworld.v02.save`）、`src/scene/architecture.ts`（封閉庭院直通浮井牆縫、輕量化光帶）、`src/timeline.ts`（分支與「同源比較」）、`src/journal.ts`（合字臺與即時雙向連結面板）。
- **已跑驗證**：`verify.py` 等價驗證、單元測試 13/13、建置與單檔 `REWORLD-v0.4.0.html`（677 KB）、`chapter1-e2e.mjs`（exit 0，6 張截圖，零錯誤零 404）、`release-check.mjs` 與 `touch-e2e.mjs` 回歸全過；`dist/` 稽核零 `REWORLD-Silver/` 洩漏。

交付同步更新 [[REWORLD-本次交付|本次交付]]、[[REWORLD-版本與進度|版本與進度]]、[[REWORLD-驗收清單|驗收清單]]。
