# 🚀 CivicKural — Complete Application Run Guide

This guide consolidates all necessary instructions to set up, train, and run the entire CivicKural platform, encompassing the Backend, Frontend, and Machine Learning pipelines.

---

## 📋 1. Prerequisites
Make sure your system has the following installed:
- **Node.js** (v18.0.0 or higher)
- **Python** (v3.8 or higher)
- **MongoDB** (Local instance or Cloud cluster)
- **Git**

---

## ⚙️ 2. Backend API Server Setup

The backend serves the REST API and integrates with the ML models. 

1. **Navigate to the backend directory:**
   ```bash
   cd backend
   ```
2. **Install Node.js dependencies:**
   ```bash
   npm install
   ```
3. **Start the development server:**
   ```bash
   npm run dev
   ```
   > The Backend API will be active at: `http://localhost:5000/api`

---

## 💻 3. Frontend Web Application Setup

The frontend is built with React 19 and Vite.

1. **Navigate to the frontend directory:**
   ```bash
   cd frontend/CivicKuralApp
   ```
2. **Install frontend dependencies:**
   ```bash
   npm install
   ```
3. **Start the application:**
   ```bash
   npm run dev
   ```
   > The Web application will be active at: `http://localhost:5173`

---

## 🤖 4. Machine Learning Pipeline Setup

The ML pipeline is located in the `ml_project/` directory and contains two primary models: the **SLA Resolution Time Forecaster** and the **AI Categorization Model**.

### 4.1 Environment Setup
Before running the models, set up a Python virtual environment:
```bash
# Navigate to the ML project directory
cd ml_project

# Create a virtual environment
python -m venv .venv

# Activate the virtual environment
# On Windows:
.venv\Scripts\activate
# On macOS/Linux:
source .venv/bin/activate

# Install the required dependencies
pip install -r requirements.txt
```

### 4.2 Training & Running the SLA Resolution Time Forecaster
This model forecasts issue resolution time using historical workload patterns.
```bash
# 1. Clean and standardize datasets
python src/data_processing.py

# 2. Compute feature engineering
python src/feature_engineering.py

# 3. Train the Random Forest Regressor
python src/train.py

# 4. Make sample predictions
python src/predict.py
```

### 4.3 Training & Running the AI Grievance Categorization Model
This fine-tunes a DistilBERT sequence classifier to route text descriptions automatically.
```bash
# 1. Extract and format datasets
python src/build_text_dataset.py

# 2. Generate mappings & inventory
python src/classification_mapping.py
python src/classification_data_inventory.py

# 3. Fine-tune DistilBERT model
python src/train_classifier.py

# 4. Run inference and classify raw grievance text
python src/classify_grievance.py
```
> **Note**: The trained weights for the SLA model and the categorization model are accessed directly by the CivicKural backend via the `backend/src/services/` node scripts when serving the web application.

---

## 🔐 5. Credentials & Demo Accounts

Use the following test accounts to explore different roles within the running platform:

| Role | Email | Password | Platform Access |
|------|-------|----------|-----------------|
| **Citizen User** | `citizen@example.com` | `CivicKural#2026!` | Citizen Dashboard & Issue Reporting |
| **Municipal Admin** | `admin@civickural.gov.in` | `CivicKural#2026!` | Executive Control Center & Heatmaps |
| **Field Staff Inspector** | `rajesh.mod@civickural.gov.in` | `CivicKural#2026!` | Triage & Dispatch Table |
