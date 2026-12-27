# 使用與同步

## 整合至母保管庫（例如「開放世界專題」）

本資料夾已移除 `.obsidian/` 設定目錄，所有 `.md` 與 `.canvas` 皆加上 `REWORLD-` 前綴，並使用明確的相對圖片路徑，可直接安全放入母保管庫的子資料夾（例如 `開放世界專題\REWORLD\`）而不會覆蓋母保管庫設定或撞名。

### 方式 1：使用增量同步腳本（推薦）

於專案根目錄執行：

```powershell
# 先預覽將同步的檔案（不實際寫入）
npm run sync:obsidian -- --dry-run --vault "<你的開放世界專題路徑>"

# 實際增量同步至 <母保管庫>\REWORLD\
npm run sync:obsidian -- --vault "<你的開放世界專題路徑>"
```

- 腳本永遠略過 `.obsidian/`。
- 腳本永遠不會刪除你在母保管庫中自行新增的其他筆記。
- 若目標資料夾已存在 [[REWORLD-我的試玩|我的試玩]]，會自動**略過不覆蓋**以保護個人紀錄。
- 同步時會自動為 [[REWORLD-專案地圖.canvas|REWORLD-專案地圖.canvas]] 的節點路徑加上子資料夾前綴（預設 `REWORLD/`），在母保管庫中開啟畫布也能正常顯示卡片。

### 方式 2：獨立開啟

亦可直接將 `REWORLD-Notes` 作為獨立儲存庫開啟：手機從 [[REWORLD-00 首頁|00 首頁]] 直向閱讀，電腦開 [[REWORLD-專案地圖.canvas|專案地圖.canvas]]。不需任何社群外掛。

[Obsidian 儲存庫說明](https://help.obsidian.md/vault) · [Canvas 說明](https://help.obsidian.md/plugins/canvas)
