import os
import pandas as pd
import numpy as np
import joblib
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.linear_model import LinearRegression
from sklearn.tree import DecisionTreeRegressor
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from xgboost import XGBRegressor

PROCESSED_DIR = "../ml_project/data/processed"
REPORTS_DIR = "../ml_project/reports"
MODELS_DIR = "../ml_project/models"

def load_data():
    input_file = os.path.join(PROCESSED_DIR, "features_311.parquet")
    print(f"Loading {input_file}...")
    df = pd.read_parquet(input_file)
    
    # Sort chronologically for time-based split
    df = df.sort_values('creation_date')
    return df

def train_and_evaluate():
    df = load_data()
    
    # Define features and target
    target = 'resolution_time_days'
    
    categorical_features = ['issue_category']
    numeric_features = [
        'latitude', 'longitude', 'zip_code', 'ward', 'police_district', 'community_area',
        'creation_year', 'creation_month', 'creation_day', 'creation_dayofweek', 'creation_hour',
        'is_weekend', 'season', 'hist_mean_res_time_cat', 'recent_30d_vol_cat', 'hist_cat_vol', 'hist_mean_res_time_ward'
    ]
    
    # Ensure no leakage columns
    X = df[categorical_features + numeric_features]
    y = df[target]
    
    # Chronological Split (80/20)
    split_idx = int(len(df) * 0.8)
    X_train, X_test = X.iloc[:split_idx], X.iloc[split_idx:]
    y_train, y_test = y.iloc[:split_idx], y.iloc[split_idx:]
    
    print(f"Train size: {len(X_train)} (Up to {df.iloc[split_idx-1]['creation_date']})")
    print(f"Test size: {len(X_test)} (From {df.iloc[split_idx]['creation_date']})")
    
    # Baseline: Median resolution time of the training set
    baseline_pred = np.median(y_train)
    baseline_predictions = np.full(shape=(len(y_test),), fill_value=baseline_pred)
    
    results = []
    
    def evaluate_model(name, y_true, y_pred):
        mae = mean_absolute_error(y_true, y_pred)
        rmse = np.sqrt(mean_squared_error(y_true, y_pred))
        r2 = r2_score(y_true, y_pred)
        results.append({'model': name, 'MAE': mae, 'RMSE': rmse, 'R2': r2})
        print(f"[{name}] MAE: {mae:.2f} | RMSE: {rmse:.2f} | R2: {r2:.4f}")
    
    evaluate_model("Baseline (Median)", y_test, baseline_predictions)
    
    # Define preprocessing pipeline
    numeric_transformer = Pipeline(steps=[
        ('imputer', SimpleImputer(strategy='median')),
        ('scaler', StandardScaler())
    ])
    
    categorical_transformer = Pipeline(steps=[
        ('imputer', SimpleImputer(strategy='most_frequent')),
        ('onehot', OneHotEncoder(handle_unknown='ignore'))
    ])
    
    preprocessor = ColumnTransformer(
        transformers=[
            ('num', numeric_transformer, numeric_features),
            ('cat', categorical_transformer, categorical_features)
        ])
    
    # -------------------------------------------------------------
    # SAMPLE DATA FOR MODEL COMPARISON (To avoid days of training)
    # -------------------------------------------------------------
    # Use 100,000 recent samples from the training set for comparing models rapidly
    sample_size = min(100000, len(X_train))
    X_train_sample = X_train.iloc[-sample_size:]
    y_train_sample = y_train.iloc[-sample_size:]
    
    models = {
        "Linear Regression": LinearRegression(),
        "Decision Tree": DecisionTreeRegressor(max_depth=10, random_state=42),
        "Random Forest": RandomForestRegressor(n_estimators=50, max_depth=10, random_state=42, n_jobs=-1),
        "XGBoost": XGBRegressor(n_estimators=100, max_depth=6, learning_rate=0.1, random_state=42, n_jobs=-1)
    }
    
    best_model_name = None
    best_pipeline = None
    best_mae = float('inf')
    
    for name, model in models.items():
        print(f"Training {name} on sample ({sample_size} rows)...")
        pipeline = Pipeline(steps=[('preprocessor', preprocessor), ('regressor', model)])
        pipeline.fit(X_train_sample, y_train_sample)
        
        preds = pipeline.predict(X_test)
        mae = mean_absolute_error(y_test, preds)
        rmse = np.sqrt(mean_squared_error(y_test, preds))
        r2 = r2_score(y_test, preds)
        
        results.append({'model': f"{name} (Sample)", 'MAE': mae, 'RMSE': rmse, 'R2': r2})
        print(f"[{name} (Sample)] MAE: {mae:.2f} | RMSE: {rmse:.2f} | R2: {r2:.4f}")
        
        if mae < best_mae:
            best_mae = mae
            best_model_name = name
    
    # Save Model Comparison
    pd.DataFrame(results).sort_values('MAE').to_csv(os.path.join(REPORTS_DIR, "model_comparison.csv"), index=False)
    
    print(f"\nBest model selected based on sample evaluation: {best_model_name}")
    print(f"Training {best_model_name} on FULL training dataset ({len(X_train)} rows)...")
    
    # Train Best Model on FULL training dataset
    final_model = models[best_model_name]
    final_pipeline = Pipeline(steps=[('preprocessor', preprocessor), ('regressor', final_model)])
    
    # Using tree_method='hist' for XGBoost on huge data is extremely fast and efficient
    if best_model_name == "XGBoost":
        final_model.set_params(tree_method="hist")
        
    final_pipeline.fit(X_train, y_train)
    
    # Final Evaluation
    print("Evaluating final model on test set...")
    final_preds = final_pipeline.predict(X_test)
    
    f_mae = mean_absolute_error(y_test, final_preds)
    f_rmse = np.sqrt(mean_squared_error(y_test, final_preds))
    f_r2 = r2_score(y_test, final_preds)
    
    print(f"[FINAL: {best_model_name} (Full)] MAE: {f_mae:.2f} | RMSE: {f_rmse:.2f} | R2: {f_r2:.4f}")
    
    # Feature Importance (if tree model)
    if hasattr(final_pipeline.named_steps['regressor'], 'feature_importances_'):
        importances = final_pipeline.named_steps['regressor'].feature_importances_
        # Get feature names after one-hot encoding
        ohe_cats = final_pipeline.named_steps['preprocessor'].named_transformers_['cat'].named_steps['onehot'].get_feature_names_out(categorical_features)
        all_features = numeric_features + list(ohe_cats)
        
        feat_imp_df = pd.DataFrame({'Feature': all_features, 'Importance': importances})
        feat_imp_df = feat_imp_df.sort_values('Importance', ascending=False)
        feat_imp_df.to_csv(os.path.join(REPORTS_DIR, "feature_importance.csv"), index=False)
        print("Feature importances saved.")
    
    # Save model and feature definitions
    os.makedirs(MODELS_DIR, exist_ok=True)
    model_path = os.path.join(MODELS_DIR, "civic_resolution_model.pkl")
    joblib.dump(final_pipeline, model_path)
    
    # Save feature columns
    import json
    with open(os.path.join(MODELS_DIR, "feature_columns.json"), "w") as f:
        json.dump({"numeric": numeric_features, "categorical": categorical_features}, f)
        
    print(f"Model saved to {model_path}")

if __name__ == "__main__":
    train_and_evaluate()
