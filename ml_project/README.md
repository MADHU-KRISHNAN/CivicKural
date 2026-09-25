# Civic Resolution Forecasting

## Project Overview
This project builds a Machine Learning forecasting system to predict how long a civic issue (e.g., pothole, broken streetlight) will take to be resolved by a municipal body. Providing reliable resolution time estimates improves transparency and manages citizen expectations.

## Objective
Predict the civic issue resolution time (`resolution_time_days`) based on the issue details, location, and historical workload patterns.

## Dataset
The system uses the complete Chicago 311 Service Requests dataset collection, which originally spans over 1.2 GB and 12 distinct CSV files covering categories like potholes, garbage carts, abandoned vehicles, graffiti removal, and streetlights.

## Data Processing
- **Chunked Processing:** The datasets were processed in manageable chunks to avoid out-of-memory errors on large files.
- **Standardization:** Column names across 12 different schemas were harmonized into a standardized schema (e.g., mapping `CREATION DATE` and `Date Received` to `creation_date`).
- **Cleaning:** Invalid dates, missing completion timestamps, and negative resolution durations were investigated and dropped.
- **Parquet Conversion:** The final cleaned data (~4.2 million valid records) was stored in Parquet format for fast loading and type consistency.

## Target
The primary target variable is `resolution_time_days`, calculated as the difference between the completion date and the creation date, converted into fractional days.

## Features
- **Categorical:** `issue_category`
- **Location:** `latitude`, `longitude`, `zip_code`, `ward`, `police_district`, `community_area`
- **Time:** `creation_year`, `creation_month`, `creation_day`, `creation_dayofweek`, `creation_hour`, `is_weekend`, `season`
- **Historical Lag Features:** `hist_mean_res_time_cat` (historical mean resolution time for the category), `recent_30d_vol_cat` (recent 30-day complaint volume), `hist_cat_vol` (cumulative category volume), `hist_mean_res_time_ward` (historical mean resolution time for the ward).

## Leakage Prevention
Data leakage was rigorously prevented using several strategies:
1. Leakage-prone columns like `status`, `completion_date`, and `current_activity` were dropped early in the preprocessing pipeline.
2. Historical features were computed strictly using an offset/shifted expanding window on a chronological timeline. This guarantees that a complaint occurring on day $T$ only has access to workload and historical statistics up to day $T-1$.

## Evaluation
A strict chronological train/test split was used. 
- **Train Set:** Earliest 80% of data (Up to 2017-04-15)
- **Test Set:** Latest 20% of data (From 2017-04-15 to present)
This evaluates the model's true forecasting ability on unseen future civic complaints.

## Models
The following models were compared:
1. Median Baseline
2. Linear Regression
3. Decision Tree Regressor
4. Random Forest Regressor
5. XGBoost Regressor

## Results
Performance on the test set:
- **Baseline MAE:** 25.76 days
- **Random Forest MAE:** 23.65 days
- **Random Forest RMSE:** 40.29
- **Random Forest R²:** 0.3845

## Best Model
**Random Forest Regressor** was selected as the final model because it achieved the lowest time-based test MAE on the evaluation sample without overfitting drastically, beating the baseline median model by roughly 2.1 days on average.

## Error Analysis
While the model outperforms the baseline, errors remain relatively high. This is likely due to the highly skewed nature of municipal workloads—some issues take years to resolve (as seen by maximum resolution times), introducing immense variance that is hard to forecast using just initial complaint data. Long-duration cases significantly impact RMSE. 

## Limitations
> [!WARNING]
> The current model is trained exclusively on Chicago 311 historical data and has not been validated on Indian municipal civic data.

It should be used as a methodological proof-of-concept for pipeline construction, not as a deployable system for Indian cities without retraining.

## Future Work
- **Indian Municipal Datasets:** Retrain the architecture using Chennai/Tamil Nadu civic data.
- **Real-time Workload Tracking:** Incorporate live municipal worker availability.
- **Weather API:** Integrate weather data (heavy rains delay pothole fixing).
- **Multilingual NLP:** Classify raw complaint text in regional languages.
