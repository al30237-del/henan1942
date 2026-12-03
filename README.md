# 1942：飢餓之路（3D 沉浸式歷史・SEL 社會情緒學習・多元史觀互動教材）

高中歷史與生命教育互動教學原型。以 **Three.js**（3D 村落、虛擬人物、電影後製）、**Babylon.js**（史觀稜鏡 3D 展廳）、**CesiumJS**（3D 地球）、**MapLibre GL JS**（可傾斜 3D 地形的詳細中國地圖）與 **Tone.js**（程序合成聲景與音效）打造，無需打包編譯即可在瀏覽器執行。

## 教學設計三大主軸
1. **沉浸體驗**：六幕 3D 村落重建，虛擬人物具備臉部表情（眉、眼、嘴、眨眼）、肘膝關節步行循環、呼吸與情緒姿態（垂頭、抱臂取暖、抬頭盼望），頭上的情緒泡泡即時顯示心情。
2. **SEL 社會情緒學習**（CASEL 五大能力）：每幕一個能力焦點，包含情緒溫度計、角色同理對話（回應會改變 3D 人物的表情與動作）、兩難抉擇、安定呼吸（方塊呼吸法）與成長雷達圖。
3. **多元史觀思辨**：同一個史實，七種立場的解讀（電影與原著、《被遺忘的盟友》、當年新聞、檔案考證、環境史、數字與記憶、國府自省與口述史），搭配對照表與「史實／詮釋／有爭議」判讀練習。

## 檔案結構
| 檔案 | 說明 |
|---|---|
| `index.html` | 頁面結構：3D 場景、SEL 面板、儀表板、地圖與地球、歷史背景圖解、史觀稜鏡、心理準備與安定呼吸視窗 |
| `styles.css` | 博物館策展風深色介面、章節電影字卡、響應式版面 |
| `app.js` | 主控制：鏡頭導覽、電影後製（泛光／暗角／底片顆粒／歷史色調）、互動、延遲載入各 3D 模組 |
| `world.js` | Three.js 村落、機械裝置、風吹草地、白楊樹、雲層、飛鳥、旗幟布料、史料光點、晝夜四季氣候 |
| `characters.js` | 虛擬人物：骨架關節、臉部表情、情緒姿態、看向鏡頭、同理回應的愛心反應 |
| `sel.js` / `sel-data.js` | SEL 控制器與資料（情緒、CASEL、情緒溫度計、各幕抉擇、角色同理對話） |
| `geomap.js` | MapLibre：1937／1938／1942／1944 版圖變化、黃泛區、旱災區、前線、鐵路、逃荒動態路線、3D 地形、飛行導覽 |
| `globe.js` | CesiumJS：世界戰局、立體占領區、逃荒列車動畫、新聞傳往紐約的弧線、孟加拉饑荒對照 |
| `prism.js` | Babylon.js：史觀稜鏡 3D 展廳（點擊透鏡，稜晶染上該立場的顏色） |
| `illustrations.js` / `history-data.js` | 時間軸、成因網絡圖、氣候與糧價圖解、史觀卡片、對照表、判讀練習 |
| `audio.js` | Tone.js：風雨雷、蝗蟲、鳥蟲、配樂，以及翻頁、呼嘯、火車汽笛、鐘聲、蓋章、同理和弦等音效 |
| `dashboards.js` / `textures.js` / `data.js` / `loader.js` | 儀表板、程序材質、六幕敘事、動態載入工具 |

## 部署與本機測試
- **GitHub Pages**：把資料夾內所有檔案上傳到 repository 根目錄，於 `Settings → Pages → Deploy from a branch → main / root`。
- **本機測試**：在資料夾內執行 `python -m http.server 8000`，開啟 `http://localhost:8000`。
- 需要網路連線：jsDelivr（Three.js、Tone.js、MapLibre、CesiumJS、Babylon.js）、OpenFreeMap 底圖、AWS Terrain Tiles 地形、Google Fonts。
- 地圖、3D 地球、史觀稜鏡採「捲動到該區才載入」，首頁不會一次下載全部函式庫。手機預設關閉電影後製以維持流暢。

## 教學與史料聲明
- 人物、對話、抉擇情境、儀表板、地圖疆界與 3D 場景為**教學重建與定性示意**，非原始史料或精確統計。
- 史觀內容為教學整理，非原著引文；死亡人數估計從約 70 萬到 300 萬不等，本作品不採單一數字。
- 學習紀錄（思辨筆記、SEL 紀錄、史觀判讀）僅保存在使用者瀏覽器（`localStorage`），可匯出為 .txt。

## 參考書目
- Rana Mitter, *Forgotten Ally: China’s World War II, 1937–1945*（2013；中譯《被遺忘的盟友》）
- Micah S. Muscolino, *The Ecology of War in China: Henan Province, the Yellow River, and Beyond, 1938–1950*（2014）
- Theodore H. White & Annalee Jacoby, *Thunder Out of China*（1946）
- 劉震雲《溫故一九四二》（1993）；馮小剛導演電影《一九四二》（2012）
- Mark Baker, “The Slow, the Quick and the Dead: Environment, Politics and Temporality in the Henan Famine, 1942–43”
- Anthony Garnaut, “A Quantitative Description of the Henan Famine of 1942”, *Modern Asian Studies*
