# 驗收清單

以下記錄 `v0.2.0`（2026-12-27，Windows 11 + Node v22.14.0 + Edge 159 SwiftShader）的實測結果。自動化與真人實機體驗分開標示。

## 已透過自動化實測驗證

- [x] 乾淨存檔從入口以正常操作完成單一結局。（2026-12-27，`evidence/v0.2.0/e2e.txt`）
- [x] 任一機關輸入錯誤仍能重試，提示僅在要求時顯示。（2026-12-27，`evidence/v0.2.0/unit.txt`、`e2e.txt`）
- [x] 遊戲區攔截右鍵選單與圖片拖曳；失焦與切頁不卡鍵。（2026-12-27，`evidence/v0.2.0/e2e.txt`）
- [x] Esc、輸入框輸入時不誤觸移動／快捷鍵，開 T 或 J 時停止移動。（2026-12-27，`evidence/v0.2.0/e2e.txt`）
- [x] 回溯前預覽不改進度。回溯後機關恢復，已發現知識保留且可返回最遠進度。（2026-12-27，`unit.txt`、`e2e.txt`）
- [x] 重整與離線重新開啟能讀取 `reworld.v02.save`，不影響 `reworld.v01*`。（2026-12-27，`unit.txt`、`e2e.txt`）
- [x] 兩種桌面尺寸（`1366×768` 與 `1024×640`）下按鈕可讀，無重疊或溢位。（2026-12-27，`e2e.txt`）
- [x] 建置可重現，分列 HTTP、單檔、`file://` 真實結果，零錯誤零 404。（2026-12-27，`build.txt`、`release-check.txt`）

## v0.2.1 觸控與行動版自動化驗證（2026-12-28）

- [x] 手機直向（`390×844`）顯示橫放提示，橫向（`844×390`）自動隱藏且按鈕皆 `>= 44×44px`。（`evidence/v0.2.1/touch-e2e.txt`）
- [x] 左半虛擬搖桿移動與推到底自動奔跑、右半拖曳轉視角、雙指同時多點觸控皆正常。（`evidence/v0.2.1/touch-e2e.txt`）
- [x] 機關單指拖曳旋轉不誤觸鏡頭、世界樹單指滑動平移、筆記輸入框熱鍵隔離皆正常。（`evidence/v0.2.1/touch-e2e.txt`）
- [x] 平板（`1024×768`）選單切換「觸控介面：自動／關閉」與「畫質：標準／流暢」正常。（`evidence/v0.2.1/touch-e2e.txt`）
- [x] `v0.2.0` 舊存檔無縫載入並補齊 `touchMode` / `quality` 預設值。（`evidence/v0.2.1/unit.txt` 4/4 通過）
- [x] `npm run serve:lan -- --self-test` 成功綁定 `0.0.0.0` 並輸出區網 IPv4 網址。（`evidence/v0.2.1/lan-check.txt`）
- [x] 零 `console.error`、零 `pageerror`、零 HTTP 404、`dist/` + `REWORLD-v0.2.1.html` + `file://` 全過。（`evidence/v0.2.1/release-check.txt`）

## v0.2.2 全螢幕切換與 Manifest 驗證（2026-12-28）

- [x] Fullscreen API 標準＋`webkit` 前綴與橫向鎖定失敗靜默容錯單元測試通過。（`evidence/v0.2.2/unit.txt` 7/7 通過）
- [x] 桌機、觸控右上角與 `Esc` 選單皆顯示「全螢幕 / 退出全螢幕」按鈕，內嵌 data URI Manifest（`standalone` + `landscape`）驗證存在。（`evidence/v0.2.2/touch-e2e.txt`）
- [x] 模擬 iOS Safari 無 Fullscreen API 時點擊不報錯，正常顯示與關閉「加入主畫面」引導提示，視窗調整比例正確。（`evidence/v0.2.2/touch-e2e.txt`、`07-ios-fullscreen-hint.png`）
- [x] `dist/` HTTP、`REWORLD-v0.2.2.html` HTTP 與 `file://` 全過，零錯誤零 404。（`evidence/v0.2.2/release-check.txt`）

## v0.4.0 第一章《第十三道影子》自動化驗證（2026-12-28）

- [x] `verify.py` 等價驗證（35 字根／24 合字／`legacyIndex`／對稱 `pair`／全部 SVG／兩站唯一解）。
- [x] 單元測試 13/13 全過（`evidence/v0.4.0/unit.txt`）。
- [x] 舊存檔 `reworld.v02.save`（5,520 字元）無截斷單次遷移，且不覆寫舊檔或 `reworld.v01*`（`unit.txt`、`chapter1-e2e.txt`）。
- [x] 回溯至 `n0-arrival` 與 `n4-sanctum` 時，續篇側門嚴格維持關閉（`chapter1-e2e.txt`）。
- [x] 零筆記完整真實輸入通關 E0→P1→P2→兩次基準實驗→同源比較→P5→改寫閘律→浮井→第十三格，零錯誤零 404（`evidence/v0.4.0/chapter1-e2e.txt`）。
- [x] 合字臺順序敏感驗證與雙向連結筆記（建立／`[[連結]]`／反連／改名同步／JSON 匯入副本防撞名）通過。
- [x] `dist/` HTTP、`REWORLD-v0.4.0.html` HTTP、`file://` 與 `touch-e2e.mjs` 回歸全過（`evidence/v0.4.0/release-check.txt`）。

## v0.4.5-proto《光與影的觀測庭》自動化驗證（2026-12-29）

- [x] `tsc --noEmit` 零錯誤、單元測試 16/16 通過（`evidence/v0.4.5-proto/unit.txt`）、`vite build` 通過（`build.txt`）。
- [x] 獨立存檔鍵隔離（`reworld.v045.save`、`reworld.v045.notes`、`reworld.v045.quicktest`、`reworld.v045.quicktest.notes`）與重新載入保留驗證通過。
- [x] 真實輸入走完 E0 → 暗廊 → `+2m` 露台 → 天文環 → 回音長廊 `+8m` 門閂 → 光學室雙窗 → 正門配重封窗 → 壁畫 → 刻片／鏡面／椅／百葉實驗 → 回溯還原物件 → 預調導光 → 西池平台 → 分支世界樹 → 手機橫向介面，共 16 張實機截圖完成人工檢視。
- [x] 離線單檔 `_release/REWORLD-v0.4.5-proto.html` 與 `_release/v045.html`（1,184 KB）SHA-256 一致、零外部請求、零內部資料／劇透外洩（`evidence/v0.4.5-proto/release-check.txt`）。
- [ ] 3 段 `.webm` 連續影片（受限於環境無 Playwright `ffmpeg-win64.exe`）。
- [ ] 實體手機與實體 GPU 效能與觸控實測。

## 尚未驗證（需真人／實體裝置）

- [ ] 實體 GPU 幀率、Pointer Lock 實際滑鼠手感與右鍵長拖曳體感。
- [ ] Safari、Firefox、macOS / Linux / 手機觸控版面。
- [ ] 真人透過喇叭／耳機試聽 Web Audio 環境音與互動音效平衡。
- [ ] 真人首次盲玩時長（規劃目標約 20～40 分鐘）與卡關點記錄（[[REWORLD-我的試玩|我的試玩]]）。

[[REWORLD-本次交付|本次交付]] · [[REWORLD-問題追蹤|問題追蹤]] · [[REWORLD-CODEX_HANDOFF|CODEX_HANDOFF]]
