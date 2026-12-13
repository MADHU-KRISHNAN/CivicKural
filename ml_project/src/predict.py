import os
import sys
import json
import math
import pandas as pd
import joblib

ML_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(ML_ROOT, "models")
DATA_DIR = os.path.join(ML_ROOT, "data", "processed")

_model_pipeline = None
_historical_reference = None


def load_resources():
    global _model_pipeline, _historical_reference

    model_path = os.path.join(MODELS_DIR, "civic_resolution_model.pkl")
    features_path = os.path.join(DATA_DIR, "features_311.parquet")
    cache_path = os.path.join(MODELS_DIR, "historical_reference_stats.json")

    if not os.path.exists(model_path):
        raise FileNotFoundError(f"Model not found at {model_path}")

    if _model_pipeline is None:
        _model_pipeline = joblib.load(model_path)

    if _historical_reference is None:
        cache_valid = (
            os.path.exists(cache_path)
            and (
                not os.path.exists(features_path)
                or os.path.getmtime(cache_path) >= os.path.getmtime(features_path)
            )
        )
        if cache_valid:
            with open(cache_path, "r", encoding="utf-8") as f:
                _historical_reference = json.load(f)
        elif os.path.exists(features_path):
            ref_cols = [
                "issue_category",
                "ward",
                "hist_mean_res_time_cat",
                "recent_90d_mean_res_time_cat",
                "recent_7d_vol_cat",
                "recent_30d_vol_cat",
                "hist_cat_vol",
                "recent_30d_vol_ward",
                "hist_mean_res_time_ward",
                "creation_date",
            ]
            df = pd.read_parquet(features_path, columns=ref_cols)
            df_sorted = df.sort_values("creation_date")
            cat_last = df_sorted.groupby("issue_category").last()
            ward_last = df_sorted.groupby("ward").last()
            _historical_reference = {
                "cat": {
                    str(cat): {
                        "hist_mean_res_time_cat": float(row["hist_mean_res_time_cat"]),
                        "recent_90d_mean_res_time_cat": float(row["recent_90d_mean_res_time_cat"]),
                        "recent_7d_vol_cat": float(row["recent_7d_vol_cat"]),
                        "recent_30d_vol_cat": float(row["recent_30d_vol_cat"]),
                        "hist_cat_vol": float(row["hist_cat_vol"]),
                    }
                    for cat, row in cat_last.iterrows()
                },
                "ward": {
                    str(float(w)): {
                        "recent_30d_vol_ward": float(row["recent_30d_vol_ward"]),
                        "hist_mean_res_time_ward": float(row["hist_mean_res_time_ward"]),
                    }
                    for w, row in ward_last.iterrows()
                },
            }
            os.makedirs(MODELS_DIR, exist_ok=True)
            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump(_historical_reference, f, indent=2)


def predict_resolution_time(input_data: dict) -> dict:
    """
    Predict the resolution time for a given civic issue using year-agnostic,
    zero-leakage temporal, spatial, and historical workload features.
    """
    load_resources()

    raw_category = input_data.get("issue_category", "unknown")

    CATEGORY_MAP = {
        "SANITATION_HYGIENE": "sanitation_code_complaints",
        "SERVICE_DELIVERY": "street_lights_all_out",
        "INFRASTRUCTURE_SAFETY": "pot_holes_reported",
        "ADMINISTRATIVE": "tree_debris",
        "CORRUPTION_ABUSE": "graffiti_removal",
        "POLICY_SYSTEMIC": "alley_lights_out",
    }
    issue_category = CATEGORY_MAP.get(raw_category, raw_category)

    valid_categories = [
        "abandoned_vehicles",
        "alley_lights_out",
        "garbage_carts",
        "graffiti_removal",
        "pot_holes_reported",
        "rodent_baiting",
        "sanitation_code_complaints",
        "street_lights_all_out",
        "street_lights_one_out",
        "tree_debris",
        "tree_trims",
    ]
    if issue_category not in valid_categories:
        issue_category = "pot_holes_reported"

    creation_date = pd.to_datetime(input_data.get("creation_date", pd.Timestamp.now()))
    ward = float(input_data.get("ward", 0))

    hist_mean_res_time_cat = 0.0
    recent_90d_mean_res_time_cat = 0.0
    recent_7d_vol_cat = 0.0
    recent_30d_vol_cat = 0.0
    hist_cat_vol = 0.0
    recent_30d_vol_ward = 0.0
    hist_mean_res_time_ward = 0.0

    if _historical_reference is not None:
        cat_stats = _historical_reference.get("cat", {}).get(str(issue_category))
        ward_stats = _historical_reference.get("ward", {}).get(str(float(ward)))

        if cat_stats:
            hist_mean_res_time_cat = float(cat_stats.get("hist_mean_res_time_cat", 0.0))
            recent_90d_mean_res_time_cat = float(cat_stats.get("recent_90d_mean_res_time_cat", 0.0))
            recent_7d_vol_cat = float(cat_stats.get("recent_7d_vol_cat", 0.0))
            recent_30d_vol_cat = float(cat_stats.get("recent_30d_vol_cat", 0.0))
            hist_cat_vol = float(cat_stats.get("hist_cat_vol", 0.0))
        if ward_stats:
            recent_30d_vol_ward = float(ward_stats.get("recent_30d_vol_ward", 0.0))
            hist_mean_res_time_ward = float(ward_stats.get("hist_mean_res_time_ward", 0.0))

    month = creation_date.month
    dow = creation_date.dayofweek
    hour = creation_date.hour

    features = pd.DataFrame(
        [
            {
                "issue_category": issue_category,
                "latitude": float(input_data.get("latitude", 0.0)),
                "longitude": float(input_data.get("longitude", 0.0)),
                "zip_code": float(input_data.get("zip_code", 0)),
                "ward": ward,
                "police_district": float(input_data.get("police_district", 0)),
                "community_area": float(input_data.get("community_area", 0)),
                "creation_month": month,
                "creation_day": creation_date.day,
                "creation_dayofweek": dow,
                "creation_hour": hour,
                "is_weekend": 1 if dow in [5, 6] else 0,
                "season": (month % 12 + 3) // 3,
                "month_sin": math.sin(2 * math.pi * month / 12.0),
                "month_cos": math.cos(2 * math.pi * month / 12.0),
                "dow_sin": math.sin(2 * math.pi * dow / 7.0),
                "dow_cos": math.cos(2 * math.pi * dow / 7.0),
                "hour_sin": math.sin(2 * math.pi * hour / 24.0),
                "hour_cos": math.cos(2 * math.pi * hour / 24.0),
                "hist_mean_res_time_cat": hist_mean_res_time_cat,
                "recent_90d_mean_res_time_cat": recent_90d_mean_res_time_cat,
                "recent_7d_vol_cat": recent_7d_vol_cat,
                "recent_30d_vol_cat": recent_30d_vol_cat,
                "hist_cat_vol": hist_cat_vol,
                "recent_30d_vol_ward": recent_30d_vol_ward,
                "hist_mean_res_time_ward": hist_mean_res_time_ward,
            }
        ]
    )

    raw_pred = float(_model_pipeline.predict(features)[0])
    predicted_days = max(0.2, min(30.0, raw_pred))

    if hasattr(_model_pipeline.named_steps["regressor"], "estimators_"):
        features_preprocessed = _model_pipeline.named_steps["preprocessor"].transform(features)
        tree_preds = [
            tree.predict(features_preprocessed)[0]
            for tree in _model_pipeline.named_steps["regressor"].estimators_
        ]
        std_dev = float(pd.Series(tree_preds).std())
    else:
        std_dev = 2.0

    lower_bound = max(0.0, predicted_days - std_dev)
    upper_bound = predicted_days + std_dev

    return {
        "predicted_resolution_days": round(predicted_days, 2),
        "expected_range": f"{round(lower_bound, 2)}–{round(upper_bound, 2)} days",
        "major_factors": [
            "issue category",
            "completion-verified historical category resolution time",
            "location (ward/zip_code)",
            "recent 7d/30d workload volume",
        ],
    }


if __name__ == "__main__":
    if len(sys.argv) > 1:
        try:
            payload = json.loads(sys.argv[1])
            result = predict_resolution_time(payload)
            print(json.dumps(result))
        except Exception as e:
            print(json.dumps({"error": str(e)}))
    else:
        test_payload = {
            "issue_category": "INFRASTRUCTURE_SAFETY",
            "zip_code": 60601,
            "ward": 42,
            "police_district": 1,
            "community_area": 8,
            "latitude": 41.88,
            "longitude": -87.63,
            "creation_date": "2026-08-13 14:30:00",
        }
        print("Testing prediction function...")
        print(json.dumps(predict_resolution_time(test_payload), indent=2))
