# Running the CivicKural Machine Learning Models

This document provides instructions on how to set up, train, and run the two Machine Learning models used in the CivicKural project.

The ML pipeline is located in the `ml_project/` directory and contains two primary models:
1. **SLA Resolution Time Forecaster**: Predicts how long it will take to resolve a civic issue (based on Chicago 311 methodology).
2. **AI Categorization Model**: Classifies a civic grievance text into standard categories using a fine-tuned DistilBERT model.

---

## 🛠️ 1. Environment Setup

Before running any scripts, ensure you have Python installed and set up a virtual environment.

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

---

## ⏱️ 2. SLA Resolution Time Forecaster

This model forecasts the `resolution_time_days` using historical workload patterns and issue features.

### Training the Model
To train the SLA Forecaster from scratch using the datasets in the `dataset/` directory:

1. **Data Processing**: Cleans and standardizes the Chicago 311 datasets.
   ```bash
   python src/data_processing.py
   ```
2. **Feature Engineering**: Computes chronological lag features and workload volumes without data leakage.
   ```bash
   python src/feature_engineering.py
   ```
3. **Training**: Trains the Random Forest Regressor and outputs evaluation metrics.
   ```bash
   python src/train.py
   ```

### Making Predictions
To run inference and predict the resolution time for a sample issue:
```bash
python src/predict.py
```
*(You can modify the sample data dictionary inside `src/predict.py` to test different scenarios.)*

---

## 🏷️ 3. AI Grievance Categorization Model

This model fine-tunes a DistilBERT sequence classifier to automatically route raw grievance text to the correct municipal department/category.

### Training the Classifier
To train the categorization model:

1. **Build Text Dataset**: Extracts and formats the text descriptions and categories.
   ```bash
   python src/build_text_dataset.py
   ```
2. **Map & Inventory**: Generates mappings between raw Chicago 311 categories and standard CivicKural categories.
   ```bash
   python src/classification_mapping.py
   python src/classification_data_inventory.py
   ```
3. **Training**: Fine-tunes the DistilBERT model and saves the weights to `models/distilbert_civic_classifier/`.
   ```bash
   python src/train_classifier.py
   ```

### Classifying Text
To run inference and classify a raw grievance text:
```bash
python src/classify_grievance.py
```
*(You can pass text directly or modify the sample texts inside `src/classify_grievance.py` to see how the model categorizes different citizen complaints.)*

---

> [!NOTE]
> The trained weights for the SLA model and the categorization model are accessed directly by the CivicKural backend via the `backend/src/services/` node scripts when serving the web application.
