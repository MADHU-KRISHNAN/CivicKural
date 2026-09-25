# Civic Resolution Forecasting — Complete ML Pipeline Implementation Plan

## 1. PROJECT OBJECTIVE

Build an end-to-end Machine Learning system that predicts how long a civic issue is likely to take to resolve.

The system will use the complete provided Chicago 311 Service Requests dataset collection as historical training data.

The final system should eventually support a citizen entering a complaint such as:

> "There is a large pothole on my street."

and return an estimated resolution time such as:

> Predicted resolution time: 6.4 days

If statistically valid uncertainty estimation is implemented:

> Expected range: 4–9 days

The system must NOT claim that Chicago-trained predictions are already valid for Indian civic bodies. Chicago 311 is being used as the initial training/development dataset. Indian municipal data can be incorporated later.

---

# 2. IMPORTANT EXECUTION INSTRUCTION

You are responsible for implementing the complete ML pipeline.

Do not stop after preprocessing.

Complete:

1. Dataset inspection
2. Dataset inventory
3. Data cleaning
4. Dataset standardization
5. Target creation
6. Exploratory data analysis
7. Feature engineering
8. Leakage prevention
9. Time-based train/test split
10. Baseline model
11. Multiple ML models
12. Evaluation
13. Error analysis
14. Feature importance
15. Model selection
16. Final model training
17. Model saving
18. Prediction function
19. Documentation
20. Verification

Do not ask the user to manually perform routine preprocessing or training steps.

If a reasonable implementation decision can be made from the data, make the decision, document it, and continue.

Only ask for clarification if proceeding would cause destructive or irreversible changes.

---

# 3. PROJECT LOCATION

Create a new top-level directory:

ml_project/

Do NOT place the ML project inside the existing backend directory.

The intended overall structure is:

project/
│
├── backend/
├── frontend/
└── ml_project/

The ML pipeline must remain independently usable.

---

# 4. DATASET

The provided dataset consists of approximately 1.2 GB of Chicago 311 CSV data.

There are 12 main CSV files covering different civic issue categories.

Expected categories include:

- abandoned vehicles
- alley lights out
- garbage carts
- graffiti removal
- potholes
- rodent baiting
- sanitation code complaints
- street lights all out
- street lights one out
- tree debris
- tree trims
- vacant and abandoned buildings

There may also be metadata JSON files.

Use ALL usable 311 CSV datasets.

Do NOT train only on potholes.

---

# 5. FIRST STEP — DATASET INVENTORY

Before preprocessing the complete data, inspect all CSV files.

Do not assume that all CSV files have identical schemas.

For every CSV calculate:

- filename
- file size
- number of columns
- column names
- sample rows
- estimated row count
- memory usage
- date columns
- possible creation date
- possible completion date
- possible status column
- possible service request type
- possible location fields
- missing-value percentage

Create:

reports/dataset_inventory.csv

Also create a human-readable report:

reports/dataset_inventory.md

Example structure:

| Dataset | Rows | Columns | Creation Date | Completion Date | Usable for Target |
|---|---:|---:|---|---|---|
| potholes | ... | ... | YES | YES | YES |
| graffiti | ... | ... | YES | YES | YES |
| ... | ... | ... | ... | ... | ... |

IMPORTANT:

A dataset should not be discarded merely because its schema differs.

Inspect it first.

---

# 6. LARGE DATASET HANDLING

The raw dataset is approximately 1.2 GB.

Do NOT blindly load all CSV files into memory.

Use chunked processing.

Recommended approach:

1. Read CSV in chunks.
2. Standardize each chunk.
3. Clean each chunk.
4. Calculate necessary fields.
5. Write processed chunks.
6. Combine into Parquet.

Use:

- pandas
- pyarrow
- efficient dtypes
- categorical data where appropriate
- selected columns where appropriate

If necessary, convert the cleaned data into Parquet.

Primary processed file:

data/processed/cleaned_311.parquet

Do not unnecessarily duplicate the entire 1.2 GB dataset multiple times.

---

# 7. PROJECT STRUCTURE

Create:

ml_project/
│
├── data/
│   ├── raw/
│   └── processed/
│
├── notebooks/
│   ├── 01_data_exploration.ipynb
│   ├── 02_preprocessing.ipynb
│   ├── 03_feature_engineering.ipynb
│   └── 04_model_training.ipynb
│
├── src/
│   ├── data_processing.py
│   ├── feature_engineering.py
│   ├── train.py
│   └── predict.py
│
├── models/
│   ├── civic_resolution_model.pkl
│   └── feature_columns.json
│
├── reports/
│   ├── dataset_inventory.csv
│   ├── dataset_inventory.md
│   ├── target_analysis.csv
│   ├── model_comparison.csv
│   ├── feature_importance.csv
│   └── figures/
│
├── requirements.txt
└── README.md

---

# 8. DEPENDENCIES

Create:

requirements.txt

Include at minimum:

pandas
numpy
scikit-learn
xgboost
pyarrow
matplotlib
seaborn
joblib

If SHAP is used:

shap

Use versions compatible with the environment.

---

# 9. STANDARDIZED SCHEMA

Different datasets use different column names.

Create a standardized internal schema.

Potential standardized fields:

issue_category
service_request_type
service_request_number
creation_date
completion_date
status
zip_code
ward
police_district
community_area
latitude
longitude
street_address
x_coordinate
y_coordinate

Map source fields intelligently.

Examples:

"Creation Date"
"CREATION DATE"
"Date Received"
"DATE SERVICE REQUEST WAS RECEIVED"

may correspond to:

creation_date

Likewise:

"Completion Date"

may correspond to:

completion_date

Do not blindly map columns.

Inspect the actual values and schema before mapping.

---

# 10. ISSUE CATEGORY

Create:

issue_category

Examples:

pothole
street_light
alley_light
garbage
graffiti
rodent
sanitation
tree_debris
tree_trim
abandoned_vehicle
abandoned_building

Use the source dataset and service request type to determine the category.

Preserve:

service_request_type

separately.

Do not overwrite the original service request type.

---

# 11. TARGET VARIABLE

The primary target is:

resolution_time_days

For records containing valid creation and completion timestamps:

resolution_time_days =
completion_date - creation_date

Convert the resulting duration into days.

Prefer preserving fractional days rather than rounding unnecessarily.

Example:

12 hours = 0.5 days

36 hours = 1.5 days

---

# 12. TARGET VALIDATION

Before training, investigate:

- missing completion dates
- missing creation dates
- invalid dates
- completion before creation
- duplicate service request numbers
- duplicate rows
- extreme durations
- zero-duration cases
- unusually large durations

Negative durations must not be silently accepted.

Investigate them.

If they are invalid records, remove them and document the removal.

Do NOT blindly remove large values simply because they are inconvenient.

Long resolution times may be legitimate civic cases.

---

# 13. TARGET ANALYSIS

Generate:

reports/target_analysis.csv

Include:

- total raw records
- records with valid creation date
- records with valid completion date
- records with valid target
- records removed
- removal percentage
- minimum resolution time
- mean
- median
- standard deviation
- 75th percentile
- 90th percentile
- 95th percentile
- 99th percentile
- maximum

Also calculate statistics by issue category.

---

# 14. DATASETS WITHOUT COMPLETION DATE

Some datasets may not contain a valid completion date.

Do NOT silently discard them.

Create a report identifying:

- dataset
- row count
- missing completion date
- whether it can contribute to supervised training
- possible auxiliary use

A dataset without a valid resolution/completion timestamp cannot directly provide a supervised target of:

resolution_time_days

unless another valid field can establish the resolution time.

---

# 15. DATA LEAKAGE PREVENTION

This is one of the most important requirements.

The model must simulate a real-world situation:

A citizen submits a new complaint.

The model must predict the future resolution time using information available at that moment.

DO NOT use:

completion_date
resolution_time_days
post-resolution information
final action
future status
future activity
information recorded after the complaint was submitted

as prediction features.

Be especially careful with:

- Status
- Current Activity
- Most Recent Action

Do not automatically destroy these columns.

Keep them in the cleaned data if useful for auditing.

But exclude them from the model unless it is proven that the value represents information available at complaint submission.

When uncertain, exclude them.

Document every excluded leakage-prone field.

---

# 16. FEATURE ENGINEERING

Create features available at prediction time.

### Complaint features

issue_category
service_request_type

### Location features

zip_code
ward
police_district
community_area
latitude
longitude

### Time features

creation_year
creation_month
creation_day
creation_dayofweek
creation_hour
is_weekend
season

Potential additional features:

day_of_month
week_of_year
quarter
is_holiday_if_available

Do not use future information.

---

# 17. HISTORICAL FEATURES

Create historical features that use only records available BEFORE the prediction timestamp.

Potential features:

historical median resolution time by issue category

historical mean resolution time by issue category

historical median resolution time by ward

historical median resolution time by community area

historical median resolution time by ZIP code

historical complaint count

historical issue-category count

recent complaint volume

recent issue-category volume

recent workload indicators

historical resolution performance

Use historical windows such as:

7 days
30 days
90 days

IMPORTANT:

Historical features must be calculated using strictly prior records.

For a complaint occurring in June 2024:

valid historical information:

January 2024
February 2024
March 2024
April 2024
May 2024

Invalid information:

July 2024
August 2024
future records

Do not allow future data to influence historical features.

---

# 18. TIME-BASED FEATURE ENGINEERING

This is a forecasting problem.

Therefore, historical features must respect time.

Use:

lagging
expanding windows
rolling windows
grouped historical statistics

where appropriate.

If using pandas rolling/expanding operations, verify carefully that the ordering is chronological.

---

# 19. MODELING DATASET

Save the final feature dataset:

data/processed/features_311.parquet

It should contain:

- prediction features
- target
- creation timestamp
- issue category
- identifiers needed for analysis

Do not include leakage features in the final modeling matrix.

---

# 20. EXPLORATORY DATA ANALYSIS

Create EDA visualizations.

Save all figures to:

reports/figures/

Required plots:

1. Overall resolution-time distribution
2. Resolution-time histogram
3. Resolution-time box plot
4. Median resolution time by issue category
5. Complaint count by issue category
6. Resolution time by month
7. Resolution time by day of week
8. Resolution time by ward
9. Resolution time by community area
10. Resolution time over time
11. Missing-value analysis
12. Outlier analysis

Use matplotlib/seaborn.

Make plots readable and suitable for inclusion in a college project report.

---

# 21. TRAIN / TEST SPLIT

Use a chronological split.

Sort by:

creation_date

Use:

EARLIEST 80% → TRAIN

LATEST 20% → TEST

The time-based split is the PRIMARY evaluation.

Do not randomly shuffle the main dataset before splitting.

The test set must represent future civic complaints.

---

# 22. IMPORTANT HISTORICAL FEATURE RULE

Historical features for the test set must only use information available before each test record.

Do not calculate historical features on the complete dataset first and then split.

That would create leakage.

Correct conceptual order:

historical timeline
↓
for each record
↓
calculate features using only previous records
↓
chronological train/test split

---

# 23. BASELINE

Create a simple baseline:

Median historical resolution time.

Evaluate:

MAE
RMSE
R²

The ML models must beat this baseline.

---

# 24. MODELS

Train at minimum:

1. Median baseline
2. Linear Regression
3. Decision Tree Regressor
4. Random Forest Regressor
5. Gradient Boosting Regressor
6. XGBoost Regressor

If XGBoost is unavailable:

install it if possible.

If installation is impossible:

document the limitation and continue with the remaining models.

---

# 25. MODEL TRAINING STRATEGY

Because the complete dataset is large:

FIRST:

Train baseline models using a manageable representative sample if required for development.

THEN:

Perform hyperparameter tuning on a representative sample.

Finally:

Train the selected model on the FULL processed training dataset using the selected parameters.

Do NOT repeatedly perform expensive hyperparameter searches on the complete 1.2 GB raw dataset.

The final model should use the complete usable training data.

---

# 26. HYPERPARAMETER TUNING

Use reasonable tuning.

Do not perform an enormous search.

For example:

Random Forest:

n_estimators
max_depth
min_samples_split
min_samples_leaf

Gradient Boosting:

n_estimators
learning_rate
max_depth
subsample

XGBoost:

n_estimators
learning_rate
max_depth
subsample
colsample_bytree

Use:

random_state=42

where supported.

Document the selected parameters.

---

# 27. CATEGORICAL FEATURES

Use appropriate preprocessing.

Possible techniques:

OneHotEncoder
OrdinalEncoder
target/frequency encoding only if implemented without leakage

Do NOT encode categories using information from the future test set in a way that leaks target information.

Use sklearn Pipeline and ColumnTransformer where appropriate.

---

# 28. MODEL EVALUATION

Evaluate every model using:

MAE
RMSE
R²

MAE is the PRIMARY metric.

Reason:

The target is measured in days and MAE directly represents the average prediction error in days.

Create:

reports/model_comparison.csv

Columns:

model
MAE
RMSE
R2

Sort by:

MAE ascending

---

# 29. MODEL SELECTION

Select the final model primarily based on:

LOWEST TIME-BASED TEST MAE

Do not select the model merely because it has the highest R².

Report:

Best model
Best MAE
Best RMSE
Best R²

Also report the baseline metrics.

---

# 30. MODEL PERFORMANCE INTERPRETATION

Explain results in practical terms.

Example:

If MAE = 2.4 days:

"The model's predictions are off by approximately 2.4 days on average on the held-out future test period."

Do NOT make claims such as:

"98% accurate"

unless a statistically appropriate accuracy measure actually supports that statement.

---

# 31. ERROR ANALYSIS

For the best model calculate:

absolute_error

prediction_error

Analyze:

- prediction vs actual
- error distribution
- error by issue category
- error by ward
- error by community
- error by resolution-time range
- short-duration cases
- medium-duration cases
- long-duration cases

Identify where the model performs poorly.

Save useful analysis to:

reports/

---

# 32. FEATURE IMPORTANCE

For tree-based models calculate feature importance.

Save:

reports/feature_importance.csv

Also create:

reports/figures/feature_importance.png

If XGBoost is selected and SHAP is computationally practical, perform SHAP analysis.

If SHAP is too expensive for the full dataset:

use a representative sample for SHAP visualization.

Clearly document this.

---

# 33. MODEL SAVING

Save the complete preprocessing + model pipeline.

Use:

models/civic_resolution_model.pkl

Use joblib where appropriate.

The saved pipeline must include all preprocessing required to transform prediction input into the model's expected feature representation.

Also save:

models/feature_columns.json

---

# 34. PREDICTION SCRIPT

Create:

src/predict.py

Implement:

predict_resolution_time()

Example:

from src.predict import predict_resolution_time

result = predict_resolution_time({
    "issue_category": "pothole",
    "service_request_type": "Pothole in Street",
    "zip_code": 60601,
    "ward": 42,
    "police_district": 1,
    "community_area": 8,
    "latitude": 41.88,
    "longitude": -87.63,
    "creation_date": "2026-08-13 14:30:00"
})

Expected structure:

{
    "predicted_resolution_days": <model_output>
}

The prediction MUST come from the trained model.

Do NOT hard-code any prediction.

---

# 35. PREDICTION VALIDATION

The prediction function must:

- load the saved model
- validate required fields
- convert dates correctly
- apply the same preprocessing used during training
- generate the prediction
- return the result in a clean format

If required historical features cannot be calculated from the input alone, design a reliable mechanism to load the historical feature reference data.

Do NOT silently replace unavailable historical features with arbitrary constants.

---

# 36. PREDICTION RANGE

If statistically valid uncertainty estimation can be implemented, return:

predicted_resolution_days
lower_bound
upper_bound

For example:

Predicted:
6.4 days

Range:
4.2–9.1 days

Do NOT fabricate ranges.

Do NOT output arbitrary confidence percentages.

If reliable uncertainty estimation is not implemented, return only the point prediction.

---

# 37. MODEL INTERPRETABILITY

Where practical, provide the major factors influencing a prediction.

Possible factors:

- issue category
- historical issue resolution time
- location
- historical workload
- recent complaint volume
- seasonal pattern

Only report factors actually supported by the trained model.

Do not fabricate explanations.

---

# 38. REQUIREMENTS FOR FINAL MODEL

The final model must:

- be trained on all usable historical 311 data
- avoid target leakage
- use chronological evaluation
- beat or meaningfully compare against the baseline
- be reproducible
- be saved to disk
- have a working prediction script

---

# 39. VERIFICATION TESTS

Create tests or verification scripts for:

1. Dataset loading
2. Date parsing
3. Target calculation
4. Negative-duration handling
5. Duplicate handling
6. Leakage-column exclusion
7. Chronological split
8. Feature generation
9. Model loading
10. Prediction generation

At minimum verify that:

- training data dates are earlier than test data dates
- no completion date is used as a model feature
- resolution_time_days is not used as an input
- predictions are numeric
- predictions are non-negative
- saved model can be loaded successfully

---

# 40. NOTEBOOKS

Create:

notebooks/01_data_exploration.ipynb

Purpose:

Dataset inspection and EDA.

---

notebooks/02_preprocessing.ipynb

Purpose:

Cleaning and standardization.

---

notebooks/03_feature_engineering.ipynb

Purpose:

Time features and historical features.

---

notebooks/04_model_training.ipynb

Purpose:

Model training and evaluation.

The actual production pipeline should remain in:

src/

The notebooks are for experimentation, visualization, and demonstration.

---

# 41. SOURCE CODE

Create:

src/data_processing.py

Responsibilities:

- dataset inventory
- chunked reading
- standardization
- cleaning
- target creation
- Parquet output

---

Create:

src/feature_engineering.py

Responsibilities:

- time features
- historical features
- leakage-safe feature generation
- final modeling dataset

---

Create:

src/train.py

Responsibilities:

- load processed data
- chronological split
- baseline
- model training
- evaluation
- feature importance
- model selection
- final model saving

---

Create:

src/predict.py

Responsibilities:

- model loading
- input validation
- feature preparation
- prediction

---

# 42. REPORTS

Generate:

reports/dataset_inventory.csv

reports/dataset_inventory.md

reports/target_analysis.csv

reports/model_comparison.csv

reports/feature_importance.csv

and all figures under:

reports/figures/

---

# 43. README

Create:

README.md

Include:

## Project Overview

Explain the civic resolution forecasting problem.

## Objective

Predict civic issue resolution time.

## Dataset

Explain the Chicago 311 dataset collection.

## Data Processing

Explain:

- chunked processing
- standardization
- cleaning
- Parquet conversion

## Target

Explain:

resolution_time_days

## Features

Explain all final prediction features.

## Leakage Prevention

Explain exactly how future information was prevented from entering the model.

## Evaluation

Explain chronological train/test splitting.

## Models

List all trained models.

## Results

Provide:

MAE
RMSE
R²

## Best Model

Explain selection criteria.

## Error Analysis

Explain where the model performs poorly.

## Limitations

IMPORTANT:

Clearly state:

"The current model is trained on Chicago 311 historical data and has not been validated on Indian municipal civic data."

Do not claim Indian accuracy.

## Future Work

Mention:

- Indian municipal datasets
- Chennai/Tamil Nadu civic data
- real-time workload
- weather
- NLP complaint classification
- multilingual complaints
- citizen-facing API
- model retraining

---

# 44. DATASET LIMITATION

The project currently uses Chicago 311 data.

This is appropriate for:

- proof of concept
- ML experimentation
- forecasting methodology
- feature engineering
- model comparison

It is NOT sufficient to claim that the resulting model predicts Indian civic resolution times accurately.

For an Indian deployment:

1. Obtain Indian civic complaint data.
2. Standardize it to the same schema.
3. Retrain or adapt the model.
4. Evaluate on Indian held-out future data.

---

# 45. PERFORMANCE AND MEMORY

Monitor:

- RAM
- disk usage
- processing time
- Parquet size
- training time

Avoid creating unnecessary copies of the dataset.

If a particular model cannot reasonably train on the full dataset:

document the limitation.

Do not silently reduce the final training data.

---

# 46. SAMPLE-BASED DEVELOPMENT

Use a representative sample for:

- initial debugging
- pipeline development
- hyperparameter tuning

Then use the complete usable training dataset for final model training.

The final evaluation must still use the chronological held-out test set.

---

# 47. RANDOM STATE

Use:

random_state=42

where supported.

Record all important hyperparameters.

---

# 48. REPRODUCIBILITY

Record:

- number of raw rows
- number of usable rows
- number of issue categories
- number of final features
- train date range
- test date range
- model parameters
- metrics
- preprocessing decisions

---

# 49. FINAL OUTPUT SUMMARY

At the end of execution, print a concise summary:

Dataset rows:
<value>

Usable rows:
<value>

Number of issue categories:
<value>

Number of features:
<value>

Train date range:
<value>

Test date range:
<value>

Baseline MAE:
<value>

Best model:
<value>

Best model MAE:
<value>

Best model RMSE:
<value>

Best model R²:
<value>

Model file:
models/civic_resolution_model.pkl

Prediction function:
src/predict.py

---

# 50. FINAL QUALITY CHECK

Before declaring completion, verify:

[ ] All 12 CSV files were inspected.

[ ] No usable dataset was arbitrarily excluded.

[ ] Dataset inventory was generated.

[ ] Creation dates were standardized.

[ ] Completion dates were standardized.

[ ] Resolution time was calculated correctly.

[ ] Negative durations were investigated.

[ ] Duplicate records were investigated.

[ ] Missing values were analyzed.

[ ] Large durations were investigated rather than blindly removed.

[ ] Leakage-prone fields were excluded from model inputs.

[ ] Historical features use only past information.

[ ] Main train/test split is chronological.

[ ] Baseline was evaluated.

[ ] Multiple ML models were trained.

[ ] MAE was calculated.

[ ] RMSE was calculated.

[ ] R² was calculated.

[ ] Models were compared.

[ ] Best model was selected using time-based test MAE.

[ ] Feature importance was generated.

[ ] Error analysis was performed.

[ ] Final model was trained on the full usable training data.

[ ] Model was saved.

[ ] Prediction function works.

[ ] README was generated.

[ ] Results are reproducible.

[ ] No unsupported accuracy claims were made.

---

# 51. DO NOT DO THESE THINGS

DO NOT:

- train only on potholes
- arbitrarily select one CSV
- silently discard datasets
- silently discard columns
- blindly merge incompatible schemas
- use completion_date as a model input
- use resolution_time_days as a model input
- use future records for historical features
- calculate rolling features using future data
- randomly split the dataset as the only evaluation
- claim Chicago-trained performance applies to India
- fabricate confidence scores
- fabricate prediction ranges
- hard-code predictions
- report only training performance
- remove all outliers without analysis
- repeatedly tune expensive models on the entire raw dataset
- create unnecessary duplicate copies of the 1.2 GB dataset

---

# 52. IMPORTANT FINAL INSTRUCTION

Do not stop after generating preprocessing code.

The task is considered COMPLETE only when the following exist and work:

1. Cleaned Parquet dataset
2. Feature-engineered Parquet dataset
3. Dataset inventory
4. Target analysis
5. EDA figures
6. Model comparison
7. Feature importance
8. Trained final model
9. Saved model pipeline
10. Working predict.py
11. README
12. Verification results

The final objective is a functioning ML proof-of-concept for:

CIVIC ISSUE → PREDICTED RESOLUTION TIME

Use the complete usable Chicago 311 dataset collection, maintain strict temporal leakage prevention, and produce a reproducible professional ML pipeline.