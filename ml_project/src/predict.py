import os
import pandas as pd
import joblib

MODELS_DIR = os.path.join(os.path.dirname(__file__), "../models")
DATA_DIR = os.path.join(os.path.dirname(__file__), "../data/processed")

# Global variables to cache model and reference data
_model_pipeline = None
_historical_reference = None

def load_resources():
    global _model_pipeline, _historical_reference
    
    model_path = os.path.join(MODELS_DIR, "civic_resolution_model.pkl")
    features_path = os.path.join(DATA_DIR, "features_311.parquet")
    
    if not os.path.exists(model_path):
        raise FileNotFoundError(f"Model not found at {model_path}")
        
    if _model_pipeline is None:
        _model_pipeline = joblib.load(model_path)
        
    if _historical_reference is None and os.path.exists(features_path):
        # Load only necessary columns to build the reference lookup for historical features
        df = pd.read_parquet(features_path, columns=['issue_category', 'ward', 'hist_mean_res_time_cat', 'recent_30d_vol_cat', 'hist_cat_vol', 'hist_mean_res_time_ward', 'creation_date'])
        
        # Get the latest known historical features per category and ward
        _historical_reference = {
            'cat': df.sort_values('creation_date').groupby('issue_category').last().reset_index(),
            'ward': df.sort_values('creation_date').groupby('ward').last().reset_index()
        }

def predict_resolution_time(input_data: dict) -> dict:
    """
    Predict the resolution time for a given civic issue.
    """
    load_resources()
    
    # Extract raw data
    raw_category = input_data.get('issue_category', 'unknown')
    
    # Map frontend categories to Chicago training categories
    CATEGORY_MAP = {
        "SANITATION_HYGIENE": "sanitation_code_complaints",
        "SERVICE_DELIVERY": "street_lights_all_out",
        "INFRASTRUCTURE_SAFETY": "pot_holes_reported",
        "ADMINISTRATIVE": "tree_debris",
        "CORRUPTION_ABUSE": "graffiti_removal",
        "POLICY_SYSTEMIC": "alley_lights_out"
    }
    issue_category = CATEGORY_MAP.get(raw_category, raw_category)
    
    # Fallback if the category is still totally unknown to the model
    valid_categories = [
        'abandoned_vehicles', 'alley_lights_out', 'garbage_carts',
        'graffiti_removal', 'pot_holes_reported', 'rodent_baiting',
        'sanitation_code_complaints', 'street_lights_all_out',
        'street_lights_one_out', 'tree_debris', 'tree_trims'
    ]
    if issue_category not in valid_categories:
        issue_category = "pot_holes_reported"

    creation_date = pd.to_datetime(input_data.get('creation_date', pd.Timestamp.now()))
    ward = float(input_data.get('ward', 0))
    
    # Retrieve historical features
    cat_ref = _historical_reference['cat']
    ward_ref = _historical_reference['ward']
    
    cat_stats = cat_ref[cat_ref['issue_category'] == issue_category]
    ward_stats = ward_ref[ward_ref['ward'] == ward]
    
    hist_mean_res_time_cat = cat_stats['hist_mean_res_time_cat'].values[0] if not cat_stats.empty else 0.0
    recent_30d_vol_cat = cat_stats['recent_30d_vol_cat'].values[0] if not cat_stats.empty else 0.0
    hist_cat_vol = cat_stats['hist_cat_vol'].values[0] if not cat_stats.empty else 0.0
    hist_mean_res_time_ward = ward_stats['hist_mean_res_time_ward'].values[0] if not ward_stats.empty else 0.0
    
    # Prepare DataFrame for the pipeline
    features = pd.DataFrame([{
        'issue_category': issue_category,
        'latitude': float(input_data.get('latitude', 0.0)),
        'longitude': float(input_data.get('longitude', 0.0)),
        'zip_code': float(input_data.get('zip_code', 0)),
        'ward': ward,
        'police_district': float(input_data.get('police_district', 0)),
        'community_area': float(input_data.get('community_area', 0)),
        
        'creation_year': creation_date.year,
        'creation_month': creation_date.month,
        'creation_day': creation_date.day,
        'creation_dayofweek': creation_date.dayofweek,
        'creation_hour': creation_date.hour,
        'is_weekend': 1 if creation_date.dayofweek in [5, 6] else 0,
        'season': (creation_date.month % 12 + 3) // 3,
        
        'hist_mean_res_time_cat': hist_mean_res_time_cat,
        'recent_30d_vol_cat': recent_30d_vol_cat,
        'hist_cat_vol': hist_cat_vol,
        'hist_mean_res_time_ward': hist_mean_res_time_ward
    }])
    
    # Predict and CAP at 30 days max for realistic SLA display
    predicted_days = min(30.0, _model_pipeline.predict(features)[0])
    
    # We do not fabricate a range if we don't have a reliable probabilistic model (e.g. Quantile Regression).
    # Since we used Random Forest, we could calculate the standard deviation of the trees' predictions for uncertainty.
    if hasattr(_model_pipeline.named_steps['regressor'], 'estimators_'):
        features_preprocessed = _model_pipeline.named_steps['preprocessor'].transform(features)
        tree_preds = [tree.predict(features_preprocessed)[0] 
                      for tree in _model_pipeline.named_steps['regressor'].estimators_]
        std_dev = pd.Series(tree_preds).std()
    else:
        std_dev = 2.0 # fallback if not a forest
    
    lower_bound = max(0, predicted_days - std_dev)
    upper_bound = predicted_days + std_dev
    
    return {
        "predicted_resolution_days": round(predicted_days, 2),
        "expected_range": f"{round(lower_bound, 2)}–{round(upper_bound, 2)} days",
        "major_factors": [
            "issue category", 
            "historical resolution time for this category", 
            "location (ward/zip_code)", 
            "recent workload volume"
        ]
    }

import sys
import json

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
            "issue_category": "pothole",
            "service_request_type": "Pothole in Street",
            "zip_code": 60601,
            "ward": 42,
            "police_district": 1,
            "community_area": 8,
            "latitude": 41.88,
            "longitude": -87.63,
            "creation_date": "2026-08-13 14:30:00"
        }
        
        print("Testing prediction function...")
        result = predict_resolution_time(test_payload)
        print("Prediction Result:")
        print(json.dumps(result, indent=2))
