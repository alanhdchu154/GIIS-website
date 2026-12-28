# Role QA 本機隔離測試 Seed（角色 2～5）

本文件說明如何在 **本機隔離 PostgreSQL 資料庫** 建立、重置與驗證 GIIS 角色 2～5（Student、Parent、Teacher、Admin）的 E2E 測試帳號與關聯資料。

> **嚴格限制**：此腳本僅供本機隔離測試資料庫使用，內建嚴格 Fail-Closed Prod Guard，絕不可連線或寫入任何正式／預發／雲端資料庫。

---

## 1. 四組測試帳號與權限模型（以 `origin/main` 實際 Schema 為準）

| 角色 | 測試帳號 Email | DB 模型 / Role | 核心測試資料與權限 |
| --- | --- | --- | --- |
| **Role 2 — Student** | `test-student@roleqa.local` | `Student` (`QA-999`) + `StudentAccount` (`isActive=true`, `softLocked=false`, `paidThroughDate=2027-12-31`) | 已註冊 2 門已發佈課程：**Algebra I**（14 單元、71 隨堂測驗題、35 期中/期末考題）與 **Biology**（14 單元、66 隨堂測驗題、35 期中/期末考題）。含可讀寫進度（`ModuleProgress`）、測驗紀錄（`ModuleQuizAttempt`）、已批改與待批改作業（`AssignmentSubmission`），且不會被 `blockIfSoftLocked` 擋住。 |
| **Role 3 — Parent** | `test-parent@roleqa.local` | `ParentAccount`（關聯 `QA-999`） | 透過 `GET /api/parent/me` 與 `GET /api/parent/transcript` 可讀取：**學分（6.5 credits）與 GPA**（2 學期 7 筆 `CourseRow`）、**週報摘要（`weeklyInsights`：近 7 天活躍天數、完成單元、測驗均分、作業數、學習時數）**、**顧問安全週報筆記（`StudentCareLog` `visibility=parent_safe`）**。另於隔離的 Self-Study schema（`SelfStudyOrder` / `SelfStudyProgress` / `MisconceptionStatsDaily`）補齊錯因地圖測試資料（見第 7 節說明）。 |
| **Role 4 — Teacher** | `test-teacher@roleqa.local` | `AdminUser` (`role: "academic_staff"`, `isActive: true`) | 具備課程作業讀取與批改權限（`assignments.read`、`assignments.grade`、`applications.read`、`students.read`），可操作 `GET /api/admin/assignments/pending` 與 `PATCH /api/admin/assignments/:id`；**沒有 Admin 系統設定權限**（存取 `/api/admin/staff`、`/api/admin/email-logs`、`/api/admin/weekly-report`、`/api/admin/self-study/metrics` 一律回傳 `403 Forbidden`）。 |
| **Role 5 — Admin** | `test-admin@roleqa.local` | `AdminUser` (`role: "owner"`, `isActive: true`) | 具備完整管理權限（`*`），可存取 `/api/admin/staff`、`/api/admin/assignments`、`/api/admin/email-logs`、`/api/admin/weekly-report` 等所有管理 API。 |

---

## 2. 帳密存放位置（安全規範）

- 密碼**不會**寫死在 repo 程式碼中，也不會印在終端機 stdout。
- 首次執行 `npm run seed:roleqa` 時，腳本會以 `crypto.randomBytes` 產生 4 組符合密碼強度（≥12 字元）的隨機密碼，並以 `0600` 權限寫入 **git-ignored** 檔案：
  - **預設路徑**：`server/.env.roleqa.local`
- 重跑 `npm run seed:roleqa` 或 `npm run seed:roleqa:reset` 時會**沿用** `server/.env.roleqa.local` 既有密碼，保持冪等且不會破壞既有測試設定；若需輪換密碼可加 `--rotate-passwords`。
- 亦可在執行前透過環境變數覆寫密碼（`ROLEQA_STUDENT_PASSWORD`、`ROLEQA_PARENT_PASSWORD`、`ROLEQA_TEACHER_PASSWORD`、`ROLEQA_ADMIN_PASSWORD`）。

---

## 3. Prod Guard 嚴格防護規則

由 `scripts/lib/roleqaGuard.cjs` 在建立任何資料庫連線**之前**執行，任一條件不符即立即 fail-closed 退出：

1. **必須明確開啟旗標**：`ROLEQA_SEED_ALLOW=1`（未設定、`0`、`true` 皆拒絕）。
2. **拒絕正式／預發 `NODE_ENV`**：`production`、`prod`、`staging`、`stage`（不分大小寫）一律拒絕。
3. **拒絕雲端／部署環境變數**：若偵測到 `AWS_EXECUTION_ENV`、`AWS_LAMBDA_FUNCTION_NAME`、`LIGHTSAIL`、`LIGHTSAIL_DEPLOYMENT`、`RENDER`、`FLY_APP_NAME`、`HEROKU_APP_NAME`、`VERCEL`、`NETLIFY`、`RAILWAY_ENVIRONMENT`、`KUBERNETES_SERVICE_HOST` 任一存在即拒絕。
4. **拒絕開啟正式金流**：`SELF_STUDY_SALES_ENABLED=1` 或 `STRIPE_SECRET_KEY` 以 `sk_live_` 開頭一律拒絕。
5. **拒絕非本機 DB Host**：`DATABASE_URL` 必須為 `postgres://` 或 `postgresql://`，且 host 嚴格限定 `localhost`、`127.0.0.1`、`::1` 或 `[::1]`（拒絕任何 RDS / Lightsail / Neon / Supabase / 遠端 IP）。
6. **拒絕 Managed TLS 參數與正式庫名稱**：拒絕 `sslmode=require|verify-ca|verify-full`，且拒絕資料庫名稱含 `prod`、`production`、`live`、`staging`、`stage`、`master`、`main` 等字樣。
7. **不自動讀取 `server/.env`**：避免誤吃到開發者本機 `server/.env` 內可能存在的正式 DB 連線字串。

單元測試位於 `server/scripts/roleqaGuard.test.js`（`cd server && npm test`）。

---

## 4. 建立本機隔離 DB 與執行 Seed / Reset 指令

### 方式 A：使用本機 Homebrew PostgreSQL（推薦）

```bash
# 1. 建立獨立的隔離資料庫（不影響既有 giis_transcript）
createdb giis_roleqa_local

# 2. 推送 Prisma schema 到隔離庫
cd server
DATABASE_URL="postgresql://$(whoami)@localhost:5432/giis_roleqa_local?schema=public" npx prisma db push
cd ..

# 3. 執行冪等 Seed（首次會產生 server/.env.roleqa.local）
ROLEQA_SEED_ALLOW=1 \
SELF_STUDY_SALES_ENABLED=0 \
DATABASE_URL="postgresql://$(whoami)@localhost:5432/giis_roleqa_local?schema=public" \
npm run seed:roleqa
```

### 方式 B：使用 Docker Compose（本機 Postgres 16 容器）

```bash
docker compose up -d
# 若需獨立於預設 giis_transcript，可在容器內建立 giis_roleqa_local：
docker compose exec db createdb -U giis giis_roleqa_local

cd server
DATABASE_URL="postgresql://giis:giis_dev@localhost:5432/giis_roleqa_local?schema=public" npx prisma db push
cd ..

ROLEQA_SEED_ALLOW=1 \
SELF_STUDY_SALES_ENABLED=0 \
DATABASE_URL="postgresql://giis:giis_dev@localhost:5432/giis_roleqa_local?schema=public" \
npm run seed:roleqa
```

### 冪等重跑與重置指令

```bash
# 冪等重跑（不重複建立帳號、課程、進度、作業或成績列）
ROLEQA_SEED_ALLOW=1 DATABASE_URL="postgresql://$(whoami)@localhost:5432/giis_roleqa_local?schema=public" npm run seed:roleqa

# 完整重置 Role QA 測試資料（只刪 Role QA 測試紀錄並重建）
ROLEQA_SEED_ALLOW=1 DATABASE_URL="postgresql://$(whoami)@localhost:5432/giis_roleqa_local?schema=public" npm run seed:roleqa:reset

# 僅清除 Role QA 測試紀錄（不重建）
ROLEQA_SEED_ALLOW=1 DATABASE_URL="postgresql://$(whoami)@localhost:5432/giis_roleqa_local?schema=public" node scripts/seed-roleqa-local.cjs --clean-only

# 輪換 4 組隨機密碼並更新 server/.env.roleqa.local
ROLEQA_SEED_ALLOW=1 DATABASE_URL="postgresql://$(whoami)@localhost:5432/giis_roleqa_local?schema=public" node scripts/seed-roleqa-local.cjs --rotate-passwords
```

---

## 5. 本機啟動 URL 與 Port

| 服務 | 本機 URL / Port | 啟動方式 |
| --- | --- | --- |
| **Backend API** | `http://localhost:4000`（預設 `PORT=4000`） | `cd server && DATABASE_URL="postgresql://$(whoami)@localhost:5432/giis_roleqa_local?schema=public" JWT_SECRET="local-roleqa-dev-secret-change-me" CORS_ORIGIN="http://localhost:3000" SELF_STUDY_SALES_ENABLED=0 npm run dev` |
| **Frontend (CRA)** | `http://localhost:3000`（`.env.development` 預設指向 `REACT_APP_API_URL=http://localhost:4000`） | `npm start` |

### 四角色登入頁面與驗證路徑

- **Student**：`http://localhost:3000/login` → 登入後進入 `/learn`（可檢視並讀寫 `/learn/algebra-i`、`/learn/biology` 進度、隨堂測驗、作業提交）
- **Parent**：`http://localhost:3000/parent/login` → 登入後進入 `/parent/dashboard`（學分、GPA、週報、作業狀態、顧問筆記）與 `/parent/transcript`
- **Teacher**：`http://localhost:3000/admin/login` → 登入後進入 `/admin/assignments` 批改待批改作業；訪問 `/admin/staff` 或呼叫 `GET /api/admin/staff` 應回傳 `403`
- **Admin**：`http://localhost:3000/admin/login` → 登入後進入 `/admin`、`/admin/staff`、`/admin/assignments`、`/admin/email-logs` 等完整管理頁面

---

## 6. 快速 API 權限冒煙檢查

以 `server/.env.roleqa.local` 帳密登入後可快速驗證：

- Student：`POST /api/auth/login` → `GET /api/enrollments`（200，2 門課）→ `POST /api/enrollments/algebra-i/module/3/progress`（200，可寫入進度）
- Parent：`POST /api/parent/login` → `GET /api/parent/me`（200，含 `stats.creditsEarned=6.5`、`stats.gpa`、`weeklyInsights`、`advisorNotes`）→ `GET /api/parent/transcript`（200）
- Teacher：`POST /api/auth/login` → `GET /api/admin/assignments/pending`（200，2 筆待批改作業）→ `GET /api/admin/staff`（**403**）→ `GET /api/admin/email-logs`（**403**）
- Admin：`POST /api/auth/login` → `GET /api/admin/staff`（200）→ `GET /api/admin/assignments/pending`（200）→ `GET /api/admin/email-logs`（200）

---

## 7. 已知 Schema 邊界與限制

- **錯因地圖（Misconception Map）**：在目前 `origin/main` 中，主校 Parent Portal（`GET /api/parent/me`）提供學分、GPA、`weeklyInsights` 週報統計與顧問筆記，尚未直接內嵌錯因地圖欄位；錯因地圖資料層位於獨立的 Self-Study 子系統（`SelfStudyOrder` / `SelfStudyProgress` / `MisconceptionStatsDaily`）。本 seed 腳本已同步於隔離庫建立對應的 Self-Study 錯因測試紀錄（`id=roleqa-order-algebra-i` 與 `roleqa-alg-lin-*` 統計列，且維持 `SELF_STUDY_SALES_ENABLED=0`），待主校 Parent Portal 串接錯因地圖 API 後即可直接沿用。
- **Node 版本**：根目錄 `package.json` 宣告 `"engines": { "node": ">=20 <21" }`，本機執行前端 build / test 建議使用 Node 20（如 `nvm use 20`）。
