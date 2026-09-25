import os
import pandas as pd
import numpy as np

DATA_DIR = '../dataset'
REPORTS_DIR = 'reports'

print("Loading mapping...")
mapping_df = pd.read_csv(os.path.join(REPORTS_DIR, '311_to_civic_category_mapping.csv'))

# Columns we explicitly want to pull text from (case-insensitive substring match)
VALID_TEXT_COLS = [
    'type of service request',
    'service request type',
    'what type of surface is the graffiti on',
    'where is the graffiti located',
    'where is the debris located',
    'location of trees',
    'nature of this code violation',
    'vehicle make/model'
]

# We don't want fields like 'current activity' or 'most recent action' due to leakage.

dataset_records = []
MAX_SAMPLES_PER_FILE = 20000  # Cap samples per file to keep dataset size manageable for local DistilBERT training

print("Processing raw CSVs...")
for _, row in mapping_df.iterrows():
    file_name = row['source_dataset']
    category = row['primary_category']
    file_path = os.path.join(DATA_DIR, file_name)
    
    if not os.path.exists(file_path):
        continue
        
    print(f"Processing {file_name} -> {category}...")
    try:
        # Read chunked to save memory
        chunks = pd.read_csv(file_path, chunksize=50000, low_memory=False)
        extracted_texts = []
        
        for chunk in chunks:
            # Find columns that match our valid text columns
            cols_to_use = []
            for col in chunk.columns:
                if any(v in col.lower() for v in VALID_TEXT_COLS):
                    cols_to_use.append(col)
                    
            if not cols_to_use:
                continue
                
            # Drop empty rows across these columns
            chunk_subset = chunk[cols_to_use].dropna(how='all').astype(str)
            
            # Concatenate the text
            def concat_row(r):
                valid_vals = [val.strip() for val in r.values if val.strip() != 'nan' and val.strip() != '']
                return '. '.join(valid_vals)
                
            chunk_texts = chunk_subset.apply(concat_row, axis=1)
            
            # Filter out empty strings
            valid_texts = [t for t in chunk_texts.tolist() if t]
            extracted_texts.extend(valid_texts)
            
            if len(extracted_texts) >= MAX_SAMPLES_PER_FILE:
                break
                
        # We do NOT strictly deduplicate, because many raw records share identical simple strings (e.g. "Alley Light Out")
        # Removing duplicates destroys the representation of classes that lack varied descriptions.
        # Instead, we just take up to MAX_SAMPLES_PER_FILE records.
        if len(extracted_texts) > MAX_SAMPLES_PER_FILE:
            # Randomly sample to downsize while maintaining the real distribution of that file
            extracted_texts = pd.Series(extracted_texts).sample(n=MAX_SAMPLES_PER_FILE, random_state=42).tolist()
            
        for text in extracted_texts:
            dataset_records.append({
                'text': text,
                'primary_category': category,
                'source_dataset': file_name,
                'source_service_request_type': row['source_service_request_type']
            })
                
    except Exception as e:
        print(f"Error processing {file_name}: {e}")

print(f"Total dataset size: {len(dataset_records)} records")

final_df = pd.DataFrame(dataset_records)
# Shuffle
final_df = final_df.sample(frac=1, random_state=42).reset_index(drop=True)

out_path = os.path.join(REPORTS_DIR, 'classification_dataset.csv')
final_df.to_csv(out_path, index=False)
print(f"Saved to {out_path}")

# Class distribution
dist = final_df['primary_category'].value_counts().reset_index()
dist.columns = ['category', 'record_count']
dist['percentage'] = (dist['record_count'] / len(final_df)) * 100
dist.to_csv(os.path.join(REPORTS_DIR, 'class_distribution.csv'), index=False)
print("Saved class distribution.")
