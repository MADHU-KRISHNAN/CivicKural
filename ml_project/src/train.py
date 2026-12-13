import os
import json
import pandas as pd
import numpy as np
import joblib
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.linear_model import LinearRegression
from sklearn.tree import DecisionTreeRegressor
from sklearn.ensemble import RandomForestRegressor
from xgboost import XGBRegressor

ML_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PROCESSED_DIR = os.path.join(ML_ROOT, "data", "processed")
REPORTS_DIR = os.path.join(ML_ROOT, "reports")
MODELS_DIR = os.path.join(ML_ROOT, "models")


def load_data():
    input_file = os.path.join(PROCESSED_DIR, "features_311.parquet")
    print(f"Loading {input_file}...")
    df = pd.read_parquet(input_file)
    df = df.sort_values("creation_date")
    return df


def train_and_evaluate():
    df = load_data()

    target = "resolution_time_days"
    categorical_features = ["issue_category"]
    # Year-agnostic, zero-leakage feature set (creation_year deliberately omitted)
    numeric_features = [
        "latitude",
        "longitude",
        "zip_code",
        "ward",
        "police_district",
        "community_area",
        "creation_month",
        "creation_day",
        "creation_dayofweek",
        "creation_hour",
        "is_weekend",
        "season",
        "month_sin",
        "month_cos",
        "dow_sin",
        "dow_cos",
        "hour_sin",
        "hour_cos",
        "hist_mean_res_time_cat",
        "recent_90d_mean_res_time_cat",
        "recent_7d_vol_cat",
        "recent_30d_vol_cat",
        "hist_cat_vol",
        "recent_30d_vol_ward",
        "hist_mean_res_time_ward",
    ]

    X = df[categorical_features + numeric_features]
    y = df[target]

    # Strict chronological 80/20 split
    split_idx = int(len(df) * 0.8)
    X_train, X_test = X.iloc[:split_idx], X.iloc[split_idx:]
    y_train, y_test = y.iloc[:split_idx], y.iloc[split_idx:]

    print(f"Train size: {len(X_train)} (From {df.iloc[0]['creation_date']} to {df.iloc[split_idx-1]['creation_date']})")
    print(f"Test size: {len(X_test)} (From {df.iloc[split_idx]['creation_date']} to {df.iloc[-1]['creation_date']})")

    baseline_pred = np.median(y_train)
    baseline_predictions = np.full(shape=(len(y_test),), fill_value=baseline_pred)

    results = []

    def record_eval(name, y_true, y_pred):
        mae = mean_absolute_error(y_true, y_pred)
        rmse = np.sqrt(mean_squared_error(y_true, y_pred))
        r2 = r2_score(y_true, y_pred)
        results.append({"model": name, "MAE": mae, "RMSE": rmse, "R2": r2})
        print(f"[{name}] MAE: {mae:.4f} | RMSE: {rmse:.4f} | R2: {r2:.4f}")
        return mae, rmse, r2

    record_eval("Baseline (Median)", y_test, baseline_predictions)

    numeric_transformer = Pipeline(
        steps=[("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler())]
    )
    categorical_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore")),
        ]
    )
    preprocessor = ColumnTransformer(
        transformers=[
            ("num", numeric_transformer, numeric_features),
            ("cat", categorical_transformer, categorical_features),
        ]
    )

    sample_size = min(150000, len(X_train))
    X_train_sample = X_train.iloc[-sample_size:]
    y_train_sample = y_train.iloc[-sample_size:]

    models = {
        "Linear Regression": LinearRegression(),
        "Decision Tree": DecisionTreeRegressor(max_depth=10, random_state=42),
        "Random Forest": RandomForestRegressor(n_estimators=50, max_depth=10, random_state=42, n_jobs=-1),
        "XGBoost": XGBRegressor(
            n_estimators=100,
            max_depth=6,
            learning_rate=0.1,
            tree_method="hist",
            random_state=42,
            n_jobs=-1,
        ),
    }

    best_model_name = None
    best_mae = float("inf")

    for name, model in models.items():
        print(f"Training {name} on sample ({sample_size} rows)...")
        pipeline = Pipeline(steps=[("preprocessor", preprocessor), ("regressor", model)])
        pipeline.fit(X_train_sample, y_train_sample)
        preds = pipeline.predict(X_test)
        mae, _, _ = record_eval(f"{name} (Sample)", y_test, preds)
        if mae < best_mae:
            best_mae = mae
            best_model_name = name

    print(f"\nBest model selected on sample: {best_model_name}")
    print(f"Training {best_model_name} on FULL training dataset ({len(X_train)} rows)...")

    final_model = models[best_model_name]
    final_pipeline = Pipeline(steps=[("preprocessor", preprocessor), ("regressor", final_model)])
    final_pipeline.fit(X_train, y_train)

    final_preds = final_pipeline.predict(X_test)
    record_eval(f"{best_model_name} (Full)", y_test, final_preds)

    os.makedirs(REPORTS_DIR, exist_ok=True)
    pd.DataFrame(results).sort_values("MAE").to_csv(os.path.join(REPORTS_DIR, "model_comparison.csv"), index=False)

    if hasattr(final_pipeline.named_steps["regressor"], "feature_importances_"):
        importances = final_pipeline.named_steps["regressor"].feature_importances_
        ohe_cats = (
            final_pipeline.named_steps["preprocessor"]
            .named_transformers_["cat"]
            .named_steps["onehot"]
            .get_feature_names_out(categorical_features)
        )
        all_features = numeric_features + list(ohe_cats)
        feat_imp_df = pd.DataFrame({"Feature": all_features, "Importance": importances}).sort_values(
            "Importance", ascending=False
        )
        feat_imp_df.to_csv(os.path.join(REPORTS_DIR, "feature_importance.csv"), index=False)
        print("Top 10 feature importances:")
        print(feat_imp_df.head(10).to_string(index=False))

    os.makedirs(MODELS_DIR, exist_ok=True)
    model_path = os.path.join(MODELS_DIR, "civic_resolution_model.pkl")
    joblib.dump(final_pipeline, model_path)

    with open(os.path.join(MODELS_DIR, "feature_columns.json"), "w", encoding="utf-8") as f:
        json.dump({"numeric": numeric_features, "categorical": categorical_features}, f, indent=2)

    print(f"Model saved to {model_path}")


if __name__ == "__main__":
    train_and_evaluate()
