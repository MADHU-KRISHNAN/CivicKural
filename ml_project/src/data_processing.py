import os
import glob
import pandas as pd
import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq

DATASET_DIR = "../dataset"
REPORTS_DIR = "../ml_project/reports"
DATA_PROCESSED_DIR = "../ml_project/data/processed"

def generate_inventory():
    print("Generating dataset inventory...")
    csv_files = glob.glob(os.path.join(DATASET_DIR, "*.csv"))
    
    inventory_data = []
    
    for f in csv_files:
        filename = os.path.basename(f)
        file_size_mb = os.path.getsize(f) / (1024 * 1024)
        
        # Read a small chunk to infer schema
        try:
            sample_df = pd.read_csv(f, nrows=1000, low_memory=False)
            columns = list(sample_df.columns)
            
            # Count total rows efficiently
            row_count = sum(1 for _ in open(f, 'rb')) - 1 # Subtract header
            
            # Identify columns
            cols_lower = [c.lower() for c in columns]
            
            creation_date_col = next((c for c in columns if c.lower() in ['creation date', 'date received', 'date service request was received']), None)
            completion_date_col = next((c for c in columns if c.lower() in ['completion date', 'closed date']), None)
            status_col = next((c for c in columns if c.lower() in ['status']), None)
            service_request_type_col = next((c for c in columns if c.lower() in ['type of service request', 'service request type']), None)
            location_cols = [c for c in columns if c.lower() in ['latitude', 'longitude', 'x coordinate', 'y coordinate', 'zip code', 'ward', 'police district', 'community area']]
            
            # Missing value percentage in sample
            missing_pct = sample_df.isnull().mean().mean() * 100
            
            usable_for_target = "YES" if creation_date_col and completion_date_col else "NO"
            
            inventory_data.append({
                "Dataset": filename,
                "File Size (MB)": round(file_size_mb, 2),
                "Rows": row_count,
                "Columns": len(columns),
                "Creation Date Col": creation_date_col,
                "Completion Date Col": completion_date_col,
                "Status Col": status_col,
                "Service Request Type Col": service_request_type_col,
                "Location Fields": ", ".join(location_cols),
                "Missing % (Sample)": round(missing_pct, 2),
                "Usable for Target": usable_for_target,
                "All Columns": ", ".join(columns)
            })
            
        except Exception as e:
            print(f"Error processing {filename}: {e}")
            
    df_inventory = pd.DataFrame(inventory_data)
    df_inventory.to_csv(os.path.join(REPORTS_DIR, "dataset_inventory.csv"), index=False)
    
    # Generate Markdown
    md_content = "# Dataset Inventory\n\n"
    md_content += "| Dataset | Size (MB) | Rows | Columns | Creation Date | Completion Date | Usable for Target |\n"
    md_content += "|---|---:|---:|---:|---|---|---|\n"
    for _, row in df_inventory.iterrows():
        md_content += f"| {row['Dataset']} | {row['File Size (MB)']} | {row['Rows']} | {row['Columns']} | {row['Creation Date Col']} | {row['Completion Date Col']} | {row['Usable for Target']} |\n"
        
    with open(os.path.join(REPORTS_DIR, "dataset_inventory.md"), "w") as f:
        f.write(md_content)
        
    print(f"Inventory saved to {REPORTS_DIR}/dataset_inventory.csv and .md")
    return df_inventory

def standardize_and_clean(df_inventory):
    print("Starting chunked data processing...")
    output_parquet = os.path.join(DATA_PROCESSED_DIR, "cleaned_311.parquet")
    
    chunk_size = 100000
    total_processed = 0
    total_valid = 0
    total_removed = 0
    
    parquet_writer = None
    
    schema_map = {
        'creation_date': ['creation date', 'date received', 'date service request was received'],
        'completion_date': ['completion date', 'closed date'],
        'status': ['status'],
        'service_request_type': ['type of service request', 'service request type'],
        'service_request_number': ['service request number'],
        'zip_code': ['zip code', 'zip'],
        'ward': ['ward'],
        'police_district': ['police district'],
        'community_area': ['community area'],
        'latitude': ['latitude'],
        'longitude': ['longitude']
    }
    
    def map_columns(df):
        mapped_df = pd.DataFrame()
        cols_lower = {c.lower(): c for c in df.columns}
        
        for std_col, variants in schema_map.items():
            for v in variants:
                if v in cols_lower:
                    mapped_df[std_col] = df[cols_lower[v]]
                    break
        return mapped_df

    target_stats = []
    
    for _, row in df_inventory.iterrows():
        if row['Usable for Target'] == "NO":
            print(f"Skipping {row['Dataset']} (No completion date)")
            continue
            
        filename = row['Dataset']
        filepath = os.path.join(DATASET_DIR, filename)
        
        print(f"Processing {filename}...")
        
        # Determine issue category from filename
        issue_category = filename.replace('311-service-requests-', '').replace('.csv', '').replace('-', '_')
        
        try:
            for chunk in pd.read_csv(filepath, chunksize=chunk_size, low_memory=False):
                total_processed += len(chunk)
                
                # Map columns
                std_chunk = map_columns(chunk)
                
                # Add category
                std_chunk['issue_category'] = issue_category
                
                # Parse dates
                if 'creation_date' in std_chunk.columns and 'completion_date' in std_chunk.columns:
                    std_chunk['creation_date'] = pd.to_datetime(std_chunk['creation_date'], errors='coerce')
                    std_chunk['completion_date'] = pd.to_datetime(std_chunk['completion_date'], errors='coerce')
                    
                    # Drop invalid dates
                    valid_dates = std_chunk['creation_date'].notna() & std_chunk['completion_date'].notna()
                    std_chunk = std_chunk[valid_dates]
                    
                    # Calculate target
                    std_chunk['resolution_time_days'] = (std_chunk['completion_date'] - std_chunk['creation_date']).dt.total_seconds() / (24 * 3600)
                    
                    # Filter negative durations
                    valid_durations = std_chunk['resolution_time_days'] >= 0
                    std_chunk = std_chunk[valid_durations]
                    
                    if len(std_chunk) > 0:
                        total_valid += len(std_chunk)
                        target_stats.append(std_chunk['resolution_time_days'].values)
                        
                        # Remove leakage columns
                        leakage_cols = ['status', 'completion_date']
                        final_chunk = std_chunk.drop(columns=[c for c in leakage_cols if c in std_chunk.columns])
                        
                        # Ensure consistent types
                        float_cols = ['zip_code', 'ward', 'police_district', 'community_area', 'latitude', 'longitude']
                        for c in float_cols:
                            if c in final_chunk.columns:
                                final_chunk[c] = final_chunk[c].astype(float)
                        
                        # Reset index to avoid __index_level_0__ schema mismatches
                        final_chunk = final_chunk.reset_index(drop=True)
                        
                        table = pa.Table.from_pandas(final_chunk)
                        if parquet_writer is None:
                            parquet_writer = pq.ParquetWriter(output_parquet, table.schema)
                        parquet_writer.write_table(table)
                        
        except Exception as e:
            print(f"Error processing {filename}: {e}")

    if parquet_writer:
        parquet_writer.close()
        
    total_removed = total_processed - total_valid
    
    print(f"Processing complete. Valid records: {total_valid}, Removed: {total_removed}")
    
    # Target Analysis
    if target_stats:
        all_targets = np.concatenate(target_stats)
        
        analysis = {
            "total_raw_records": total_processed,
            "records_with_valid_target": total_valid,
            "records_removed": total_removed,
            "removal_percentage": round((total_removed / total_processed * 100) if total_processed > 0 else 0, 2),
            "minimum_resolution_time": np.min(all_targets),
            "mean": np.mean(all_targets),
            "median": np.median(all_targets),
            "std_dev": np.std(all_targets),
            "p75": np.percentile(all_targets, 75),
            "p90": np.percentile(all_targets, 90),
            "p95": np.percentile(all_targets, 95),
            "p99": np.percentile(all_targets, 99),
            "maximum": np.max(all_targets)
        }
        
        pd.DataFrame([analysis]).to_csv(os.path.join(REPORTS_DIR, "target_analysis.csv"), index=False)
        print("Target analysis saved.")
    else:
        print("No valid target data found.")

if __name__ == "__main__":
    inventory = generate_inventory()
    standardize_and_clean(inventory)
