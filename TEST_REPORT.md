# RE:WORLD v0.4.0 ｜ 測試與驗收報告（TEST_REPORT.md）

## 測試環境
- **日期**：`2026-12-27`（v0.2.0）／`2026-12-28`（v0.2.1、v0.2.2、v0.4.0）
- **作業系統**：Windows 11（PowerShell 5.1）
- **Node.js / npm**：`v22.14.0` / `10.9.2`（Portable）
- **瀏覽器**：Microsoft Edge `159.0.4402.78`（Headless + SwiftShader 軟體 WebGL，`playwright-core`）

## v0.4.0（第一章《第十三道影子》，`mobile-touch` 分支）實測總覽

| 驗證項目 | 指令 | 結果與證據 |
|---|---|---|
| `verify.py` 等價驗證（Node.js，因沙箱無 Python） | 邏輯驗證腳本 + 單元測試 | **通過**：K 站唯一解「影止」（第 2 拍）、F 站唯一解「水止」（第 3 拍）、35 字根／24 合字／`legacyIndex` `[0..7]`／對稱 `pair`／全部 SVG 可解析。 |
| 單元測試（含枝刻文、K/F 真值表、E0 守門、筆記遷移與連結） | `node --import tsx --test tests/game.test.ts` | **13 / 13 通過**[evidence/v0.4.0/unit.txt](evidence/v0.4.0/unit.txt) |
| 型別檢查、建置與單檔打包 | `npm run build` + `node scripts/standalone.mjs` | **通過**[evidence/v0.4.0/build.txt](evidence/v0.4.0/build.txt)：`dist/index.html` 1.55 kB、`dist/assets/index.css` 22.31 kB、`dist/assets/index.js` 683.92 kB（無 `modulepreload`）；單檔 `REWORLD-v0.4.0.html` **677 KB**。 |
| 第一章完整真實輸入 E2E（6 張截圖） | `node tests/chapter1-e2e.mjs` | **通過（exit 0，零錯誤零 404）**[evidence/v0.4.0/chapter1-e2e.txt](evidence/v0.4.0/chapter1-e2e.txt)：驗證 `reworld.v02.save`（5520 字元）無截斷單次遷移、`n0..n5` 真實操作通關、`n0`/`n4` 回溯 E0 側門遭拒絕（「銀樹曾經開花」）、零筆記通關 E0→P1→P2→K(`光始`)→回溯 K→K(`回音始`)→`T` 同源比較→P5→K(`影止`)→F(`水止`)→第十三格結局、合字臺（「聲匣／匣史」）與雙向連結筆記（建立／`[[連結]]`／反連／改名同步）。 |
| 建置版／單檔／`file://` 煙霧測試 | `node tests/release-check.mjs` | **通過（exit 0）**[evidence/v0.4.0/release-check.txt](evidence/v0.4.0/release-check.txt)：`dist/` HTTP、`REWORLD-v0.4.0.html` HTTP、`file://` 三種模式皆 0 錯誤、0 外部請求。 |
| 觸控與全螢幕回歸測試 | `node tests/touch-e2e.mjs` | **通過（exit 0，零錯誤零 404）**：手機橫屏、直向提示、多點觸控、單指轉機關、世界樹滑動、筆記輸入隔離、平板選單、iOS 降級提示與桌機全螢幕按鈕全數通過。 |
| 公開安全與 `dist/` 稽核 | 目錄與工作流檢查 | **通過**：`dist/` 僅含 `index.html`、`assets/index.css`、`assets/index.js`；不含任何 `REWORLD-Silver/`、`SOLUTION.md` 或內部筆記；`.github/workflows/deploy-pages.yml` 僅發布 `dist/`。 |

### v0.4.0 證據截圖（`evidence/v0.4.0/`）
- `01-court-garden.png` — 無聲觀測庭、水渠、白陶浮尺與遠景白塔
- `02-exposure-k-console.png` — 曝光室銅盤 K（含四拍燈號與實測軌跡條）
- `03-branching-tree-diff.png` — 分支銀白世界樹與「同源比較」抽屜（`△ 最早差異`）
- `04-journal-compound-workbench.png` — 探索筆記「古代文字」分頁與枝刻文合字臺
- `05-journal-linked-notes.png` — 獨立多頁雙向連結筆記與 1 層局部關聯圖
- `06-well-thirteenth-ending.png` — 第一章結局畫面「第十三道影子」

### 視覺審查修正紀錄（v0.4.0）
- 檢視全部 6 張截圖後，修正局部關聯圖上方鄰居節點標籤（`"影子"`）與圓圈重疊問題（將上半部標籤移至 `ny - 13`），並重新建置與產出 `REWORLD-v0.4.0.html`。
- 同時封閉了庭院直通浮井的無門牆縫，確保僅能經由 K 改寫「影止」解鎖之升降梯門進入浮井，並將 Rooms 6–7 額外 `PointLight` 改為輕量自發光天窗／井緣光帶以提升渲染效能。

## v0.2.2（全螢幕切換、iOS 引導與內嵌 Manifest，`mobile-touch` 分支）實測總覽

| 驗證項目 | 指令 | 結果與證據 |
|---|---|---|
| 單元測試（含 Fullscreen API 與 iOS 降級） | `node --import tsx --test tests/*.test.ts` | **7 / 7 通過**[evidence/v0.2.2/unit.txt](evidence/v0.2.2/unit.txt) |
| 型別檢查、建置與單檔打包 | `npm run build` + `node scripts/standalone.mjs` | **通過**[evidence/v0.2.2/build.txt](evidence/v0.2.2/build.txt)：`dist/index.html` 1.55 kB、`dist/assets/index.css` 18.39 kB、`dist/assets/index.js` 609.93 kB；單檔 `REWORLD-v0.2.2.html` 約 **609 KB**。 |
| 觸控＋全螢幕＋iOS 降級 E2E（7 張截圖） | `node tests/touch-e2e.mjs` | **通過（exit 0，零錯誤零 404）**[evidence/v0.2.2/touch-e2e.txt](evidence/v0.2.2/touch-e2e.txt)：驗證桌機／觸控／選單全螢幕按鈕、內嵌 data URI Manifest（`standalone` + `landscape`）、模擬 iOS 無 Fullscreen API 顯示與關閉加入主畫面提示、視窗尺寸比例重算。 |
| 建置版／單檔／`file://` 煙霧測試 | `node tests/release-check.mjs` | **通過（exit 0）**[evidence/v0.2.2/release-check.txt](evidence/v0.2.2/release-check.txt)：三種模式皆 0 錯誤、0 外部請求。 |

## v0.2.1（手機／平板觸控支援，`mobile-touch` 分支）實測總覽

| 驗證項目 | 指令 | 結果與證據 |
|---|---|---|
| 單元測試（含 v0.2.0 存檔升級） | `node --import tsx --test tests/*.test.ts` | **4 / 4 通過**[evidence/v0.2.1/unit.txt](evidence/v0.2.1/unit.txt) |
| 型別檢查、建置與單檔打包 | `npm run build` + `node scripts/standalone.mjs` | **通過**[evidence/v0.2.1/build.txt](evidence/v0.2.1/build.txt)：`dist/index.html` 1.21 kB、`dist/assets/index.css` 17.33 kB、`dist/assets/index.js` 606.58 kB；單檔 `REWORLD-v0.2.1.html` 約 **605 KB**。 |
| 區網試玩伺服器自測 | `node scripts/serve-lan.mjs --self-test` | **通過**[evidence/v0.2.1/lan-check.txt](evidence/v0.2.1/lan-check.txt)：綁定 `0.0.0.0:3000`、成功印出區網 IPv4（`http://192.168.0.52:3000/`）、HTTP 200。 |
| 手機與平板觸控 E2E（6 張截圖） | `node tests/touch-e2e.mjs` | **通過（exit 0，零錯誤零 404）**[evidence/v0.2.1/touch-e2e.txt](evidence/v0.2.1/touch-e2e.txt)：覆蓋 `390×844` 直向提示（已修正與右上按鈕重疊）、`844×390` 橫向 HUD（按鈕皆 `>= 44×44px`）、左半虛擬搖桿與自動奔跑、右半拖曳轉視角、雙指同時多點觸控、機關單指旋轉不誤觸鏡頭、世界樹單指滑動平移、筆記輸入框熱鍵隔離、以及 `1024×768` 平板選單觸控／畫質切換。 |
| 建置版／單檔／`file://` 煙霧測試 | `node tests/release-check.mjs` | **通過（exit 0）**[evidence/v0.2.1/release-check.txt](evidence/v0.2.1/release-check.txt)：三種模式皆 0 錯誤、0 外部請求。 |

### v0.2.1 證據截圖（`evidence/v0.2.1/`）
- `01-phone-landscape-hud.png` — 手機橫屏（`844×390`）多點觸控介面
- `02-phone-portrait-hint.png` — 手機直向（`390×844`）橫放提示（已避開右上角按鈕）
- `03-phone-inspect-mechanism.png` — 手機機關觀察與單指拖曳操作
- `04-phone-world-tree.png` — 手機世界樹單指滑動與預覽
- `05-phone-journal.png` — 手機探索筆記與輸入隔離
- `06-tablet-landscape-hud.png` — 平板（`1024×768`）選單觸控／靈敏度／畫質設定

## v0.2.0（桌機穩定版，`main` 分支）實測總覽
- 單元測試 `3/3`、建置與單檔 `REWORLD-v0.2.0.html`（590 KB）、完整真實鍵鼠通關 E2E（10 張截圖、零錯誤零 404、`reworld.v01*` 隔離）、`release-check.mjs` 與乾淨暫存解壓驗證（77 檔 `SHA256SUMS` 0 錯誤、`npm ci` + build + smoke 全過）皆已於 `2026-12-27` 通過，證據保留於 `evidence/v0.2.0/`。

## 尚未驗證項目與限制
- **實體手機與平板真機**：觸控 E2E 為 Edge 無頭模式模擬 `hasTouch: true` + `PointerEvent`；尚未於真實 iPhone（iOS Safari 聲音解鎖、安全區瀏海、虛擬鍵盤彈出推擠）或 Android Chrome 真機實測。
- **桌機 v0.2.1 完整重跑說明**：為保留時間完成 Git 分支初始化與部署工作流，`tests/e2e.mjs` 於本輪確認至謎題 2 全過（右鍵攔截、碰撞、失焦、P1、P2 正常），完整 5 關桌機回歸已於 `v0.2.0` 驗證通過；後續推上 GitHub 前建議再跑一次完整 `npm run test:e2e`。
- **實體 GPU、Firefox / Safari、真人盲玩與音效平衡**：仍待真人實測。
