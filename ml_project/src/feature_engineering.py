import os
import pandas as pd
import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import matplotlib.pyplot as plt
import seaborn as sns

PROCESSED_DIR = "../ml_project/data/processed"
REPORTS_DIR = "../ml_project/reports"
FIG_DIR = os.path.join(REPORTS_DIR, "figures")

def extract_time_features(df):
    print("Extracting time features...")
    df['creation_year'] = df['creation_date'].dt.year
    df['creation_month'] = df['creation_date'].dt.month
    df['creation_day'] = df['creation_date'].dt.day
    df['creation_dayofweek'] = df['creation_date'].dt.dayofweek
    df['creation_hour'] = df['creation_date'].dt.hour
    df['is_weekend'] = df['creation_dayofweek'].isin([5, 6]).astype(int)
    
    # Season: 1 (Winter) to 4 (Autumn)
    df['season'] = (df['creation_month'] % 12 + 3) // 3
    
    return df

def generate_historical_features(df):
    print("Generating strictly chronological historical features...")
    
    # Create date column for joining safely
    df['date'] = df['creation_date'].dt.normalize()
    
    # 1. Historical stats by category
    daily_cat = df.groupby(['date', 'issue_category']).agg(
        daily_cat_vol=('resolution_time_days', 'count'),
        daily_cat_sum=('resolution_time_days', 'sum')
    ).reset_index()
    
    # Create a full date range for each category to ensure rolling windows are accurate even with missing days
    all_dates = pd.date_range(start=df['date'].min(), end=df['date'].max(), freq='D')
    categories = df['issue_category'].unique()
    idx = pd.MultiIndex.from_product([all_dates, categories], names=['date', 'issue_category'])
    daily_cat_full = pd.DataFrame(index=idx).reset_index()
    
    daily_cat = pd.merge(daily_cat_full, daily_cat, on=['date', 'issue_category'], how='left').fillna(0)
    daily_cat = daily_cat.sort_values(['issue_category', 'date'])
    
    # Shift by 1 day to prevent leakage!
    daily_cat['shifted_vol'] = daily_cat.groupby('issue_category')['daily_cat_vol'].shift(1).fillna(0)
    daily_cat['shifted_sum'] = daily_cat.groupby('issue_category')['daily_cat_sum'].shift(1).fillna(0)
    
    # Expanding sum to get historical average (expanding mean)
    daily_cat['cum_vol'] = daily_cat.groupby('issue_category')['shifted_vol'].cumsum()
    daily_cat['cum_sum'] = daily_cat.groupby('issue_category')['shifted_sum'].cumsum()
    daily_cat['hist_mean_res_time_cat'] = (daily_cat['cum_sum'] / daily_cat['cum_vol'].replace(0, np.nan)).fillna(0)
    
    # Rolling 30 days
    daily_cat['recent_30d_vol_cat'] = daily_cat.groupby('issue_category')['shifted_vol'].rolling(window=30, min_periods=1).sum().reset_index(0, drop=True)
    
    # Keep only what we need to merge
    hist_cat_features = daily_cat[['date', 'issue_category', 'hist_mean_res_time_cat', 'recent_30d_vol_cat', 'cum_vol']]
    hist_cat_features = hist_cat_features.rename(columns={'cum_vol': 'hist_cat_vol'})
    
    # Merge back
    df = pd.merge(df, hist_cat_features, on=['date', 'issue_category'], how='left')
    
    # 2. Historical stats by Ward
    daily_ward = df.groupby(['date', 'ward']).agg(
        daily_ward_vol=('resolution_time_days', 'count'),
        daily_ward_sum=('resolution_time_days', 'sum')
    ).reset_index()
    
    daily_ward['shifted_vol'] = daily_ward.groupby('ward')['daily_ward_vol'].shift(1).fillna(0)
    daily_ward['shifted_sum'] = daily_ward.groupby('ward')['daily_ward_sum'].shift(1).fillna(0)
    daily_ward['cum_vol'] = daily_ward.groupby('ward')['shifted_vol'].cumsum()
    daily_ward['cum_sum'] = daily_ward.groupby('ward')['shifted_sum'].cumsum()
    daily_ward['hist_mean_res_time_ward'] = (daily_ward['cum_sum'] / daily_ward['cum_vol'].replace(0, np.nan)).fillna(0)
    
    hist_ward_features = daily_ward[['date', 'ward', 'hist_mean_res_time_ward']]
    df = pd.merge(df, hist_ward_features, on=['date', 'ward'], how='left')
    
    # Fill NAs for early dates
    df.fillna({'hist_mean_res_time_cat': 0, 'recent_30d_vol_cat': 0, 'hist_cat_vol': 0, 'hist_mean_res_time_ward': 0}, inplace=True)
    
    df.drop(columns=['date'], inplace=True)
    return df

def generate_eda(df):
    print("Generating EDA visualizations...")
    os.makedirs(FIG_DIR, exist_ok=True)
    
    # 1. Overall resolution-time distribution
    plt.figure(figsize=(10, 6))
    sns.histplot(df[df['resolution_time_days'] <= 30]['resolution_time_days'], bins=30, kde=True)
    plt.title('Overall Resolution Time Distribution (Capped at 30 days)')
    plt.xlabel('Resolution Time (Days)')
    plt.ylabel('Frequency')
    plt.savefig(os.path.join(FIG_DIR, '01_overall_distribution.png'))
    plt.close()
    
    # 2. Resolution-time box plot by category
    plt.figure(figsize=(14, 8))
    sns.boxplot(data=df[df['resolution_time_days'] <= 30], x='issue_category', y='resolution_time_days')
    plt.xticks(rotation=45, ha='right')
    plt.title('Resolution Time by Issue Category (Capped at 30 days)')
    plt.tight_layout()
    plt.savefig(os.path.join(FIG_DIR, '02_boxplot_category.png'))
    plt.close()
    
    # 3. Median resolution time by issue category
    plt.figure(figsize=(12, 6))
    median_times = df.groupby('issue_category')['resolution_time_days'].median().sort_values(ascending=False)
    median_times.plot(kind='bar', color='skyblue')
    plt.title('Median Resolution Time by Issue Category')
    plt.ylabel('Median Days')
    plt.xticks(rotation=45, ha='right')
    plt.tight_layout()
    plt.savefig(os.path.join(FIG_DIR, '03_median_by_category.png'))
    plt.close()
    
    # 4. Complaint count by issue category
    plt.figure(figsize=(12, 6))
    counts = df['issue_category'].value_counts()
    counts.plot(kind='bar', color='coral')
    plt.title('Complaint Volume by Issue Category')
    plt.ylabel('Count')
    plt.xticks(rotation=45, ha='right')
    plt.tight_layout()
    plt.savefig(os.path.join(FIG_DIR, '04_volume_by_category.png'))
    plt.close()

def main():
    input_file = os.path.join(PROCESSED_DIR, "cleaned_311.parquet")
    output_file = os.path.join(PROCESSED_DIR, "features_311.parquet")
    
    print(f"Loading {input_file}...")
    df = pd.read_parquet(input_file)
    
    df = extract_time_features(df)
    df = generate_historical_features(df)
    generate_eda(df)
    
    print(f"Saving final modeling dataset to {output_file}...")
    table = pa.Table.from_pandas(df)
    pq.write_table(table, output_file)
    print("Feature engineering complete!")

if __name__ == "__main__":
    main()
