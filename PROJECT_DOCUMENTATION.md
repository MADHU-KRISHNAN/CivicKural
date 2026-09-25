# CivicKural — Comprehensive Project Documentation

## 1. Project Overview
**CivicKural** is an automated, AI-driven public grievance and municipal management platform connecting citizens directly with civic authorities. It aims to replace slow manual routing with an intelligent pipeline that utilizes NLP classification, machine learning forecasting, geospatial analysis, and metadata heuristics to triage, route, and resolve civic issues efficiently.

---

## 2. Technology Stack
**Frontend:**
- React 19
- TypeScript
- Vite
- React Router DOM
- IndexedDB / Dexie.js (for offline persistence)
- Tailwind CSS / Vanilla CSS (with glassmorphism and modern UI components)

**Backend:**
- Node.js
- Express.js
- Mongoose (MongoDB Object Modeling)
- JWT Authentication
- Winston Logger

**AI & ML Pipeline:**
- Python (Scikit-Learn, XGBoost, Pandas) for ML Modeling
- 3-Tier NLP Classification (DistilBERT hierarchy)
- Vector Embeddings (768-Dimensional)
- EXIF Forensic Heuristics for Image Trust Scoring

---

## 3. Frontend Architecture & Workflow

### Features
- **Multimodal Intake:** Citizens can report issues using text descriptions, audio voice notes (via MediaRecorder API), and camera photos.
- **Precision Geolocation:** High-accuracy browser GPS coordinates are fetched with OpenStreetMap reverse-geocoding for precise issue mapping.
- **Offline Persistence & Auto-Sync:** Submissions made offline are stored locally in the browser using IndexedDB (`CivicKuralOfflineDB`). Once the user's connection is restored, the application automatically uploads the data to the backend.

### Workflow
1. **Citizen Dashboard:** Citizens log in and are presented with a dashboard where they can submit new grievances or track existing ones. They can attach media and provide geolocation.
2. **Offline Support:** If a citizen is in an area with poor connectivity, they can still record and submit the issue. It is queued locally.
3. **Auto-Synchronization:** Upon regaining internet access, a background sync service dispatches the queued issues to the server.
4. **Authority Interfaces:**
   - **Executive Control Center (Admin):** Features a dark-mode glassmorphic control center with metric cards, heatmaps, and a 30-day bottleneck surge forecast.
   - **Triage & Dispatch Console (Staff):** Displays an automated priority score order (0-100) and allows supervisory overrides and resolution proof uploads.

---

## 4. Backend Architecture & Workflow

### Features
- RESTful API endpoints for user authentication, report submission, and analytics.
- Integration points for the AI pipeline (scoring, classification, and duplicate detection).
- Multi-tier role-based access control (`citizen`, `staff`, `admin`, `moderator`).

### Workflow
1. **Submission Reception:** The backend receives multimodal grievance data from the frontend.
2. **AI Processing Pipeline:**
   - **NLP Classification:** The textual and audio-transcribed description is categorized using a DistilBERT 3-Tier Hierarchy.
   - **Image Forensics:** Uploaded photos undergo EXIF Image Trust Scoring to determine authenticity (e.g., checking for AI-generated images or web duplicates).
   - **Duplicate Detection:** The issue's vector embedding (768-dim) and geolocation are compared against existing unresolved issues.
   - **Priority Scoring:** A mathematical formula is applied to compute a dynamic priority score for triage.
3. **Storage & Assignment:** The enriched report is stored in MongoDB. If predefined conditions are met, it is automatically assigned to the relevant department/staff member.
4. **Resolution Tracking:** Field staff upload resolution proofs (photos, notes), which are verified by supervisors before the issue is closed.

---

## 5. Database & Structure

The database utilized is **MongoDB**, managed through **Mongoose** schemas. The core structure revolves around two primary models:

### 1. `User` Schema
Stores information about citizens, staff, and admins.
- **Key Fields:** `name`, `email`, `password`, `role` (citizen/staff/admin), `phone`, `address`, `permanentAddress` (Geospatial Point), `feedRadiusKm`, `department` (for staff), `staffTier` (Field Staff vs. Supervisor).

### 2. `Report` (Grievance) Schema
Stores the comprehensive details of a civic issue.
- **Basic Details:** `reportId`, `title`, `description`, `category`, `status`, `priority`.
- **Location:** Geospatial Point (`coordinates: [longitude, latitude]`), `address`.
- **Media:** `photos` array.
- **Tracking:** `citizenId`, `assignedStaffId`, `staffComments`, `citizenFeedback`, `resolvedAt`, `resolutionDetails`, `resolutionProof`.
- **AI & ML Metadata:** 
  - `aiSuggestions` (Category, Confidence, Urgency, Sentiment).
  - `imageAuthenticity` (EXIF data, web duplicate flags, trust score).
  - `priorityScore`, `trustScore`, `vectorEmbedding`, `isDuplicate`.
  - `sla` (Forecasted hours to resolve, escalation level).

---

## 6. Overall Data Flow

1. **Input:** Citizen captures issue (Text/Audio/Photo + GPS) -> Frontend App.
2. **Local Queue (Conditional):** If offline -> IndexedDB -> Waits for connection.
3. **Transmission:** Frontend -> REST API -> Backend (Node.js/Express).
4. **AI Enrichment:** 
   - Text -> DistilBERT NLP (Category, Severity)
   - Photo -> EXIF Heuristics (Trust Score)
   - Data -> Vector Space + GPS (Duplicate Check)
5. **Database Storage:** Processed data -> MongoDB (Report Schema).
6. **Triage & Routing:** Priority Score Calculated -> Ranked in Dispatch Console.
7. **Resolution Phase:** Staff receives task -> Travels to location -> Fixes issue -> Uploads proof photo -> Backend verifies -> Ticket Closed.

---

## 7. Machine Learning & Forecasting (Chicago 311 Methodology)

A dedicated Machine Learning component (`ml_project`) handles the forecasting of issue resolution time, allowing the system to set citizen expectations and track Service Level Agreements (SLAs).

### Objective
Predict the `resolution_time_days` based on issue details, location, and historical workload patterns.

### Models Evaluated
1. Median Baseline
2. Linear Regression
3. Decision Tree Regressor
4. **Random Forest Regressor (Selected Best Model)**
5. XGBoost Regressor

### Reasons for Using Random Forest Regressor
The Random Forest Regressor was selected because it achieved the **lowest time-based test Mean Absolute Error (MAE)** on the evaluation sample without overfitting drastically. It outperformed the baseline median model by roughly 2.1 days on average. Due to the high variance in municipal workloads (where some issues take years to resolve), tree-based ensemble models handled the skewed distribution significantly better than linear models.

### Performance & Accuracy Results
Evaluated on a strict chronological train/test split (80% train, 20% test) to prevent data leakage:
- **Baseline MAE:** 25.76 days
- **Random Forest MAE:** 23.65 days
- **Random Forest RMSE:** 40.29
- **Random Forest R²:** 0.3845

*Note: While the model outperforms the baseline, errors remain relatively high (RMSE: 40.29) due to extreme outliers in municipal resolution times (e.g., cases taking years).*

### Formulas Used in the System

#### 1. Machine Learning Forecasting Metrics
- **Target Variable (Resolution Time):**
  $$ \text{Resolution Time (days)} = \text{Completion Date} - \text{Creation Date} $$
- **Historical Mean Resolution Time (Leakage-Free):**
  $$ \text{HistMean}_{cat, T} = \frac{\sum_{t=0}^{T-1} \text{Resolution Time}_{cat, t}}{\sum_{t=0}^{T-1} \text{Count}_{cat, t}} $$
- **Rolling 30-Day Volume:**
  $$ \text{Vol}_{30d, T} = \sum_{t=T-30}^{T-1} \text{Daily Complaints}_{cat, t} $$
- **Mean Absolute Error (MAE):**
  $$ \text{MAE} = \frac{1}{n} \sum_{i=1}^{n} |y_i - \hat{y}_i| $$
- **Root Mean Squared Error (RMSE):**
  $$ \text{RMSE} = \sqrt{\frac{1}{n} \sum_{i=1}^{n} (y_i - \hat{y}_i)^2} $$

#### 2. Triage & Routing
- **Dynamic Priority Scoring:**
  Used to rank issues on the dispatch console automatically.
  $$ \text{Priority Score} = 0.5 \times (\text{NLP Severity}) + 0.3 \times (\text{Upvote Factor}) + 0.2 \times (\text{Historical Area Risk}) $$

#### 3. Duplicate Detection
- **Cosine Similarity for DistilBERT Vector Embeddings:**
  $$ \text{Cosine Similarity}(A, B) = \frac{A \cdot B}{\|A\| \|B\|} $$
- **Geospatial Distance (Haversine Formula):**
  $$ d = 2r \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta \phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta \lambda}{2}\right)}\right) $$
- **Duplicate Condition:**
  $$ \text{Is Duplicate} = \begin{cases} \text{True}, & \text{if } \text{Cosine Sim} \ge 0.85 \text{ AND } d \le 200\text{m} \\ \text{False}, & \text{otherwise} \end{cases} $$

#### 4. Image Verification
- **EXIF Image Trust Scoring:**
  $$ \text{Trust Score} = 1.0 - \sum (\text{Penalties for missing EXIF, software edits, AI generation}) $$

---

## 8. Future Scope & Limitations

### Limitations
- The current forecasting architecture is trained exclusively on the **Chicago 311 Service Requests** dataset. It serves as a methodological proof-of-concept for pipeline construction.
- It is not fully deployable for Indian municipal jurisdictions out-of-the-box without retraining on local dataset distributions.

### Future Scope
1. **Indian Municipal Datasets:** Retrain the Random Forest forecasting architecture using authentic civic data from Indian cities (e.g., Chennai/Tamil Nadu).
2. **Real-time Workload Tracking:** Incorporate real-time tracking of municipal worker availability to improve dispatch assignments.
3. **Weather API Integration:** Integrate local weather forecasting data, as heavy rains and extreme weather significantly impact the resolution times for issues like potholes and waterlogging.
4. **Multilingual NLP:** Expand the DistilBERT classification pipeline to understand and categorize raw complaint text in regional Indian languages (e.g., Tamil, Hindi, etc.) to improve grassroots accessibility.
