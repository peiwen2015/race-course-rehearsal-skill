# 智慧賽道導覽（Smart Course Guide）

在既有賽道與跑者控制上增設依里程觸發的可關閉提示，而非重做 3D 或自動調整跑速。適用獨立賽段及全程連續試跑。

## 資料與內容

- 先以該屆賽事已校正 GPX／模型中心線、轉向表、地標定位及官方路線資料為準。每 2 km 通常安排約 6–13 則有意義提示，依實際路段調整數量，不為湊滿而杜撰。不要直接移用另一場賽事或另一版本未校正的坐標。施工景觀、公開運輸班次等模擬事項須標明不一定與比賽當天相同。
- 類型：`landmark` 地標導覽（哪一側、辨識特徵、景觀）；`turn` 賽道提醒（轉向、橋、狹路、折返等）；`pace` 配速策略（下坡避免衝太快、轉彎順勢、直線回到計畫節奏、橋坡以穩定努力程度為主）。提示是一般試跑建議，非官方賽事指令、個人化課表或自動配速調整。未核實的補給站、醫療站、交通安排勿聲稱存在。
- 儲存 `cues.json` 在該場賽事及賽段目錄。`at` 觸發點、`landmark` 約略地標里程均為**全程絕對公尺**，不是局部模型座標；`station` 可記錄校正站點，`source` 可記錄資料引用。`at` 嚴格遞增且在 `[startM,endM)` 範圍；地標可在終點但不得超出本段。起點可用 `at=startM`。提示提前約 30–80 公尺，依可辨識視距、彎道及前後事件密度調整。每則簡短 1–2 句，標題、提示類型及地標里程分開。

下例是虛構資料格式，並非真實賽事位置：

```json
[
  {"at":12040,"landmark":12080,"kind":"turn","title":"路口｜右轉","text":"順著彎道轉向，留意周圍跑者動線。","station":12100},
  {"at":12650,"landmark":12700,"kind":"landmark","title":"跨河橋","text":"前方橋梁是辨識這段跑線的地標。","station":12700}
]
```

## 安裝與整合

使用 [course-guide.js](../assets/course-guide.js)、[course-guide.css](../assets/course-guide.css)。兩個資源均可內嵌 HTML；事件 JSON 在封裝時內嵌、使用安全 JSON 序列化（含 `<` 及 `</script>` 防護），不要把外部字串當程式執行。範例為通用 API，依既有播放器狀態與 DOM 接點調整，不另裝第二個計時器。

```js
const guide = createCourseGuide({
  cues, startM: sectionStart, endM: sectionEnd, raceId,
  getControlTop: () => {
    // 由目前一般/沉浸模式的控制列取得最上方 y 座標。
    return Math.min(...visibleBottomControls.map(el => el.getBoundingClientRect().top));
  }
});
// 既有動畫迴圈先更新模擬位置，再傳入已存在的狀態：
guide.update({nowMs: animationFrameTimestamp, metres: absoluteCourseM,
  running: playerRunning, rate: playbackRate,
  blocked: previewOrCleanCameraOrWatchOrModalOrInactiveFrame});
// 所有重設、seek、倒退、跳點、接續應清除舊事件：
guide.reset();
```

- `createCourseCueEngine` 是純事件引擎；`createCourseGuide` 建立可及性 DOM、偏好及提示顯示。使用絕對里程跨越判斷，不依浮點相等或每 50m 取樣。正常速度維持約 8.5 秒的有效閱讀時間；倍速約 5.2 秒（2–9×）、3.8 秒（10–19×）、2.8 秒（20× 以上）。暫停凍結顯示時間。高倍速轉彎／配速優先，被遮過的舊地標不排長隊；必要時略過一般地標，不宣稱任意高倍速或事件密度都能完整觀看。跳點後只允許落點附近適用事件，不重播先前路段。
- 一鏡純場景、精選試看、抬腕、隱藏儀表、模態視窗、背景分頁與未啟用的預載 iframe 不顯示提示；正常沉浸模式可以顯示，依底部控制列動態定位。終點隱藏。若切換賽段或卸載播放器，重設或 `dispose()`；既有全程／分段狀態及計時不變。
- 視覺預設深色半透明底（60% 不透明、40% 透明），2px 柔和背景模糊、文字陰影、三種類型色條、背景透出跑者與道路。卡片不接收指標事件；開關可操作並具 `aria-pressed`。正常字級及手機版須保持可讀，不遮住播放、速度、看錶或地圖。若手機空間有限，先縮短文案及移動提示至控制列上方，而非遮蓋控件。
- 偏好預設開啟；按鈕明示開／關。預設採賽事專屬 localStorage、封鎖時記憶體備援。`createCourseGuidePreference` 可傳 `sharedCookie: {domain: verifiedParentDomain, origins: approvedHttpsOrigins}`，只在核准的 HTTPS origin 與同一父域使用非敏感功能 Cookie，Secure、SameSite=Lax、Path=/、一年內到期；每場賽事隔離。Cookie 不是認證，父網域其他子站可能讀寫。無共同網域或 file:// 不保證跨站持久化；可接既有偏好機制，傳入 `preference: {read:()=>boolean, save:(enabled)=>...}`，並依既有機制傳遞 fragment 或連續模式狀態。若升級已有導覽的賽事，保留或遷移該場已驗證的偏好鍵，避免使使用者偏好重置。不要把某場賽事的 origin 或 Cookie 名稱硬編碼到共用資源。

## 驗收

執行 `node scripts/test_course_guide.cjs` 驗證純事件引擎與偏好隔離；以實際賽段資料另測 1×、常用倍速與最快倍率、不同配速、正常跨越、跳點、倒退、暫停及終點。必要時調整事件密度保留重要提醒。正式瀏覽器測一般／沉浸、手機 390×844 與 844×390、遮擋、文字清楚及換段偏好；跨站時至少測直接網址與回焦同步。比對此前的計時、Pacer、路線、音訊、轉場功能。區分自動測試、瀏覽器畫面與手機實機；不得宣稱未驗證的效果。使用者先確認試作再推廣至其他段時，只改指定位址，更新賽事交接紀錄。
