# RE:WORLD v0.2.0 ｜ 測試與驗收報告（TEST_REPORT.md）

## 測試環境
- **日期**：`2026-12-27`
- **作業系統**：Windows 11（PowerShell 5.1）
- **Node.js / npm**：`v22.14.0` / `10.9.2`（Portable）
- **瀏覽器**：Microsoft Edge `159.0.4402.78`（Headless + SwiftShader 軟體 WebGL，`playwright-core`）
- **測試視窗**：主要 E2E `1366 × 768`；響應式覆核與煙霧測試 `1024 × 640`

## 實測結果總覽

全部 5 道自動驗證皆以 **`exit 0`** 通過，零 TypeScript 錯誤、零 `console.error`、零 `pageerror`、零 HTTP 404、零外部網路請求。

| 驗證項目 | 指令 | 結果與證據 |
|---|---|---|
| 單元測試（核心規則與存檔） | `node --import tsx --test tests/*.test.ts` | **3 / 3 通過**（`816.5 ms`）[evidence/v0.2.0/unit.txt](evidence/v0.2.0/unit.txt)：驗證 8 枚字紋之鏡像對偶對合性、P1–P5 完整狀態轉移、錯解可恢復、回溯保留知識並安全返回最遠進度、獨立存檔鍵 `reworld.v02.save` 與 `reworld.v01*` 隔離及損壞不覆寫。 |
| 型別檢查、正式建置與單檔打包 | `npm run build` + `node scripts/standalone.mjs` | **通過**（`2.60s`）[evidence/v0.2.0/build.txt](evidence/v0.2.0/build.txt)：`dist/index.html` 0.90 kB、`dist/assets/index.css` 13.55 kB、`dist/assets/index.js` 595.52 kB（單塊輸出、無 `rel="modulepreload"`）；單檔 `REWORLD-v0.2.0.html` 約 **590 KB**。 |
| 真實鍵鼠操作完整通關 E2E | `node tests/e2e.mjs` | **通過（exit 0，6m11s）**[evidence/v0.2.0/e2e.txt](evidence/v0.2.0/e2e.txt)：從乾淨存檔以真實 `WASD`、`Shift`、`方向鍵`、`E` 與滑鼠點擊通關至結局，並擷取 10 張實機畫面。 |
| 建置版／單檔／`file://` 煙霧測試 | `node tests/release-check.mjs` | **通過（exit 0）**[evidence/v0.2.0/release-check.txt](evidence/v0.2.0/release-check.txt)：`dist/` HTTP、`REWORLD-v0.2.0.html` HTTP 與 `file://` URL 皆為 0 錯誤、0 外部請求。 |

## E2E 詳細覆核項目（皆實測通過）
- [x] 開場畫面與進入第一人稱探索（`01-start.png`、`02-explore.png`）
- [x] 遊戲區右鍵拖曳攔截 `contextmenu`（`defaultPrevented === true`）
- [x] 碰撞防穿牆（向南牆走動被限制於 `z = 14.75`；回溯後直線走動正常被日晷石座阻擋）
- [x] 視窗失焦 `blur` 清除所有按鍵狀態，無卡鍵
- [x] P1 錯解可恢復、正解喚醒銀光視界並開啟鏡紋石門（`03-first-interactable.png`、`04-mechanism.png`）
- [x] `F` 銀光視界切換與隱藏幾何紋路顯影（`05-silver-sight.png`）
- [x] P2 天窗遮光銅閘與雙鏡柱折光陣貫通，開啟星環書庫
- [x] 古文石板檢視（`06-ancient-script.png`）
- [x] `J` 探索筆記輸入推測時，`W / T / J` 不會誤觸移動、關閉或切換世界樹（`08-journal.png`）
- [x] P3 三聯語義石輪解鎖聖壇石門
- [x] 踏入銀樹聖壇解鎖節點 `n4-sanctum`
- [x] `T` 世界樹預覽節點 0 不改變當前世界狀態（`07-world-tree.png`）
- [x] 確認回溯至節點 0 後石門恢復閉合、銀光視界保留、銀光下讀取昔時銀紋，並一鍵返回最遠進度且發現保留
- [x] 自動存檔與重新整理頁面恢復進度與玩家字紋推測
- [x] `Esc` 設定選單、主動式三級提示與音效控制（`09-settings.png`）
- [x] P5 銀樹星儀核心三環對位與結局「銀枝重明」（`10-ending.png`）
- [x] 較窄視窗 `1024 × 640` 無裁切或溢位
- [x] 舊版 `reworld.v01`、`reworld.v01.meta`、`reworld.v01.backup` 位元組完全未變動
- [x] 零 `console.error`、零 `pageerror`、零 HTTP 404

## 證據截圖清單（`evidence/v0.2.0/`）
- `01-start.png` — 遊戲開始畫面
- `02-explore.png` — 日常探索極簡 HUD
- `03-first-interactable.png` — 第一個可互動物件（日晷石座提示）
- `04-mechanism.png` — 機關操作（日晷觀察模式）
- `05-silver-sight.png` — 特殊觀察模式（銀光視界）
- `06-ancient-script.png` — 古代文字（星環書庫圖示石板）
- `07-world-tree.png` — 銀色橫向世界樹
- `08-journal.png` — 探索筆記（古代文字與玩家推測輸入）
- `09-settings.png` — 設定選單與主動式三級提示
- `10-ending.png` — 結局「銀枝重明」

## Phase 7 修正紀錄
初次 E2E 實測曾發現 `favicon.ico` 404、日晷刻盤方位偏差、方形微粒、書庫石板底座遮擋下緣、節點 0 缺縮圖，以及結局卡片遮擋銀樹等視覺問題；已全數修正並於本輪重新建置、重跑 E2E 與 `release-check.mjs` 通過。

## 尚未驗證項目與環境限制
- **實體 GPU 效能與畫面**：所有瀏覽器測試於 SwiftShader 軟體 WebGL 執行，未於獨立顯卡驗證實際幀率與抗鋸齒質感。
- **跨瀏覽器／跨平台**：未在 Safari、Firefox、macOS、Linux 或手機觸控瀏覽器實測。
- **真人試玩體驗**：未由真人透過喇叭／耳機確認 Web Audio 音量平衡，也未進行真人首次盲玩節奏與目標 20～40 分鐘遊玩時長量測。
- **乾淨解壓驗證**：最終 ZIP 封存將於 `scripts/package-release.mjs` 執行完畢後於獨立暫存目錄驗證必要檔案、`SHA256SUMS` 校驗、`npm ci`、建置與 `release-check.mjs`。
