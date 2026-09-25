import os
import pandas as pd
import json

DATA_DIR = '../dataset'
REPORTS_DIR = 'reports'

if not os.path.exists(REPORTS_DIR):
    os.makedirs(REPORTS_DIR)

csv_files = [f for f in os.listdir(DATA_DIR) if f.endswith('.csv')]

inventory_data = []

for file in csv_files:
    file_path = os.path.join(DATA_DIR, file)
    try:
        # Read just a chunk to inspect schema
        df = pd.read_csv(file_path, nrows=100)
        
        columns = df.columns.tolist()
        # Find potential text columns
        text_cols = []
        service_req_col = None
        for col in columns:
            if df[col].dtype == 'object':
                text_cols.append(col)
                if 'type' in col.lower() and 'request' in col.lower():
                    service_req_col = col

        # Count total rows roughly by reading the file line by line
        with open(file_path, 'r', encoding='utf-8') as f:
            num_rows = sum(1 for _ in f) - 1

        unique_types = []
        if service_req_col:
            unique_types = df[service_req_col].dropna().unique().tolist()

        inventory_data.append({
            'filename': file,
            'number_of_rows': num_rows,
            'number_of_columns': len(columns),
            'text_columns': ', '.join(text_cols),
            'service_request_type_column': service_req_col,
            'unique_service_request_types': ', '.join(unique_types)
        })
    except Exception as e:
        print(f"Error processing {file}: {e}")

inventory_df = pd.DataFrame(inventory_data)
inventory_df.to_csv(os.path.join(REPORTS_DIR, 'classification_dataset_inventory.csv'), index=False)

# Create MD report
with open(os.path.join(REPORTS_DIR, 'classification_dataset_inventory.md'), 'w') as f:
    f.write("# Classification Dataset Inventory\n\n")
    f.write(inventory_df.to_markdown(index=False))

print("Created inventory reports in ml_project/reports/")
