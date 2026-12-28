# RE:WORLD v0.4.0 ｜ 交接摘要（HANDOFF.md）

本文件說明 `v0.4.0`（第一章《第十三道影子》）的交付成果、已知限制與後續路線。技術細節請參閱 [CODEX_HANDOFF.md](CODEX_HANDOFF.md)，實測數據請參閱 [TEST_REPORT.md](TEST_REPORT.md)，設計規劃請參閱 [GAME_DESIGN.md](GAME_DESIGN.md)。

## 目前狀態
- **版本**：`v0.4.0`（`mobile-touch` 分支，整合第一章《第十三道影子》＋觸控＋全螢幕＋內嵌 Manifest）；舊版桌機穩定基線 `v0.2.0` 仍保留於 `main` 分支
- **交付位置**：`REWORLD-new/_release/`
  - `REWORLD-v0.4.0.zip`（不含 `REWORLD-Silver/`、`node_modules/`、`.git/`）
  - `REWORLD-v0.4.0-Obsidian.zip`
  - `REWORLD-v0.4.0.html`（677 KB 離線單檔版）
  - `HANDOFF.md`、`CODEX_HANDOFF.md`、`TEST_REPORT.md` 副本
- **舊版與設計包保護**：`REWORLD-v0.1.2-ref/` 與 `REWORLD-Silver/` 維持唯讀且未複製進 `dist/` 或公開發佈目錄；新版存檔 `reworld.v04.save` / `reworld.v04.notes` 唯讀遷移自 `reworld.v02.save`，不破壞 `reworld.v02.save` 或 `reworld.v01*`。

## 已完成項目
- 四個連通的 3D 古代遺跡空間（晨光前庭、鏡影迴廊、星環書庫、銀樹聖壇）與程序化石材／水波／光柱／植被。
- 雙軌第一人稱視角控制（Pointer Lock 主控 + 右鍵拖曳／方向鍵備援）、遊戲區右鍵選單攔截、失焦清鍵、滑動碰撞防穿牆。
- 五個具因果關聯的核心謎題與結局「銀枝重明」（詳見含劇透之 [SOLUTION.md](SOLUTION.md)）。
- 8 枚原創左右不對稱古代幾何文字（4 組水平鏡像對偶），跨 3D 石碑、石輪與筆記一致呈現。
- 銀色橫向世界樹（`T`）：預覽零副作用、確認回溯、知識跨回溯保留、一鍵返回最遠進度。
- 探索筆記（`J`）：分離事實／驗證／待查、玩家自填文字推測、自由筆記、輸入框熱鍵隔離。
- 極簡 HUD、`Esc` 設定選單（含主動式三級提示、音量／靜音、回到安全位置、重新開始）與 Web Audio 程序化音效。
- 內嵌 SVG favicon，達成瀏覽器零 `console.error`、零 `pageerror`、零 404。
- **v0.4.0 第一章《第十三道影子》**：新增三個連通空間（無聲觀測庭、曝光室、下層浮井）、嚴格歷史守門的 E0 側門、P1～P7 與第十三格結局、枝刻文 35 字／24 合字與互動合字臺、分支銀白世界樹與「同源比較」抽屜、多頁雙向連結自由筆記與 `reworld.v02.save` 無截斷唯讀遷移。
- **v0.2.1 / v0.2.2 觸控與全螢幕支援**：完整保留多點觸控虛擬搖桿、Pointer Events 機關與世界樹拖曳、畫質／靈敏度設定、全螢幕切換、iOS Safari 加入主畫面引導、`npm run serve:lan` 區網試玩伺服器與 GitHub Pages 雙分支部署工作流。

## 已知問題與限制
- **尚未進行真人首次盲玩與實體裝置驗證**：目前所有瀏覽器驗證皆在 Windows 11 + Microsoft Edge 159（SwiftShader 軟體 WebGL）無頭環境完成；尚未驗證實體 GPU 幀率、Safari / Firefox 相容性、手機觸控版面，以及真人透過喇叭／耳機試聽音效平衡與實際盲玩時間（目標 20～40 分鐘）。
- **單一 HTML 體積**：因內嵌 Three.js 與全部程序化貼圖／邏輯，`REWORLD-v0.2.0.html` 約 590 KB，但全程無外部網路請求。
- **跨來源存檔限制**：不同瀏覽器、不同網址來源（`http://127.0.0.1` vs `localhost` vs `file://`）各自維護獨立的 `localStorage`。
- **光影與幾何精細度**：為兼顧離線載入與軟體 WebGL 效能，建築採風格化低中面數程序化幾何與 `CanvasTexture`；部分牆面轉角與植被仍可於後續版本進一步雕塑。

## 後續路線
### 近期建議（v0.2.x 打磨）
1. 進行真人首次盲玩 20～40 分鐘測試，記錄卡關點於 `REWORLD-Notes/進度/REWORLD-我的試玩.md`（區分操作困難與推理困難）。
2. 在實體 GPU 與 Firefox / Safari 實測幀率、Pointer Lock 手感、滾輪縮放與 Web Audio 音量平衡。
3. 視試玩回饋加強 3D 物件直接拖曳手感（例如星環旋轉的視覺反饋箭頭與鏡柱光束命中音效）。
4. 新增純前端 JSON 存檔匯出／匯入，方便跨來源或跨裝置備份。

### 遠期構想（v0.3+，本次刻意未實作）
- 多條平行世界線與真正分支樹形
- 世界樹形態影響結局與幾何謎題
- 更龐大的遺跡區域與多重結局
- 自由知識關聯圖譜
- （視需求評估）可替換的本地或外部角色對話介面
