# 版本與進度

**目前最新交付：`v0.4.5-proto`（本地分支 `v0.4.5-proto`，2026-12-29）；`v0.4.0`（`mobile-touch` 分支，2026-12-28）與桌機基線 `v0.2.0`（`main` 分支，2026-12-27）皆完整保留。**

- **v0.4.5-proto**　依《光與影的觀測庭》原型規格完成多層空間、中央天文環、光學室七大直接操作物件、即時連續光路、正式 3:2 群像壁畫、三種歷史狀態與北側維修夾層、地下光渠與西池金點反應、世界樹快照還原與獨立快速入口，並產出兩份完全一致的離線單檔。詳見 [[REWORLD-本次交付|本次交付]]。

- **v0.1.1**　舊版交接記載委派、比較與回放修正。
- **v0.1.2**　已有舊版專案（唯讀保留）。[[REWORLD-舊版畫面|舊版畫面]] 展示時間樹與表單過密的問題。
- **v0.2.0**　完成第一人稱主世界線密室「銀鏡聖所」、雙軌視角控制、五個因果謎題、銀色橫向世界樹、探索筆記、單檔離線版與全流程實機自動化驗收。
- **v0.2.1**　新增手機／平板多點觸控支援、虛擬搖桿、Pointer Events 機關／世界樹拖曳、畫質／靈敏度設定、iOS 音效解鎖與 `npm run serve:lan` 區網試玩。
- **v0.2.2**　新增桌機／觸控／選單全螢幕切換（標準＋`webkit`、靜默橫向鎖定）、iOS Safari 加入主畫面引導提示、內嵌 Web App Manifest 與即時 `fullscreenchange` 尺寸重算。
- **v0.4.0**　一次整合《REWORLD-Silver》第一章《第十三道影子》：保留原篇 `n0～n5` 與鏡像線索，新增無聲觀測庭、曝光室、下層浮井、枝刻文 35 字／24 合字臺、分支銀白世界樹與「同源比較」、獨立多頁雙向連結筆記及 `reworld.v02.save` 無截斷唯讀遷移。詳見 [[REWORLD-本次交付|本次交付]]。

## 第一版里程碑

- [x] 確定改做第一人稱密室及單一主線
- [x] 確定 T 與 J 分開，保留銀色橫向主幹
- [x] 收到可以實際操作的新版（2026-12-27，`REWORLD-v0.2.0.html` 與 `dist/`）
- [x] 正常操作通關並有證據（2026-12-27，Edge 159 SwiftShader，`evidence/v0.2.0/e2e.txt`）
- [x] 回溯、重整、輸入通過自動化 [[REWORLD-驗收清單|驗收清單]]（2026-12-27，`evidence/v0.2.0/`）
- [ ] 完成 [[REWORLD-我的試玩|我的試玩]] 並整理下一輪優先順序

## 更新紀錄

### 2026-12-27 · v0.2.0
- 建立獨立專案目錄與獨立存檔鍵 `reworld.v02.save`（不觸碰舊版 `reworld.v01*`）。
- 完成 Phase 0～8 開發、視覺審查修正（favicon 404、日晷刻盤對齊、圓形微粒、石板防裁切、起點縮圖、體積光柱與結局構圖）與發布打包。
- 自動化證據：`evidence/v0.2.0/unit.txt`（3/3）、`build.txt`、`e2e.txt`（exit 0，零錯誤）、`release-check.txt`（HTTP / 單檔 / `file://` 全過）。

### 2026-12-28 · v0.4.0
- 整合第一章《第十三道影子》全部模組與 3 個全新連通空間，並封閉庭院直通浮井縫隙、優化曝光室與浮井光影效能。
- 自動化證據：`evidence/v0.4.0/unit.txt`（13/13）、`build.txt`（單檔 `REWORLD-v0.4.0.html` 677 KB）、`chapter1-e2e.txt`（exit 0，零錯誤零 404）、`release-check.txt`（HTTP / 單檔 / `file://` 全過）、`touch-e2e.mjs` 回歸通過。

### 2026-12-29 · v0.4.5-proto
- 自 `mobile-touch`（`baa54b1`）另開本地分支 `v0.4.5-proto`，不更動 `main`、`mobile-touch` 或任何既有版本檔案。
- 完整實作《光與影的觀測庭》原型核心（保留原篇 `n0～n5` 與嚴格 E0 守門），獨立存檔鍵 `reworld.v045.save` / `reworld.v045.notes` / `reworld.v045.quicktest` / `reworld.v045.quicktest.notes`。
- 自動化證據：`evidence/v0.4.5-proto/unit.txt`（16/16）、`build.txt`、16 張實機截圖、`release-check.txt`；單檔 `_release/REWORLD-v0.4.5-proto.html` 與 `_release/v045.html`（1,184 KB，SHA-256 相同）。

### 2026-12-30 · v0.4.5-proto-fix
- 自 `v0.4.5-proto`（`2c8279c`）另開本地分支 `v0.4.5-proto-fix`，保留原版 `_release/REWORLD-v0.4.5-proto.html`（SHA-256 `9646569f2370ed897d8ba440e97310cf71d777015fe0b7d4acad6d66be73e005`）不動，完成 17 項試玩問題修正（`P0-00`～`P0-08`、`P1-01`～`P1-06`、`P2-01`～`P2-02`）。
- 自動化證據：`tsc --noEmit`（0 錯）、單元測試 21/21、`vite build`、`evidence/v0.4.5-proto-fix/` 實景截圖與離線 `file://` 檢查（0 錯、0 外連、0 禁打包外洩、存檔隔離通過）；另存獨立修正版單檔 `_release/REWORLD-v0.4.5-proto-fix.html` 與 `_release/v045-fix.html`（1,204 KB，SHA-256 `63080c23d14ec4259eae8088063f3aea5b434de29aedd211c20f57833757ddf3`）。

開發者每次交付在下方追加日期、版本、變動與證據。保留舊紀錄。
