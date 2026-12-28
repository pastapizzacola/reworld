# AGENTS.md — RE:WORLD 後續開發操作規範

本文件供後續接手開發的模型或工程師快速掌握專案規範與驗證流程。

## 必讀文件
1. [CODEX_HANDOFF.md](CODEX_HANDOFF.md) — 技術架構、模組責任、存檔格式與下一步建議
2. [HANDOFF.md](HANDOFF.md) — 目前成果、已知限制與路線圖
3. [GAME_DESIGN.md](GAME_DESIGN.md) — 世界觀、空間、古代文字與謎題因果
4. [TEST_REPORT.md](TEST_REPORT.md) — 最新實測結果與證據索引
5. （含劇透）[SOLUTION.md](SOLUTION.md) — 僅在調整謎題邏輯或測試腳本時查閱

## 核心不變量（不可破壞）
- **唯讀保護**：禁止修改 `REWORLD-v0.1.2-ref/` 與 `REWORLD-Silver/` 內任何檔案；且嚴禁將 `REWORLD-Silver/`、`SOLUTION.md` 或內部筆記複製或打包進 `dist/` 或公開 GitHub Pages 目錄。
- **獨立存檔命名空間**：新版存檔鍵固定為 `reworld.v04.save`（世界狀態）與 `reworld.v04.notes`（獨立多頁自由筆記）；首次載入僅可唯讀讀取 `reworld.v02.save`（禁止覆寫或重複匯入），不得讀取、寫入或刪除 `reworld.v01*`。
- **純離線、零付費 API**：所有模型、貼圖、字形與音效須由程式本機產生，不得引入外部 CDN 或付費服務。
- **單檔建置契約**：維持 Vite 單一 JS + 單一 CSS 輸出（不含 `rel="modulepreload"`），確保 `scripts/standalone.mjs` 可產出離線 `REWORLD-v0.4.0.html`。
- **雙軌輸入與右鍵保護**：保留 Pointer Lock 主控與右鍵拖曳／方向鍵備援；遊戲區攔截 `contextmenu`，輸入框內維持正常文字選取與編輯，且輸入時不得觸發移動或快捷鍵。
- **世界樹與筆記分離**：`T` 預覽不得修改狀態；回溯只還原 `world`，必須完整保留 `knowledge` 與最遠進度快照；`E0` 續篇側門僅限當前歷史已達 `n5-awakened` 且 `astrolabeSolved === true`；`J` 不讀取外部 Obsidian 資料，亦不自動公布謎題答案。
- **Obsidian 保護**：增量更新 `REWORLD-Notes/`，永遠保留 `進度/REWORLD-我的試玩.md` 原文、`附件/v0.1.2/` 與原有雙向連結。

## 常用指令（Windows PowerShell）
- 單元測試：`node --import tsx --test tests/*.test.ts`
- 型別檢查與建置：`npm run build`
- 單檔封裝：`npm run standalone`
- 完整實機操作 E2E 與 10 張截圖：`node tests/e2e.mjs`
- 建置版／單檔／`file://` 驗證：`node tests/release-check.mjs`
- 打包 `_release/`：`node scripts/package-release.mjs`

## 交付前檢查
1. 單元測試、建置、單檔、E2E 與 `release-check` 全數 `exit 0` 且零瀏覽器錯誤、零 404。
2. 同步更新根目錄交接文件與 `REWORLD-Notes/`（勿含劇透於一般使用者筆記）。
3. 排除 `node_modules/`、`.git/`、`_release/`、`.env*` 與舊版參考資料夾後打包，並於乾淨暫存目錄驗證 `SHA256SUMS` 與建置。

## Obsidian 整合與命名規範
- **禁止包含 `.obsidian/`**：`REWORLD-Notes/` 必須維持為無設定檔的純內容子資料夾，嚴禁建立、提交、打包或同步 `.obsidian/`，避免覆蓋母保管庫（如「開放世界專題」）的設定與外掛。
- **統一 `REWORLD-` 前綴**：`REWORLD-Notes/` 內所有 `.md` 與 `.canvas` 檔名皆須加上 `REWORLD-` 前綴（例如 `REWORLD-00 首頁.md`、`REWORLD-專案地圖.canvas`、`進度/REWORLD-本次交付.md`），避免在母保管庫中撞名。
- **雙向連結與圖片相對路徑**：內部筆記連結統一使用 `[[REWORLD-檔名|顯示名稱]]`；圖片嵌入一律使用明確相對路徑（根目錄用 `附件/vX.Y.Z/...`，子資料夾用 `../附件/vX.Y.Z/...`），不得使用無路徑的裸 `![[檔名.png]]`。
- **保護個人手寫筆記**：嚴禁覆蓋、清空或重設使用者個人手寫筆記（例如 `進度/REWORLD-我的試玩.md`、`進度/我的試玩.md`，以及目標保管庫中任何使用者自建的額外筆記）。更新時僅允許增量同步其餘文件。
- **母保管庫同步工具**：使用 `npm run sync:obsidian -- --vault "<你的開放世界專題路徑>"`（或 `--target "<目標\REWORLD\路徑>"`、`--dry-run` 預覽）進行增量同步；腳本預設略過 `.obsidian/`、保護已存在的個人試玩筆記，並自動為 Canvas 節點路徑加上子資料夾前綴。
