# CivicKural — Complete Technical Reference & Architecture Guide

> **Document Scope:** Ground-truth technical documentation reflecting the **current** implementation across `frontend/CivicKuralApp/`, `backend/`, and `ml_project/` as directly inspected in the repository. Where design concepts, legacy artifacts, or stale metadata diverge from live runtime behavior, those gaps are explicitly identified.

---

## 1. System Architecture & Tech Stack

CivicKural is a three-tier civic grievance redressal platform consisting of a bilingual offline-capable React/TypeScript web application, a Node.js/Express + MongoDB REST API backend with cron-driven escalation and notification workflows, and Python ML inference/training pipelines for 3-class grievance text classification and Chicago 311–based SLA resolution-time forecasting.

### 1.1 Architecture Overview

```mermaid
flowchart LR
    subgraph Client ["Frontend (frontend/CivicKuralApp - React 19 + Vite 6)"]
        UI["Pages & Role Portals<br/>(Citizen / Staff / Tier-2 / Admin)"]
        I18N["Bilingual i18n Context<br/>en.json | ta.json (civickural_lang)"]
        MEDIA["Multimodal Capture<br/>AudioRecorder (en-US / ta-IN)<br/>useGeolocation + Nominatim<br/>Photo FileReader"]
        OFFLINE["OfflineStorageService<br/>Native IndexedDB (CivicKuralOfflineDB)<br/>+ localStorage Backup Queue"]
        BELL["NotificationBell (30s Poll)"]
    end

    subgraph Backend ["Backend (backend/src/server.js - Node/Express 4)"]
        AUTH["/api/auth<br/>JWT + bcryptjs + RBAC"]
        REP["/api/reports<br/>upload.js (multer -> exifr -> sharp WebP)<br/>ReportService + AiCategorizationService<br/>TrustScoreService + aiPipeline<br/>SlaEngineService"]
        STAFF["/api/staff<br/>Assignment, Status, Comments, Dashboard"]
        NOTIF["/api/notifications<br/>NotificationService (+ optional nodemailer)"]
        CRON["EscalationCronService<br/>node-cron (*/5 * * * *)<br/>L0 -> L1 -> L2"]
    end

    subgraph Storage ["Database & Local Artifacts"]
        MONGO[("MongoDB (Mongoose 8)<br/>users | reports (2dsphere) | notifications")]
        UPLOADS["backend/uploads/*.webp"]
    end

    subgraph ML ["Python ML Pipelines (ml_project/)"]
        NLP["classify_grievance.py<br/>distilbert_civic_classifier (3 classes)<br/>label_mapping.json"]
        SLA["predict.py<br/>civic_resolution_model.pkl (XGBoost)<br/>historical_reference_stats.json"]
        TRAIN["Offline Batch Pipelines<br/>data_processing.py -> feature_engineering.py -> train.py<br/>build_text_dataset.py -> train_classifier.py"]
    end

    UI --> I18N
    UI --> MEDIA
    UI --> BELL
    MEDIA -->|"Offline / Network Error"| OFFLINE
    OFFLINE -->|"Auto-sync on 'online' or getIssues()"| REP
    UI -->|"JSON / FormData (JWT)"| AUTH
    UI -->|"JSON / FormData (JWT)"| REP
    UI -->|"JSON (JWT)"| STAFF
    BELL -->|"GET/PUT (JWT)"| NOTIF

    AUTH --> MONGO
    REP --> MONGO
    REP --> UPLOADS
    STAFF --> MONGO
    STAFF --> NOTIF
    NOTIF --> MONGO
    CRON --> MONGO
    CRON --> NOTIF

    REP -.->|"execFileSync('python', classify_grievance.py)"| NLP
    REP -.->|"execFileSync('python', predict.py)<br/>Fallback: sla_model_weights.json"| SLA
    TRAIN --> NLP
    TRAIN --> SLA
```

### 1.2 Tech Stack Breakdown

#### Frontend (`frontend/CivicKuralApp/`)
- **Core Framework:** React `19.0.0`, React DOM `19.0.0`, TypeScript `5.8.3`, Vite `6.1.0` (`@vitejs/plugin-react` `4.3.4`), `react-router-dom` `7.1.5`.
- **PDF Reporting:** `jspdf` `4.2.1` + `jspdf-autotable` `5.0.8` (used in `src/pages/admin/AdminIssuesPage.tsx` for administrative exports).
- **Offline-First Storage (`src/services/offlineStorage.ts`):**
  - Uses **native browser `window.indexedDB` directly** (`DB_NAME = 'CivicKuralOfflineDB'`, `DB_VERSION = 1`, `STORE_NAME = 'offline_reports'`, `keyPath: 'id'`) paired with a mirrored `localStorage` fallback queue (`STORAGE_KEY = 'civickural_offline_reports_v1'`). *(Note: Dexie.js is **not** installed or used.)*
  - Synchronizes automatically on the browser `window` `'online'` event, whenever `apiService.getIssues()` is called online, or manually via the **Sync Now** button in `<OfflineSyncBanner />` (`src/components/OfflineSyncBanner.tsx`), which listens for `'civickural-offline-update'` custom events.
- **Multimodal Capture & Geolocation:**
  - `src/components/AudioRecorder.tsx`: Records audio (`audio/webm` encoded to Base64 data URL) via `MediaRecorder` and runs live browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`, `continuous = true`, `interimResults = true`) switching `recognition.lang` dynamically between `'en-US'` and `'ta-IN'` based on the active UI language.
  - `src/hooks/useGeolocation.ts`: Captures browser GPS (`enableHighAccuracy: true`, `timeout: 10000`, `maximumAge: 0`) and reverse-geocodes via OpenStreetMap Nominatim (`https://nominatim.openstreetmap.org/reverse?format=json`) with `Accept-Language` set to `'ta,en'` or `'en'`.
  - `src/pages/ReportIssuePage.tsx`: Captures photo previews via `FileReader.readAsDataURL`, GPS coordinates, and audio recordings/transcripts.
- **Bilingual Internationalization (`src/i18n/`):**
  - Custom strictly typed React Context + `useTranslation()` hook (`src/i18n/index.tsx`) with local Vite-bundled JSON dictionaries `src/i18n/en.json` and `src/i18n/ta.json` (providing compile-time `TranslationKey` type checking, `{{token}}` interpolation, and helpers `tCategory`, `tPriority`, `tStatus`, `tRole`). Works 100% offline.
  - Persists active language in `localStorage` (`civickural_lang`) and updates `document.documentElement.lang` (`"en"` or `"ta"`).
  - Accessible via `<LanguageToggle />` (`src/components/LanguageToggle.tsx`) rendered both in the persistent `<HeaderNavigation />` (`src/App.tsx` — `'navbar'` & `'compact'` variants) and directly on `<LandingPage />` (`'hero'` variant).
- **In-App Notifications (`src/components/NotificationBell.tsx`):**
  - Polls `GET /api/notifications` every `30000` ms when a user is signed in, renders an unread badge counter (`99+` cap), supports **Mark all read** (`PUT /api/notifications/read-all`), marks individual notifications read on click (`PUT /api/notifications/:id/read`), and navigates to `/issues/:reportId`.
- **Active Frontend Routes (`src/App.tsx`):**
  - Public: `/` (`LandingPage`), `/login` (`LoginScreen`), `/issues` (`CommunityIssuesPage`)
  - Protected Citizen/Shared: `/dashboard` (`UserDashboardPage` — `citizen`, `admin`, `moderator`), `/report` (`ReportIssuePage` — `citizen`, `admin`, `moderator`), `/profile` (`ProfilePage` — all 4 roles), `/issues/:id` (`IssueDetailPage` — all 4 roles)
  - Protected Admin/Moderator: `/admin` (`AdminDashboardPage`), `/admin/issues` (`AdminIssuesPage`), `/admin/users` (`AdminUsersPage`)
  - Protected Staff/Admin: `/staff` (`StaffTasksPage`), `/staff/escalations` (`EscalationsDashboard`)

#### Backend (`backend/`)
- **Runtime & Framework:** Node.js (`>=18.0.0`), Express `4.18.2`, MongoDB via Mongoose `8.0.3`.
- **Middleware & Security:** `helmet` (`crossOriginResourcePolicy: false`), `cors`, `compression`, `express-rate-limit` (default `100` requests / `15` min), `express.json`/`urlencoded` (`10mb` limit), `express-validator` `7.0.1`, `bcryptjs` `2.4.3`, `jsonwebtoken` `9.0.2`, `winston` `3.11.0`. *(Note: `swagger-jsdoc` and `swagger-ui-express` exist in `backend/package.json` dependencies, but no Swagger route is currently mounted in `backend/src/server.js`.)*
- **File Upload & Forensic Pipeline (`src/middleware/upload.js`):**
  - `multer` (`memoryStorage`, max `5` files, `5 MB` default per file, `image/jpeg`, `image/jpg`, `image/png`, `image/gif`).
  - `extractImageExif(buffer)` using `exifr` `7.1.3` **before** `sharp` `0.33.1` resizes images (`max 1200x900`, `fit: 'inside'`, `withoutEnlargement: true`), strips metadata during `.webp({ quality: 80 })` conversion, writes to `backend/uploads/<uuid>.webp`, and serves statically under `/api/uploads`.
- **Scheduling & Notifications:** `node-cron` `4.6.0` runs `EscalationCronService.checkForBreaches()` every 5 minutes (`'*/5 * * * *'`); `NotificationService` persists MongoDB `Notification` records and optionally dispatches email via `nodemailer` `6.9.7` when `EMAIL_USER`+`EMAIL_PASS` or `SMTP_HOST` are configured.
- **Local MongoDB Bootstrap (`scripts/start-local-mongo.js`):** If `MONGODB_URI` targets `127.0.0.1` or `localhost` and port `27017` is free, `src/config/database.js` automatically starts a persistent `mongodb-memory-server` WiredTiger instance backed by `backend/data/db/`.
- **Test & Utility Tooling:** Jest `29.7.0`, `mongodb-memory-server` `11.3.0`, `supertest` `6.3.3`, ESLint `8.55.0`. Auxiliary scripts in `backend/scripts/` include `seed.js`, `start-local-mongo.js`, `fix_categories.js`, `migrate_slas.js`, `test_sla_engine.js`, and `update_madhu.js`.

#### Python ML Services & Pipelines (`ml_project/`)
- **Training & Feature Dependencies (`ml_project/requirements.txt`):** `pandas`, `numpy`, `scikit-learn`, `xgboost`, `pyarrow`, `matplotlib`, `seaborn`, `joblib`. *(Text classification scripts `train_classifier.py` and `classify_grievance.py` additionally require `torch` and `transformers`.)*
- **Node-to-Python Bridge:** Rather than running a persistent Python HTTP microservice, Node.js spawns Python synchronously via `child_process.execFileSync('python', ...)` in two places:
  1. `AiCategorizationService.classifyIssue()` -> `ml_project/src/classify_grievance.py`
  2. `slaEngineService.js` -> `ml_project/src/predict.py` (with `SLA_ML_TIMEOUT_MS` default `15000` ms and fallback to `sla_model_weights.json`)

### 1.3 Repository Directory Tree

```text
CivicKural/
├── package.json                          # Root scripts delegating to backend/
├── railway.toml                          # Railway Nixpacks deploy config (cd backend && npm start)
├── sla_model_weights.json                # Legacy fallback category SLA weights
├── shared/types.ts                       # Shared TS interfaces (contains legacy category union)
├── frontend/CivicKuralApp/
│   ├── package.json                      # React 19, Vite 6, TypeScript 5.8, jsPDF
│   ├── vite.config.ts                    # Vite dev server port 5173
│   └── src/
│       ├── App.tsx                       # Router, HeaderNavigation, NotificationBell, I18nProvider
│       ├── i18n/                         # en.json, ta.json, React Context + useTranslation()
│       ├── hooks/useGeolocation.ts       # Browser GPS + Nominatim reverse geocoding (en/ta)
│       ├── services/
│       │   ├── api.ts                    # REST client, JWT localStorage, DTO normalization
│       │   └── offlineStorage.ts         # Native IndexedDB (CivicKuralOfflineDB) + localStorage sync
│       ├── utils/slaTimeUtils.ts         # Localized live SLA countdown / overdue formatting
│       ├── components/                   # AudioRecorder, NotificationBell, LanguageToggle, MapView,
│       │                                 # AnalyticsCharts, OfflineSyncBanner, IssueCard, Badges, ProtectedRoute
│       ├── pages/                        # LandingPage, CommunityIssuesPage, UserDashboardPage,
│       │   │                             # ReportIssuePage, IssueDetailPage, ProfilePage, StaffTasksPage
│       │   ├── admin/                    # AdminDashboardPage, AdminIssuesPage, AdminUsersPage
│       │   └── staff/                    # EscalationsDashboard
│       └── screens/                      # LoginScreen (active); MyIssuesScreen & ReportIssueScreen (unused legacy)
├── backend/
│   ├── package.json                      # Express, Mongoose, exifr, sharp, nodemailer, node-cron, Jest
│   ├── .env / .env.example
│   ├── pom.xml & src/main/java/...       # Inactive legacy Spring Boot 3.2.3 scaffold (unused at runtime)
│   ├── scripts/                          # seed.js, start-local-mongo.js, migrate_slas.js, fix_categories.js, etc.
│   ├── tests/
│   │   ├── slaAndEscalation.test.js      # Jest + mongodb-memory-server SLA & L0->L1->L2 tests
│   │   ├── notificationsAndTrust.test.js # Jest + mongodb-memory-server notifications, EXIF, TrustScore tests
│   │   └── testHybridClassifier.js       # Node mock script testing AiCategorizationService.classifyIssue
│   └── src/
│       ├── server.js                     # Express app, middleware, routes, cron startup
│       ├── config/                       # database.js, logger.js (Winston)
│       ├── middleware/                   # auth.js, error.js, upload.js (multer + exifr + sharp)
│       ├── models/                       # User.js, Report.js, Notification.js
│       ├── routes/                       # auth.js, reports.js, staff.js, notifications.js
│       ├── controllers/                  # authController.js, reportController.js, staffController.js, notificationController.js
│       └── services/                     # ReportService.js, AiCategorizationService.js, aiPipeline.js,
│                                         # TrustScoreService.js, slaEngineService.js, escalationCron.js, notificationService.js
└── ml_project/
    ├── README.md                         # Historical note (references prior Random Forest baseline)
    ├── requirements.txt
    ├── data/processed/                   # cleaned_311.parquet, features_311.parquet
    ├── models/
    │   ├── civic_resolution_model.pkl    # Current trained XGBoost SLA forecasting pipeline
    │   ├── feature_columns.json          # 25 numeric + 1 categorical schema
    │   ├── historical_reference_stats.json # Cached latest cat/ward stats for fast predict.py lookup
    │   ├── label_mapping.json            # 3-class DistilBERT label IDs
    │   └── distilbert_civic_classifier/  # Fine-tuned PyTorch Safetensors model + tokenizer
    ├── reports/                          # target_analysis.csv, model_comparison.csv, feature_importance.csv,
    │                                     # classification_dataset.csv, class_distribution.csv, figures/01-04.png
    └── src/                              # data_processing.py, feature_engineering.py, train.py, predict.py,
                                          # build_text_dataset.py, train_classifier.py, classify_grievance.py, etc.
```

---

## 2. End-to-End Data Flow, Notifications & Lifecycle

### 2.1 Grievance Capture, Offline Sync & Ingestion Lifecycle

1. **Multimodal Client Capture (`ReportIssuePage.tsx`):**
   - Citizens authenticate and open `/report`. `useGeolocation` obtains GPS coordinates and localized Nominatim address (or user saves a manual address defaulting coordinates to `41.8781, -87.6298` if unset).
   - `AudioRecorder` captures an `audio/webm` voice note (Base64 data URL) and appends live `SpeechRecognition` (`en-US` or `ta-IN`) transcript text; if `audioBlob` is present, `[🎤 Voice Note Attached]` is appended to `description`.
   - A client-side helper (`detectCategoryFromText`) pre-computes an `IssueCategory` enum from title/description keywords.

2. **Offline Queuing & Synchronization (`offlineStorage.ts`):**
   - If `!navigator.onLine` (or `apiService.createIssue()` throws a network error), the payload is written to IndexedDB (`CivicKuralOfflineDB` -> `offline_reports`) and mirrored to `localStorage` (`civickural_offline_reports_v1`).
   - When connectivity returns (`'online'` event), `OfflineStorageService.syncOfflineReports()` iterates through deduplicated queue entries, calls `apiService.createIssue()`, removes synced entries, and dispatches `'civickural-offline-update'` to update `<OfflineSyncBanner />`.

   > [!IMPORTANT]
   > **Implementation Gap (Web JSON Upload vs. Multipart Photo Pipeline):** `apiService.createIssue()` (`src/services/api.ts`) currently sends an `application/json` `POST /api/reports` payload containing `title`, `description`, `category`, `priority`, `longitude`, `latitude`, and `address` — **omitting the photo file binary (`FormData`) and `photoUrl` from the backend request** (only attaching `photoUrl` to the returned client object in memory). Consequently, while the backend `POST /api/reports` route runs `upload` (`multer`) + `processImages` (`exifr` + `sharp`) when multipart `photos` are uploaded (e.g., via API/cURL/mobile clients), browser web submissions from `ReportIssuePage.tsx` currently execute without `req.processedFiles`, so `photoExif` evaluates to `null` (`NO_PHOTO_ATTACHED`). By contrast, staff proof upload (`apiService.submitResolutionProof`) **does** send `multipart/form-data` with field `'photos'`.

3. **Backend Photo & EXIF Processing (`middleware/upload.js`):**
   - For multipart requests containing `photos` (up to 5 images), `extractImageExif(file.buffer)` parses TIFF, IFD0, EXIF, and GPS tags via `exifr` **prior** to `sharp` image transformation.
   - Extracted fields: `hasExifData`, `extractionSource` (`'exifr'` | `'none'`), `cameraModel` (`Make` + `Model`), `exifTimestamp` (`DateTimeOriginal || CreateDate || ModifyDate`), `exifLat`, `exifLng`, and `software`.
   - `sharp` resizes to max `1200x900`, converts to `.webp` (`quality: 80`), strips EXIF headers, writes to `backend/uploads/<uuid>.webp`, and attaches metadata + `.exif` to `req.processedFiles`.

4. **Hybrid Categorization (`reportController.js` -> `AiCategorizationService.classifyIssue`):**
   - Runs if `req.body.category` is omitted: first evaluates weighted keyword dictionaries in strict priority order (`CORRUPTION_ABUSE` -> `ADMINISTRATIVE` -> `POLICY_SYSTEMIC`, threshold score `>= 2`).
   - Otherwise calls `python ml_project/src/classify_grievance.py "<text>"` via `execFileSync` (DistilBERT 3-class classifier). *(See Section 4.1 for a live `categoryMapping` bug in `AiCategorizationService.js` when Python returns `INFRASTRUCTURE_SAFETY` or `SANITATION_HYGIENE` directly.)*

5. **Geospatial Cluster Merging (`ReportService.processReportSubmission`):**
   - Queries MongoDB `$near` within **$50\text{ meters}$**, same `category`, created in the last **72 hours**, and status not in `['Resolved', 'Closed', 'Rejected']`.
   - If a match exists from a **different** `citizenId`:
     - Increments `multiCitizenConfirmations` and `upvotes` by `1`, appends reporter to `secondaryReporters`.
     - Boosts `trustScore` by `+0.07` on the first merge (`multiCitizenConfirmations === 0`) or `+0.06` on subsequent merges, capped at `1.0`.
     - Recomputes `priorityScore` via `aiPipeline.calculatePriorityScore()` and updates `priority` (if `!sla.isBreached`).
     - Appends `'Multi-Citizen Confirmation Merged'` to `interactionHistory` and calls `SlaEngineService.recalculateSla()`. Returns `{ isMerged: true, primaryReportId, newTrustScore, report }`.

6. **Trust Scoring, AI Enrichment & Semantic Duplicate Detection (`ReportService` + `TrustScoreService` + `aiPipeline`):**
   - Calls `TrustScoreService.calculateBaseTrustScore()`, querying citizen historical counts (`totalCount`, `rejectedCount`) from MongoDB and computing the 4-pillar score (`0–100` and normalized `0.0–1.0` decimal) using real `photoExif` (without fabricating fake timestamps/GPS) and isolated `mock*` flags.
   - Saves `trustScore`, `trustTier`, `trustPillarBreakdown`, `isSuspiciousImage`, and `imageAuthenticity`.
   - If `trustTier === 'LOW_TRUST_SPAM'` (`trustScore < 50`), sets `reportData.status = 'Rejected'`.
   - Fetches nearby reports within **$200\text{ meters}$** (`Report.findNearby(..., 200).select('+vectorEmbedding')`, falling back to `Report.find().limit(20)` if geospatial fails).
   - Runs `aiPipeline.processReport()`: generates 3-tier hierarchy (`tier1`, `tier2`, `tier3`), 768-dim simulated embedding, `priorityScore`, and checks Cosine Similarity (`>= 0.85`). If a semantic duplicate is found, marks `isDuplicate = true`, links `masterTicketId`, increments `masterTicket.upvotes`, updates `masterTicket.priorityScore`, and triggers `SlaEngineService.recalculateSla(masterTicket)`.

7. **SLA Forecasting & Dynamic Recalculation (`SlaEngineService`):**
   - Calls `SlaEngineService.calculateSla(report)`: queries `ml_project/src/predict.py` for predicted resolution days (`days * 24.0` rounded to `0.1h`, fallback to `sla_model_weights.json * 8` or `24.0h`).
   - Applies modifiers: `-15%` (`* 0.85`) if `trustScore >= 80%`, additional `-10%` (`* 0.90`) if `upvotes > 5`, and optional priority multiplier (`Critical: 0.70`, `High: 0.85`, `Medium: 1.0`, `Low: 1.15`) during Admin overrides. Clamped to `>= 1.0h`.
   - Sets `sla.baseHours`, `sla.forecastedHours`, `sla.expectedResolutionDate = createdAt + forecastedHours`.
   - `SlaEngineService.recalculateSla()` updates `forecastedHours` and `expectedResolutionDate` on upvotes (`POST /api/reports/:id/upvote`), cluster merges, semantic duplicates, and Admin status/priority/department overrides (`PUT /api/reports/:id/status`), logging `'SLA Deadline Recalculated'` to `interactionHistory` and **locking** deadlines once `status` is `'Resolved'` or `'Closed'`.

8. **Multi-Tier SLA Breach & Escalation Workflow (`EscalationCronService`):**
   - Runs every 5 minutes (`'*/5 * * * *'`), querying non-terminal reports (`status` not in `['Resolved', 'Closed', 'Rejected']`) with `sla.expectedResolutionDate < now` and `sla.escalationLevel < 2`:
     - **Level 0 → Level 1 (Supervisor):** Sets `sla.isBreached = true`, `sla.breachedAt = sla.breachedAt || now`, `sla.escalationLevel = 1`, `priority = 'Critical'`, resolves `supervisorId` via a 5-step fallback chain (assigned staff's `supervisorId` → existing `report.supervisorId` → department-matched active `staffTier: 2` → any active `staffTier: 2` → active `admin`), logs `'Escalated to Supervisor (Level 1)'` once, and dispatches deduped `NotificationService.notifyEscalation(..., { level: 1 })`.
     - **Level 1 → Level 2 (Admin):** After grace period `SLA_ADMIN_ESCALATION_GRACE_HOURS` (default `4` hours beyond `breachedAt`), advances `sla.escalationLevel = 2`, ensures `priority = 'Critical'`, backfills `supervisorId` if missing, logs `'Escalated to Admin (Level 2)'` once, and dispatches deduped `NotificationService.notifyEscalation(..., { level: 2 })`.
   - Staff can also trigger manual escalation (`POST /api/reports/:id/escalate`), setting `escalationLevel >= 1` and notifying the supervisor (`MANUAL_ESCALATION`).

9. **Resolution Proof, Verification & Closure:**
   - **Submission (`POST /api/reports/:id/submit-proof`):** Assigned staff (or any active staff on unassigned tickets, auto-assigning them) uploads multipart photo proof (`photos`) + `notes`. Sets `status = 'Pending Verification'`, saves `resolutionProof`, and calls `NotificationService.notifyProofSubmitted()` (notifies `supervisorId` + all active `admin` users).
   - **Verification (`POST /api/reports/:id/verify-resolution`):** Either an `admin` or the originating citizen owner posts `{ status: 'Verified' | 'Rejected', comments }`. `'Verified'` sets `status = 'Resolved'`, `resolvedAt`, `actualResolutionDate`; `'Rejected'` returns status to `'In Progress'`. Calls `NotificationService.notifyResolutionVerified()`.
   - *(Note: There is **no** autonomous AI image-verification or AI admin-approval workflow implemented in the current backend — verification is strictly manual by Admin or reporting Citizen.)*

### 2.2 Notification Architecture & Deduplication (`NotificationService`)

- **Persistence (`backend/src/models/Notification.js`):** Stores `recipientId`, `reportId`, `reportCode`, `type` (`ASSIGNED`, `SLA_BREACH_L1`, `SLA_BREACH_L2`, `MANUAL_ESCALATION`, `PROOF_SUBMITTED`, `RESOLUTION_VERIFIED`, `RESOLUTION_REJECTED`), `title`, `message`, `escalationLevel`, `isRead`, `readAt`, `emailStatus` (`'skipped' | 'sent' | 'failed'`), and sparse unique `dedupeKey`.
- **Cron Alert Deduplication:** Cron breach alerts supply deterministic keys:
  - L1 staff: `esc:<report._id>:L1:staff:<staffId>`
  - L1 supervisor: `esc:<report._id>:L1:sup:<supId>`
  - L2 admin: `esc:<report._id>:L2:admin:<admin._id>`
  - L2 supervisor: `esc:<report._id>:L2:sup:<supId>`
  Pre-querying `Notification.findOne({ dedupeKey })` plus catching MongoDB duplicate-key `11000` guarantees repeated 5-minute cron ticks never generate duplicate alerts.
- **Email Transport:** Lazily configures a cached `nodemailer` transporter using `SMTP_HOST`/`SMTP_PORT`/`SMTP_SECURE` or `EMAIL_SERVICE` (default `'gmail'`) + `EMAIL_USER` + `EMAIL_PASS`. If credentials are absent, emails are safely bypassed with `emailStatus: 'skipped'`.

### 2.3 JWT Authentication & Role-Based Access Control (RBAC)

- **JWT Signing & Verification:** `authController.generateToken(id)` signs `{ id }` with `JWT_SECRET` (expires `JWT_EXPIRE || '7d'`). `middleware/auth.js` exports `protect` (verifies `Bearer` token, loads `User`, enforces `isActive`), `authorize(...roles)`, and `optionalAuth`.
- **Role Segregation:**
  - `GET /api/reports`: requires `req.user` (returns `401` if unauthenticated despite `optionalAuth` middleware on route). Citizens see only `citizenId: req.user.id`; Staff see `assignedStaffId: req.user.id` or unassigned `tier2: req.user.department`; Admins see all.
  - `GET /api/reports/nearby` & `GET /api/reports/community`: return anonymized feeds (`citizenId: 'Anonymous'`, address digits replaced by `XXX`, `coordinates: null`).
  - `GET /api/reports/escalations`: restricted to `admin` or `staff` with `staffTier === 2` (supervisors see subordinate/assigned escalations).

> [!WARNING]
> **Security & Auth Implementation Gaps in Current Code:**
> 1. `POST /api/auth/register` accepts a client-supplied `role` (`citizen`, `staff`, `admin`, `moderator`) without admin restriction.
> 2. `POST /api/auth/login` auto-seeds 3 demo accounts (`admin@civickural.gov.in`, `rajesh.mod@civickural.gov.in`, `citizen@example.com`) and accepts demo bypass passwords (`'CivicKural#2026!'`, `'password123'`, `'admin'`) against existing accounts (`authController.js` lines 95–134). Note also that auto-seeding the demo staff account passes `department: 'Sanitation Oversight'`, which is not in `User.department`'s Mongoose enum (`['public_works', 'sanitation', 'electrical', 'water', 'traffic', 'general']`).
> 3. `AdminUsersPage.tsx` `handleToggleRole()` mutates role state only in React memory; no backend user-role update API exists yet.
> 4. `GET /api/auth/users` is protected only by `protect` (any authenticated user can list users) rather than `authorize('admin')`.

---

## 3. Database Schemas & REST API Contracts

### 3.1 MongoDB / Mongoose Schemas

#### `User` (`backend/src/models/User.js`)
| Field | Type / Constraint | Notes / Default |
|---|---|---|
| `name` | `String` (`required`, `maxlength: 100`) | Trimmed |
| `email` | `String` (`required`, `unique`, regex `/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/`) | Lowercase, trimmed |
| `password` | `String` (`required`, `minlength: 6`, `select: false`) | Hashed via `bcryptjs` (`genSalt(12)`) in `pre('save')` |
| `role` | `String` (`enum: ['citizen', 'staff', 'admin', 'moderator']`) | Default `'citizen'` |
| `phone` | `String` (regex `/^[\+]?[1-9][\d]{0,15}$/`) | Optional |
| `address` | `{ street, city, state, postalCode, country }` | `country` default `'India'` |
| `permanentAddress` | `{ type: 'Point', coordinates: [Number], formattedAddress, wardNumber, pincode }` | GeoJSON `[lng, lat]` |
| `feedRadiusKm` | `Number` | Default `3` |
| `profileImage` | `String` | Default `null` |
| `isActive` | `Boolean` | Default `true` |
| `lastLogin` | `Date` | Default `null` |
| `department` | `String` (`enum: ['public_works', 'sanitation', 'electrical', 'water', 'traffic', 'general']`) | Required if `role === 'staff'` |
| `staffId` | `String` (`unique`, `sparse: true`) | Optional |
| `isEmailVerified`, `emailVerificationToken`, `emailVerificationExpires` | `Boolean`, `String`, `Date` | Email verification metadata |
| `supervisorId` | `ObjectId` (`ref: 'User'`) | Default `null` |
| `staffTier` | `Number` (`enum: [1, 2]`) | Default `1` (`1`: Field Staff, `2`: Supervisor) |

**Indexes on `User`:** `{ email: 1 }`, `{ role: 1 }`, `{ department: 1 }`, `{ "permanentAddress.coordinates": "2dsphere" }`. *(Note: declaring `unique: true` on `email` and `userSchema.index({ email: 1 })` produces a Mongoose duplicate index warning at runtime.)*

#### `Report` (`backend/src/models/Report.js`)
| Field | Type / Constraint | Notes / Default |
|---|---|---|
| `reportId` | `String` (`unique`) | Auto `RPT<6digits><rand>` |
| `title`, `description` | `String` (`required`) | Max `200` / `2000` chars |
| `category` | `String` (`required`, `enum`) | `'SANITATION_HYGIENE'`, `'SERVICE_DELIVERY'`, `'INFRASTRUCTURE_SAFETY'`, `'ADMINISTRATIVE'`, `'CORRUPTION_ABUSE'`, `'POLICY_SYSTEMIC'` |
| `priority` | `String` (`enum: ['Low', 'Medium', 'High', 'Critical']`) | Setter maps numeric `1–5`; default `'Medium'` |
| `status` | `String` (`enum`) | `'Submitted'`, `'Assigned'`, `'In Progress'`, `'Pending Verification'`, `'Resolved'`, `'Closed'`, `'Rejected'` (default `'Submitted'`) |
| `location` | `{ type: 'Point', coordinates: [Number] (required), address: String }` | `[lng, lat]` validated bounds |
| `photos` | `[{ filename, originalName, mimetype, size, url, uploadedAt }]` | Uploaded WebP paths (`/api/uploads/...`) |
| `citizenId`, `assignedStaffId`, `supervisorId` | `ObjectId` (`ref: 'User'`) | `citizenId` required |
| `assignedAt`, `resolvedAt`, `estimatedResolutionDate`, `actualResolutionDate` | `Date` | Auto-set via `pre('save')` hooks |
| `staffComments` | `[{ staffId, comment, createdAt }]` | Staff notes |
| `citizenFeedback` | `{ rating (1..5), comment, submittedAt }` | Post-resolution rating |
| `resolutionDetails`, `adminNotes` | `String` | Max `1000` / `2000` |
| `resolutionProof` | `{ photoUrl, notes, submittedAt, submittedBy }` | Staff completion evidence |
| `verificationDetails` | `{ verifiedAt, verifiedBy, status ('Pending'|'Verified'|'Rejected'), comments }` | Verification decision |
| `interactionHistory` | `[{ actorRole ('admin'|'staff'|'system'|'citizen'), actorId, actorName, action, message, timestamp }]` | Full audit trail |
| `aiSuggestions` | `{ suggestedCategory, suggestedPriority, confidence, urgencyScore (0..100), sentimentScore (-1..1), summary, processedAt }` | Pipeline outputs |
| `isPublic`, `multiCitizenConfirmations`, `secondaryReporters` | `Boolean`, `Number`, `[ObjectId]` | Clustering metadata |
| `isSuspiciousImage`, `imageAuthenticity` | `{ hasExifData, isAiGenerated, isWebDuplicate, authenticityScore, flags: [String], cameraModel, extractionSource ('exifr'|'none') }` | EXIF & forensic flags |
| `upvotes`, `upvotedBy`, `priorityScore` | `Number`, `[ObjectId]`, `Number (0..100)` | Triage metrics |
| `trustScore`, `trustTier`, `trustPillarBreakdown` | `Number (0..1)`, `String ('HIGH_INTEGRITY'|'STANDARD'|'LOW_TRUST_SPAM')`, `{ exifScore, geoScore, reputationScore, consistencyScore }` | Default `0.95` / `'STANDARD'` |
| `tier1`, `tier2`, `tier3` | `String` | 3-tier department taxonomy |
| `vectorEmbedding` | `[Number]` (`select: false`) | 768-dim vector |
| `isDuplicate`, `masterTicketId` | `Boolean`, `ObjectId` (`ref: 'Report'`) | Duplicate linkage |
| `sla` | `{ baseHours, forecastedHours (default 24), expectedResolutionDate, isBreached, breachedAt, escalationLevel (0|1|2) }` | SLA deadline & escalation tier |

**Indexes on `Report`:** `{ location: '2dsphere' }`, `{ status: 1, priority: -1, createdAt: -1 }`, `{ priorityScore: -1, createdAt: -1 }`, `{ citizenId: 1, createdAt: -1 }`, `{ assignedStaffId: 1, status: 1 }`, `{ category: 1, status: 1 }`.

#### `Notification` (`backend/src/models/Notification.js`)
| Field | Type / Constraint | Notes / Default |
|---|---|---|
| `recipientId` | `ObjectId` (`ref: 'User'`, `required`) | Target staff/supervisor/admin/citizen |
| `reportId`, `reportCode` | `ObjectId` (`ref: 'Report'`), `String` | Linked ticket |
| `type` | `String` (`required`, `enum`) | `'ASSIGNED'`, `'SLA_BREACH_L1'`, `'SLA_BREACH_L2'`, `'MANUAL_ESCALATION'`, `'PROOF_SUBMITTED'`, `'RESOLUTION_VERIFIED'`, `'RESOLUTION_REJECTED'` |
| `title`, `message` | `String` (`required`, max `200` / `1000`) | Alert content |
| `escalationLevel` | `Number` | Default `0` |
| `isRead`, `readAt` | `Boolean`, `Date` | Default `false` / `null` |
| `emailStatus` | `String` (`enum: ['skipped', 'sent', 'failed']`) | Default `'skipped'` |
| `dedupeKey` | `String` (`unique`, `sparse: true`) | Suppresses repeated cron alerts |

**Indexes on `Notification`:** `{ recipientId: 1, isRead: 1, createdAt: -1 }`, `{ reportId: 1, type: 1 }`, `{ dedupeKey: 1 }` (`unique`, `sparse`).

---

### 3.2 Complete REST API Contract

Base server URL: `http://localhost:5000` (static WebP media at `GET /api/uploads/:filename`; health probe at `GET /health`).

#### Auth Routes (`/api/auth`)
| Method | Route | Access | Request Body | Success Response |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{ name, email, password (min 6), role?, phone?, department? (if staff) }` | `201`: `{ success, message, token, user }` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200`: `{ success, message, token, user }` |
| `GET` | `/api/auth/me` | `protect` | — | `200`: `{ success, user }` |
| `GET` | `/api/auth/users` | `protect` | — | `200`: `{ success, count, users, data }` |
| `PUT` | `/api/auth/profile` | `protect` | `{ name?, phone?, address? }` | `200`: `{ success, message, user }` |
| `PUT` | `/api/auth/profile/location` | `protect` | `{ latitude, longitude, formattedAddress?, feedRadiusKm? }` | `200`: `{ success, message, user }` |
| `PUT` | `/api/auth/change-password` | `protect` | `{ currentPassword, newPassword (min 6) }` | `200`: `{ success, message }` |

#### Report Routes (`/api/reports`)
| Method | Route | Access / RBAC | Payload / Query | Success Response |
|---|---|---|---|---|
| `POST` | `/api/reports` | `protect` + `upload` (`photos[]` max 5) | `{ title, description, longitude, latitude, category?, priority?, address?, audioTranscript?, mockAiGenerated?, mockStockPhoto?, mockImageToTextMatch? }` | `201`: `{ success, message, report, isMerged }` |
| `GET` | `/api/reports` | `optionalAuth` (returns `401` if unauthenticated) | Query: `page`, `limit`, `category`, `status`, `priority`, `startDate`, `endDate`, `longitude`, `latitude`, `radius`, `sortBy` | `200`: `{ success, count, total, pages, currentPage, reports }` |
| `GET` | `/api/reports/my` | `protect` | — | `200`: `{ success, count, reports }` |
| `GET` | `/api/reports/admin` | `protect` (`staff` / `admin`) | — | `200`: `{ success, count, reports }` |
| `GET` | `/api/reports/nearby` | `protect` | Query: `lat`, `lng`, `radiusKm` (falls back to `user.permanentAddress` & `feedRadiusKm`) | `200`: `{ success, count, reports }` (anonymized) |
| `GET` | `/api/reports/community` | `protect` | — (latest `50` `isPublic: true`) | `200`: `{ success, count, reports }` (anonymized) |
| `GET` | `/api/reports/escalations` | `protect` (`admin` or `staffTier === 2`) | — | `200`: `{ success, count, data, reports }` |
| `GET` | `/api/reports/:id` | `optionalAuth` (checks `isPublic` / citizen ownership) | — | `200`: `{ success, report }` |
| `PUT` | `/api/reports/:id` | `protect` (owner only, while `Submitted`) | `{ title?, description?, priority? (1..5) }` | `200`: `{ success, message, report }` |
| `DELETE` | `/api/reports/:id` | `protect` (owner while `Submitted`, or `staff`/`admin`) | — | `200`: `{ success, message }` |
| `POST` | `/api/reports/:id/upvote` | `protect` (`citizen`) | — | `200`: `{ success, message, report: { id, upvotes, upvotedBy, trustScore, priorityScore, priority, sla } }` |
| `PUT` | `/api/reports/:id/status` | `protect` (`admin`) | `{ status?, notes?, department?, priority? }` | `200`: `{ success, message, report }` |
| `POST` | `/api/reports/:id/escalate` | `protect` (`staff`, non-terminal) | `{ reason? }` | `200`: `{ success, message, report }` |
| `POST` | `/api/reports/:id/submit-proof` | `protect` (`staff` / `admin`) + `upload` | FormData: `photos[]`, `notes?` | `200`: `{ success, message, report }` |
| `POST` | `/api/reports/:id/verify-resolution` | `protect` (`admin` or owner) | `{ status: 'Verified'|'Rejected', comments? }` | `200`: `{ success, message, report }` |
| `POST` | `/api/reports/:id/feedback` | `protect` (owner, while `Resolved`) | `{ rating (1..5), comment? }` | `200`: `{ success, message, report }` |

#### Staff Routes (`/api/staff` — all require `protect` + `authorize('staff', 'admin')`)
| Method | Route | Payload | Success Response |
|---|---|---|---|
| `GET` | `/api/staff/dashboard` | — | `200`: `{ success, data: { assignedReports, statusCounts, recentActivity } }` |
| `PUT` | `/api/staff/reports/:id/assign` | `{ staffId? }` (self-assigns if omitted) | `200`: `{ success, message, report }` + triggers `notifyAssignment` |
| `PUT` | `/api/staff/reports/:id/status` | `{ status, resolutionDetails?, estimatedResolutionDate? }` | `200`: `{ success, message, report }` |
| `POST` | `/api/staff/reports/:id/comment` | `{ comment (1..1000) }` | `200`: `{ success, message, report }` |

#### Notification Routes (`/api/notifications` — all require `protect`)
| Method | Route | Query / Params | Success Response |
|---|---|---|---|
| `GET` | `/api/notifications` | `?unreadOnly=true&limit=30` (max `100`) | `200`: `{ success, count, unreadCount, notifications }` |
| `PUT` | `/api/notifications/read-all` | — | `200`: `{ success, modifiedCount }` |
| `PUT` | `/api/notifications/:id/read` | `:id` (recipient-scoped) | `200`: `{ success, notification }` |

---

## 4. Machine Learning Models, Training Data, Trust Scoring & Performance Metrics

### 4.1 Hybrid Grievance Text Classifier & DistilBERT NLP Pipeline

#### Architecture & Dataset Construction
- **Source Dataset (`ml_project/src/build_text_dataset.py`):** Pulls complaint text columns (`type of service request`, `what type of surface is the graffiti on`, `where is the graffiti located`, `where is the debris located`, `location of trees`, `nature of this code violation`, `vehicle make/model`) across 12 Chicago 311 CSVs (`dataset/`), deliberately excluding post-submission columns (`current activity`, `most recent action`).
- **Sampling & Coverage:** Caps each file at `MAX_SAMPLES_PER_FILE = 20000`, yielding `240,000` records in `ml_project/reports/classification_dataset.csv` across **3 active classes** (`ml_project/reports/class_distribution.csv` & `category_coverage.md`):
  - `INFRASTRUCTURE_SAFETY`: `120,000` (`50.0%` — abandoned vehicles, graffiti, potholes, tree debris, tree trims, vacant buildings)
  - `SERVICE_DELIVERY`: `60,000` (`25.0%` — alley lights out, street lights all out, street lights one out)
  - `SANITATION_HYGIENE`: `60,000` (`25.0%` — garbage carts, rodent baiting, sanitation code complaints)
  - `ADMINISTRATIVE`, `CORRUPTION_ABUSE`, and `POLICY_SYSTEMIC` have **0** examples in Chicago 311 (`category_coverage.md`), so DistilBERT was strictly trained on those 3 classes rather than fabricating synthetic training text.
- **Model Configuration (`ml_project/models/distilbert_civic_classifier/config.json` & `train_classifier.py`):**
  - Base architecture: `DistilBertForSequenceClassification` (`distilbert-base-uncased`), `6` Transformer layers, `12` attention heads, `dim = 768`, `hidden_dim = 3072`, `vocab_size = 30522`, `max_length = 128`, `transformers_version = 5.15.0`.
  - Training setup (`train_classifier.py`): Downsamples evenly to `400` samples per class (`1,200` total), stratified `80/10/10` split (`960` train / `120` val / `120` test), class-weighted `nn.CrossEntropyLoss`, `AdamW(lr=5e-5)`, `batch_size = 16`, `epochs = 3`. Label mapping saved at `ml_project/models/label_mapping.json` (`0: INFRASTRUCTURE_SAFETY`, `1: SANITATION_HYGIENE`, `2: SERVICE_DELIVERY`).

#### Evaluation vs. Mock Test Suite vs. Live Integration Gaps
- **DistilBERT Holdout Evaluation:** `train_classifier.py` prints accuracy, macro F1, weighted F1, classification report, and confusion matrix to stdout at training time, but **does not persist a classification evaluation JSON/CSV report** under `ml_project/reports/`. Therefore, exact historical training-run DistilBERT accuracy/F1 numbers cannot be verified from saved artifacts on disk. Live CLI inference (`classify_grievance.py`) was verified in this session on `"There is a huge pothole outside my college"` -> `{"category": "INFRASTRUCTURE_SAFETY", "method": "distilbert", "confidence": 0.9966}` in `21s`.
- **Hybrid Router Mock Test (`backend/tests/testHybridClassifier.js`):** Executes `63` test cases (`30` DistilBERT, `30` keyword rules across `ADMINISTRATIVE` / `CORRUPTION_ABUSE` / `POLICY_SYSTEMIC`, `3` false-positive guards) while **mocking `child_process.execFileSync`**. Current observed score: **`60/63` (`95.24%`)**. All 3 failures are keyword-rule false negatives (`"My property document is not being processed."`, `"The file is not processed by the department."`, `"The municipal officer demanded ₹2000 to process my application."`), and for `distilbert` cases the test checks only `result.method === "distilbert"` without validating the returned category label.

> [!CAUTION]
> **Critical Runtime Bugs / Gaps in Current Text Classification & Embeddings:**
> 1. **`AiCategorizationService.classifyIssue()` Category Mapping Bug (`backend/src/services/AiCategorizationService.js` lines 272–287):** `classify_grievance.py` already maps outputs via `label_mapping.json` to `'INFRASTRUCTURE_SAFETY'`, `'SANITATION_HYGIENE'`, or `'SERVICE_DELIVERY'`. However, `AiCategorizationService.js` passes `result.category` into a lookup table keyed by raw Chicago 311 filenames (`'pot_holes_reported'`, `'rodent_baiting'`, etc.) with `|| 'SERVICE_DELIVERY'` fallback — overwriting live DistilBERT predictions of `'INFRASTRUCTURE_SAFETY'` or `'SANITATION_HYGIENE'` to `'SERVICE_DELIVERY'`.
> 2. **768-Dim Embeddings Are Simulated in Node (`backend/src/services/aiPipeline.js` lines 22–30):** While `DistilBertForSequenceClassification` produces real 768-dim hidden states inside Python (`dim: 768`), `aiPipeline.generateVectorEmbedding(text)` computes a deterministic mathematical hash wave `Math.sin(seed + i * 0.1)` across `768` dimensions in JavaScript rather than calling DistilBERT for semantic embeddings. Similarly, `aiPipeline.js` uses keyword-based heuristics (`nlpSeverity`, hardcoded `-0.5`/`-0.2` `sentimentScore`) rather than trained severity/urgency/sentiment classifiers.

---

### 4.2 Chicago 311 ML Resolution-Time Forecasting Pipeline

To comply with zero-leakage and deployment stability requirements, the resolution forecasting pipeline (`ml_project/src/`) filters corrupted legacy backfills, excludes `creation_year`, and computes strictly causal completion-date-indexed lag features.

#### Dataset Cleaning & Filtering (`ml_project/src/data_processing.py` & `reports/target_analysis.csv`)
- **Inventory (`reports/dataset_inventory.md`):** Scans `12` Chicago 311 CSVs (`~1.2 GB+`). Eleven CSVs have both creation and completion dates (`Usable for Target = YES`); `311-service-requests-vacant-and-abandoned-buildings-reported.csv` (`65,131` rows) lacks a completion date (`NO`) and is skipped.
- **Pre-2011 Corrupt Backfill Removal (`MIN_VALID_CREATION_DATE = pd.Timestamp("2011-01-01")`):** Filters out rows missing creation/completion dates, `creation_date < 2011-01-01`, timestamps `> now`, or `resolution_time_days < 0`. Drops `status` and `completion_date` immediately to prevent leakage.
- **Verified Target Statistics (`ml_project/reports/target_analysis.csv`):**
  - Raw records scanned: `4,264,524` | Retained valid records (`>= 2011-01-01`): **`4,197,711`** | Removed: **`66,813` (`1.57%`)**
  - `resolution_time_days`: Min `0.0`, Mean **`32.6007`**, Median **`4.0`**, Std Dev **`98.8007`**, P75 `22.0`, P90 `77.0`, P95 `148.0`, P99 `509.0`, Max `2758.0` days.

#### Year-Agnostic, Zero-Leakage Feature Engineering (`ml_project/src/feature_engineering.py`)
`ml_project/models/feature_columns.json` defines **26 input columns** (25 numeric + 1 categorical), **deliberately omitting `creation_year`** so snapshot-horizon censoring and legacy year drift cannot dominate tree splits:
- **Categorical (`1`):** `issue_category` (One-Hot Encoded via `OneHotEncoder(handle_unknown="ignore")`).
- **Spatial (`6`):** `latitude`, `longitude`, `zip_code`, `ward`, `police_district`, `community_area`.
- **Year-Agnostic Temporal (`12`):** `creation_month`, `creation_day`, `creation_dayofweek`, `creation_hour`, `is_weekend`, `season = (month % 12 + 3) // 3`, plus cyclic encodings `month_sin`, `month_cos`, `dow_sin`, `dow_cos`, `hour_sin`, `hour_cos`.
- **Shifted Submission Workload Volumes (`4` — indexed by `creation_date`, shifted by 1 day up to $T-1$):** `hist_cat_vol`, `recent_7d_vol_cat`, `recent_30d_vol_cat`, `recent_30d_vol_ward`.
- **Completion-Verified Shifted Resolution Averages (`3` — indexed strictly by `completion_day`, shifted by 1 day):** `hist_mean_res_time_cat`, `recent_90d_mean_res_time_cat`, `hist_mean_res_time_ward`. Indexing by `completion_day < T` ensures a ticket created on day $T$ never observes the eventual resolution durations of unresolved tickets created on $T-1$.

#### Training, Chronological Split & Verified Evaluation (`ml_project/src/train.py`)
- **Chronological 80/20 Split:** Train size `3,358,168` (`2011-01-01` to `2017-04-19`) | Test size `839,543` (`2017-04-19` to `2019-12-05`).
- **Model Selection & Hyperparameters:** Preprocessing pipeline uses `SimpleImputer(strategy="median")` + `StandardScaler()` for numeric features and `SimpleImputer(strategy="most_frequent")` + `OneHotEncoder` for `issue_category`. Compares 4 models on the most recent `150,000` training rows before fitting the winning regressor (`XGBoost`: `n_estimators=100`, `max_depth=6`, `learning_rate=0.1`, `tree_method="hist"`, `random_state=42`) on the full `3,358,168`-row training split:

| Model | Scope | MAE (days) | RMSE (days) | $R^2$ |
|---|---|---:|---:|---:|
| **XGBoost (Sample)** | 150k sample -> full test | `22.0722` | `41.2739` | `0.3546` |
| **Random Forest (Sample)** (`n_estimators=50, max_depth=10`) | 150k sample -> full test | `22.4215` | `41.9198` | `0.3343` |
| **Decision Tree (Sample)** (`max_depth=10`) | 150k sample -> full test | `22.4505` | `43.7749` | `0.2740` |
| **XGBoost (Full)** *(Production `.pkl`)* | 3,358,168 train -> 839,543 test | **`23.9044`** | **`42.0225`** | **`0.3310`** |
| **Baseline (Median = 4.0 days)** | Full train median -> full test | `25.7489` | `55.6390` | `-0.1728` |
| **Linear Regression (Sample)** | 150k sample -> full test | `49.0602` | `68.9823` | `-0.8027` |

- **Top Feature Importances (`ml_project/reports/feature_importance.csv`):** `creation_year` is completely absent. Top signals are `issue_category_tree_trims` (`0.645132`), `hist_cat_vol` (`0.077384`), `recent_90d_mean_res_time_cat` (`0.031055`), `month_cos` (`0.019248`), `season` (`0.015513`), `community_area` (`0.015050`), `issue_category_alley_lights_out` (`0.014854`), `recent_30d_vol_cat` (`0.014414`), `creation_dayofweek` (`0.014181`), and `hist_mean_res_time_cat` (`0.014148`).
- **Inference & Caching (`ml_project/src/predict.py`):** Maps CivicKural categories (`SANITATION_HYGIENE` -> `sanitation_code_complaints`, `SERVICE_DELIVERY` -> `street_lights_all_out`, `INFRASTRUCTURE_SAFETY` -> `pot_holes_reported`, `ADMINISTRATIVE` -> `tree_debris`, `CORRUPTION_ABUSE` -> `graffiti_removal`, `POLICY_SYSTEMIC` -> `alley_lights_out`), computes cyclic temporal features, and looks up latest category/ward stats via `ml_project/models/historical_reference_stats.json` (auto-rebuilt if missing or older than `features_311.parquet`).

> [!NOTE]
> **Metadata Sync Note:** `SlaEngineService.getModelInfo()` (`backend/src/services/slaEngineService.js` lines 224–231) and `ml_project/README.md` still reference the superseded `Random Forest` (`MAE 23.65`) description, whereas `ml_project/models/civic_resolution_model.pkl` and `predict.py` currently execute the zero-leakage **XGBoost (Full)** pipeline (`MAE 23.9044`, `R² 0.3310`). Also, under cold concurrent Jest tests, `predict.py` can occasionally exceed the default 15s timeout (`spawnSync python ETIMEDOUT`), falling back gracefully to `sla_model_weights.json`.

---

### 4.3 Trust Score, EXIF Forensics, Haversine & Dynamic Triage Formulas

#### 1. 4-Pillar Trust Score (`AiCategorizationService.calculateTrustScore` + `TrustScoreService`)
Scores range `[0, 100]` (`trustScoreDecimal = round(score) / 100.0` stored as `0.0–1.0`):

1. **EXIF Metadata Integrity (`30` pts max):**
   - `hasExifData` (`true` from `exifr`): `+15`
   - Time delta $\Delta t = |\text{submissionTimestamp} - \text{exifTimestamp}|$: $\le 15\text{ min} \implies +15$, $\le 120\text{ min} \implies +10$, $\le 1440\text{ min} \implies +5$; missing timestamp $\implies +5$.
2. **Geolocation & Spatial Consistency (`25` pts max):**
   - Valid non-zero device coordinates: `+10`
   - If `exifLat`/`exifLng` present, Haversine distance $d$: $d \le 50\text{ m} \implies +15$, $d \le 500\text{ m} \implies +10$; otherwise device GPS baseline `+10`.
3. **Citizen Account Reputation (`25` pts max):** Queries MongoDB `Report` counts via `TrustScoreService.getCitizenReputation()`:
   - Authenticated: `+10`
   - First-time reporter (`totalCount === 0`): `+10`; otherwise based on `validRatio = (totalCount - rejectedCount) / totalCount`: $\ge 0.8 \implies +15$, $\ge 0.5 \implies +10$, else $+5$.
4. **Multimodal & Content Consistency (`20` pts max):**
   - Voice note attached: `+10`
   - Combined `title + description` length: $> 50 \implies +10$, $\ge 15 \implies +5$.

#### Forensic Penalties, Mock Signal Isolation & Trust Tiers (`TrustScoreService.js`)
- Real EXIF checks (`authenticityScore` starts at `100` for photo, `50` for no photo):
  - `hasPhoto && hasExifData`: adds `'EXIF_VERIFIED'`; if EXIF GPS delta $\le 500\text{ m}$ adds `'EXIF_GPS_MATCH'`, else adds `'EXIF_GPS_MISMATCH'` (`trustScore -10`, `authenticityScore -25`).
  - `hasPhoto && !hasExifData`: adds `'METADATA_MISSING'` (`trustScore -5`, `authenticityScore -15`) — never fabricates EXIF fields.
  - Editing software regex match (`/photoshop|gimp|canva|lightroom|midjourney|dall-?e|stable\s*diffusion|snapseed|picsart/i`): `isSuspiciousImage = true`, `'SOFTWARE_EDITED'`, `trustScore -15`, `authenticityScore -25`.
- Isolated explicit test flags (`req.body.mock*`): `mockAiGenerated` (`trustScore -40`, `authenticityScore -80`, **capped at `20`**), `mockStockPhoto` (`trustScore -35`, `authenticityScore -70`, **capped at `30`**), `mockImageToTextMatch` (`+10`). Any `isSuspiciousImage` caps final score at `30`.
- **Tiers:** `>= 80` -> `HIGH_INTEGRITY`, `50–79` -> `STANDARD`, `< 50` -> `LOW_TRUST_SPAM` (auto-marks `status: 'Rejected'`).
- **Upvote Guard (`reportController.upvoteReport`):** Applies `+0.05` / `-0.05` trust adjustment **only** on crossing the `5 ↔ 6` upvote boundary (`prevCount <= 5 && nextCount > 5` or `prevCount > 5 && nextCount <= 5`).

#### 2. Haversine Distance & Cosine Similarity
- **Haversine Formula (`AiCategorizationService.calculateHaversineDistance`, Earth radius $R = 6,371,000\text{ m}$):**
  $$a = \sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta\lambda}{2}\right), \quad d = 2R \cdot \text{atan2}\left(\sqrt{a}, \sqrt{1-a}\right)$$
- **Semantic Duplicate Cosine Similarity (`aiPipeline.calculateCosineSimilarity`):**
  $$\text{similarity}(\mathbf{A}, \mathbf{B}) = \frac{\mathbf{A} \cdot \mathbf{B}}{\|\mathbf{A}\| \, \|\mathbf{B}\|}$$
  Triggered over reports within $200\text{ m}$; duplicate threshold **`>= 0.85`**.

#### 3. Dynamic Priority Score (`aiPipeline.calculatePriorityScore`)
$$\text{PriorityScore} = \text{clamp}_{[0, 100]}\Big(0.5 \cdot \text{NLP\_Severity} + 0.3 \cdot \text{Upvote\_Factor} + 0.2 \cdot \text{Area\_Risk}\Big)$$
- `NLP_Severity`: base `35`; if critical keywords (`emergency`, `collapse`, `danger`, `wire`, `fire`, `flood`, `hazard`, `outrage`, `bribe`, `sewage`, `burst`) match $\implies \min(100, 75 + 10 \cdot k)$; else if high keywords (`overflow`, `cut`, `blocked`, `leak`, `accident`, `unauthorized`, `urgent`) match $\implies \min(80, 50 + 10 \cdot k)$; forced $\ge 85$ for `CORRUPTION_ABUSE`.
- `Upvote_Factor = min(upvotes * 10, 100)`; `Area_Risk = 30 + (abs(round((lat + lng) * 100)) % 50)`.
- Priority mapping: `> 75` `Critical`, `> 55` `High`, `36–55` `Medium`, `<= 35` `Low`.

---

## 5. Environment Setup, Verification & Deployment

### 5.1 Environment Variables (`backend/.env`)

| Variable | Default / Example (`backend/.env.example` & Source) | Purpose |
|---|---|---|
| `PORT` | `5000` (`railway.toml`: `3000`) | Express server port |
| `NODE_ENV` | `development` | Enables relaxed dev CORS & stack traces in errors |
| `MONGODB_URI` | `mongodb://localhost:27017/samvad-civic-connect` | Primary DB URI (`localhost` auto-starts `mongodb-memory-server`) |
| `MONGODB_URI_TEST` | `mongodb://localhost:27017/samvad-civic-connect-test` | Test DB URI (Jest uses ephemeral `mongodb-memory-server`) |
| `JWT_SECRET` | *(required)* | Secret for `jsonwebtoken` signing & verification |
| `JWT_EXPIRE` | `7d` | Token TTL |
| `FRONTEND_URL` | Optional (Vercel/prod URL) | Added to production CORS allowlist alongside `localhost:3000/5173/8080` |
| `EMAIL_SERVICE` | `gmail` | `nodemailer` preset service (when `SMTP_HOST` not set) |
| `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM` | Optional | SMTP/Gmail credentials; if unset, emails are skipped (`emailStatus: 'skipped'`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Optional (`587`, `'true'`/`'false'`) | Custom SMTP server override |
| `MAX_FILE_SIZE` | `5242880` (5 MB) | Multer per-file byte limit |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS` | `900000`, `100` | Express IP rate limiting |
| `LOG_LEVEL`, `LOG_FILE` | `info`, `logs/app.log` | Winston logging level (`logs/error.log` & `combined.log` in `logger.js`) |
| `SLA_ML_TIMEOUT_MS` | `15000` | Timeout (ms) for `execFileSync('python', predict.py)` |
| `SLA_ADMIN_ESCALATION_GRACE_HOURS` | `4` | Hours after Level-1 `breachedAt` before escalating to Level-2 Admin |

### 5.2 Local Setup & Run Instructions

1. **Install Dependencies:**
   - **Backend:** `cd backend && npm install`
   - **Frontend:** `cd frontend/CivicKuralApp && npm install`
   - **Python ML:** `pip install -r ml_project/requirements.txt` (plus `pip install torch transformers` to run `classify_grievance.py` / `train_classifier.py`)
2. **Start Database & Seed Data (optional for manual dev):**
   - `cd backend && npm run mongo` *(or run backend directly if `MONGODB_URI` points to `localhost` — `database.js` starts it automatically)*
   - `cd backend && npm run seed`
3. **Run Services Locally:**
   - **Backend API:** `cd backend && npm run dev` (listens on `http://localhost:5000`, starts 5-minute escalation cron)
   - **Frontend Dev Server:** `cd frontend/CivicKuralApp && npm run dev` (Vite serves on `http://localhost:5173`)
4. **Re-run ML Training Pipelines (when updating artifacts from `dataset/`):**
   - SLA Forecaster: `python ml_project/src/data_processing.py` -> `python ml_project/src/feature_engineering.py` -> `python ml_project/src/train.py`
   - Text Classifier (from `ml_project/` working dir): `python src/build_text_dataset.py` -> `python src/train_classifier.py`

### 5.3 Observed Verification Results

All checks below were executed directly against the current repository state:

| Check | Command | Observed Result |
|---|---|---|
| **Backend Unit & Integration Suite** | `cd backend; npm test` | **Passed** — `2 passed, 2 total` suites (`slaAndEscalation.test.js`, `notificationsAndTrust.test.js`), **`6 passed, 6 total`** tests (`59.043 s`). Note: during `notificationsAndTrust.test.js`, live `predict.py` hit `ETIMEDOUT` at 15s and exercised the graceful `sla_model_weights.json` fallback as designed. |
| **Frontend TypeScript & Vite Build** | `cd frontend\CivicKuralApp; npm run build` | **Passed** — `tsc && vite build` exited `0`, `319` modules transformed in `9.57s` (`dist/assets/index-CanVsRRk.js` `897.11 kB`). |
| **ML Resolution Inference CLI** | `python ml_project/src/predict.py '<json>'` | **Passed** (`4.40s`) — Returned `{"predicted_resolution_days": 16.54, "expected_range": "14.54–18.54 days", ...}`. |
| **DistilBERT Classifier CLI** | `python ml_project\src\classify_grievance.py "There is a huge pothole outside my college"` | **Passed** (`21s`) — Returned `{"category": "INFRASTRUCTURE_SAFETY", "method": "distilbert", "confidence": 0.9966}`. |
| **Hybrid Classifier Mock Script** | `cd backend; node tests/testHybridClassifier.js` | Exited `0` — **`60/63` (`95.24%`)** with `child_process.execFileSync` mocked for DistilBERT (`3` keyword-rule misses). |

### 5.4 Deployment Notes

- **Backend (`railway.toml` & root `package.json`):** Configured for Railway Nixpacks (`builder = "nixpacks"`, `startCommand = "cd backend && npm start"`, `NODE_ENV = "production"`, `PORT = "3000"`). Ensure production environments install Python + `ml_project/requirements.txt` if live ML inference is desired in-container, or rely on `sla_model_weights.json` fallback.
- **Frontend Production URL Note:** `frontend/CivicKuralApp/src/services/api.ts` currently hardcodes `const BASE_URL = 'http://localhost:5000/api';` (does not read `import.meta.env.VITE_API_URL`), so updating `BASE_URL` or introducing an environment variable is required before deploying the Vite bundle to a non-localhost host.
