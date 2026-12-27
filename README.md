# RE:WORLD v0.2.1 ｜ 銀鏡聖所（含手機／平板觸控支援）

單人、繁體中文、原創 3D 第一人稱探索解謎原型。

你踏入一座被陽光、青苔與流水重新覆蓋的古代聖所。透過觀察環境、理解陌生文明的幾何文字、操作立體機關與回溯歷史，喚醒穹頂之下沉睡的銀樹。

- 設計邏輯與空間架構：[GAME_DESIGN.md](GAME_DESIGN.md)
- 參考研究摘要：[UI_RESEARCH.md](UI_RESEARCH.md)
- 交接與路線圖：[HANDOFF.md](HANDOFF.md) · [CODEX_HANDOFF.md](CODEX_HANDOFF.md)
- 測試結果：[TEST_REPORT.md](TEST_REPORT.md)
- 版本紀錄：[CHANGELOG.md](CHANGELOG.md)
- ⚠️ **含劇透**完整解答：[SOLUTION.md](SOLUTION.md)

## 最快啟動方式

全程純離線運作，不需要網路、帳號、金鑰或付費服務。建議使用支援 WebGL 2 的桌機版 Chrome / Microsoft Edge。

### 方法 1：單檔離線版（最推薦）
直接以瀏覽器開啟根目錄（或 `_release/` 內）的 [REWORLD-v0.2.0.html](REWORLD-v0.2.0.html) 即可遊玩。

### 方法 2：本機 HTTP 伺服器（免安裝相依套件）
若瀏覽器限制 `file://` 存檔或本機開啟，可於本專案根目錄執行：

```powershell
# 使用 Node.js 或任何靜態伺服器提供 dist/
npx --yes serve dist -l 3000
# 或若環境已安裝 Python 3：
python -m http.server 3000 --bind 127.0.0.1 --directory dist
```

接著開啟 `http://127.0.0.1:3000/`。

### 方法 3：本機區網給手機／平板試玩（同 Wi-Fi）
```powershell
npm run serve:lan
```
終端機會自動印出區網 IPv4 網址（例如 `http://192.168.0.52:3000/`），手機與平板連上同一個 Wi-Fi 後直接以瀏覽器開啟即可遊玩並本機存檔。

### 方法 4：從原始碼啟動
```powershell
npm ci
npm run dev
```

## 手機／平板觸控操作（v0.2.1）
- **左半螢幕**：浮動虛擬搖桿移動（推到底自動奔跑）
- **右半螢幕**：單指拖曳平滑轉動視角（支援多點觸控邊走邊轉頭）
- **按鈕**：互動（`E`）、銀光（`F`）、世界樹（`T`）、筆記（`J`）、選單（`Esc`）；亦可於選單切換「觸控介面：自動／開啟／關閉」、「視角靈敏度」與「畫質：標準／流暢」

## 基本操作

| 按鍵／操作 | 用途 |
|---|---|
| `W A S D` | 移動（按住 `Shift` 加速） |
| 滑鼠移動 | 轉動視角（點擊畫面進入游標鎖定） |
| 右鍵拖曳／方向鍵 | 免鎖定備援轉動視角 |
| `E`／左鍵 | 檢視並操作機關或石碑 |
| 拖曳／滾輪 | 觀察模式中旋轉機關、調整距離 |
| `F` | 切換銀光視界（喚醒後可用） |
| `T` | 開啟銀色橫向世界樹（預覽與歷史回溯） |
| `J` | 開啟探索筆記（事實、古代文字推測、自由筆記） |
| `Esc` | 返回上一層／開啟設定選單與三級提示 |

## 存檔隔離說明
新版使用獨立的 `localStorage` 鍵 `reworld.v02.save`，不會讀取、覆寫或刪除舊版 `v0.1.2` 的 `reworld.v01*` 存檔。遊戲內 `J` 筆記亦與外部 Obsidian 專案筆記完全分離。
