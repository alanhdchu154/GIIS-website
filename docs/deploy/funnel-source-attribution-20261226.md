# 自學試做漏斗精準歸因部署說明（2026-12-26）

本文件說明 `feat/funnel-source-attribution` 分支的部署差異、前後端部署順序、Lightsail 部署／回滾步驟與部署後驗證方式。

## 1. 改動摘要與檔案清單

### 後端（Lightsail API）
- `server/src/routes/public-self-study-funnel.js`：`ALLOWED_SOURCES` 白名單新增 5 個來源：`yt`、`yt-shorts`、`microwave`、`pizza`、`percent`。維持零個資（僅收 `event`、`lang`、`source`，不存 IP／UA／cookie／作答內容）。
- `server/src/routes/public-self-study-funnel.test.js`：補齊 5 個新來源皆回 `204`、未知來源（如 `tiktok`、`yt_shorts`）回 `400`、額外欄位回 `400` 之單元測試。

### 前端（Netlify 靜態站）
- `public/try/algebra/index.html`
- `public/try/microwave-sparks/index.html`
- `public/try/pizza-area/index.html`
- `public/try/percent-trap/index.html`
  以上 4 個 `/try/` 試做頁同步擴充 client 端 `ALLOWED_SOURCES` 白名單，維持既有 `?src=` 讀取邏輯（缺省為 `direct`，未知值映成 `other`）。
- `src/seo/tryAlgebraMisconception.test.js`
- `src/seo/tryMicrowaveSparks.test.js`
- `src/seo/tryPizzaPercent.test.js`
  補齊／更新新來源歸因與未知來源回退 `other` 的測試斷言。

### YouTube 工具收斂（自 `fix/youtube-algebra-description-links-20261225` 合入）
- `tools/youtube-upload/upload_lesson.py`（原 commit `cec7314d`）：已使用 `https://genesisideas.school/try/algebra/?src=yt`。
- `tools/youtube-upload/update_video_metadata.py`（原 commit `cec7314d`）：已使用 `https://genesisideas.school/try/algebra/?src=yt`，預設 `--dry-run`。
- `tools/youtube-upload/_descriptions/school-intro.txt`（原 commit `51a72def`）：網域統一改為 `genesisideas.school`。

## 2. 資料庫與環境變數影響

- **無 DB migration**：`server/prisma/schema.prisma` 中 `SelfStudyFunnelDaily.source` 欄位原本即為 `String`（非 Prisma enum），複合主鍵為 `@@id([day, event, lang, source])`。本次不修改 schema、不執行 `db:push`／`db:migrate:deploy`／`db:seed`。
- **環境變數無變動**：維持 `SELF_STUDY_SALES_ENABLED=0`，不變更任何既有 env。

## 3. 部署順序（必讀）

**必須先部署 Lightsail 後端，再部署 Netlify 前端。**

原因：
- 舊版後端 `ALLOWED_SOURCES` 不包含 `yt`、`yt-shorts`、`microwave`、`pizza`、`percent`。
- 若前端先上線，使用者從 YouTube（`?src=yt`／`?src=yt-shorts`）或短題試做頁導流（`?src=microwave`／`?src=pizza`／`?src=percent`）進入時，瀏覽器 beacon 會直接送出新 `source` 值，舊版後端將回傳 `400 Invalid source`，導致該筆歸因事件遺失。
- 若後端先上線，舊版前端仍只送舊白名單值與 `other`，完全相容；待後端確認回 `204` 後再發布前端即可無縫銜接。

## 4. Lightsail 後端部署步驟（參考既有 Runbook，僅供上線時執行）

參考 `docs/production-payment-deploy-runbook.md`、`docs/admissions-intake-deploy-runbook.md` 與 `docs/production-api-proxy-repair.md`：

1. 登入 Lightsail 主機，進入正式 API repo 目錄，先記下目前 commit SHA（供回滾用）：
   ```bash
   git rev-parse HEAD
   git status -sb
   ```
2. 拉取已審核合併的 `main` 分支（切勿執行 `db:seed` 或不必要的 schema 操作）：
   ```bash
   git pull --ff-only origin main
   ```
3. 若 `server/package-lock.json` 有變動才需重裝依賴（本改動未改依賴，可視需要跳過或執行 `npm ci`）：
   ```bash
   cd server
   npm ci
   ```
4. 重新啟動既有 PM2 服務並檢視日誌（不可另開第二個進程佔用同一 port）：
   ```bash
   pm2 restart giis-api
   pm2 logs giis-api --lines 80
   ```
   （若主機上服務名稱為 `giis-transcript-api`，請依 `pm2 list` 實際名稱重啟。）
5. 確認健康檢查正常後，再讓 Netlify 發布前端（GitHub `main` 推送自動觸發 Netlify 部署；詳見 `docs/netlify-frontend-deploy-repair.md`）。

## 5. 回滾方式

### 後端回滾（Lightsail）
若部署後出現異常，切回步驟 1 記錄的前一個 commit SHA 並重啟 PM2（因無 DB migration，無須回滾資料表）：
```bash
git checkout <PREVIOUS_COMMIT_SHA>
pm2 restart giis-api
pm2 logs giis-api --lines 80
```
（若已將前端一併上線，請**先回滾 Netlify 前端，再回滾 Lightsail 後端**，避免前端送新來源打到舊後端。）

### 前端回滾（Netlify）
於 Netlify Dashboard 選擇上一個已驗證的 production deploy 執行 **Publish deploy**（rollback），再用 `npm run audit:frontend-deploy -- --base-url https://genesisideas.school` 確認。

## 6. 部署後驗證（curl 範例，僅供正式站上線後執行）

> 注意：以下範例為文件參考，切勿於未部署或未授權狀態下對正式站執行。

1. 健康檢查：
   ```bash
   curl -fsS https://api.genesisideas.school/health
   ```
2. 驗證新來源 `yt` 回傳 `204`（注意：實際送出會對當日該來源計數 +1）：
   ```bash
   curl -i -X POST https://api.genesisideas.school/api/public/self-study-funnel \
     -H 'Content-Type: application/json' \
     -d '{"event":"page_view","lang":"en","source":"yt"}'
   # 預期：HTTP/2 204
   ```
3. 驗證未知來源仍回傳 `400`（不寫入資料庫）：
   ```bash
   curl -i -X POST https://api.genesisideas.school/api/public/self-study-funnel \
     -H 'Content-Type: application/json' \
     -d '{"event":"page_view","lang":"en","source":"unknown-source"}'
   # 預期：HTTP/2 400 {"error":"Invalid source"}
   ```
4. 驗證額外／個資欄位仍回傳 `400`（不寫入資料庫）：
   ```bash
   curl -i -X POST https://api.genesisideas.school/api/public/self-study-funnel \
     -H 'Content-Type: application/json' \
     -d '{"event":"page_view","lang":"en","source":"yt","email":"test@example.com"}'
   # 預期：HTTP/2 400 {"error":"Unexpected fields in funnel payload"}
   ```
5. 驗證前端部署版本同步：
   ```bash
   npm run audit:frontend-deploy -- --base-url https://genesisideas.school
   ```
6. 在 Lightsail 上用既有唯讀報表腳本檢視來源分組：
   ```bash
   cd server
   npm run report:self-study-funnel -- --days=7
   ```
