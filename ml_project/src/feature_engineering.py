import os
import pandas as pd
import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import matplotlib.pyplot as plt
import seaborn as sns

ML_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PROCESSED_DIR = os.path.join(ML_ROOT, "data", "processed")
REPORTS_DIR = os.path.join(ML_ROOT, "reports")
FIG_DIR = os.path.join(REPORTS_DIR, "figures")


def extract_time_features(df):
    """
    Extract strictly year-agnostic cyclic & calendar temporal features available at submission time.
    Deliberately excludes creation_year to prevent snapshot-horizon leakage and deployment drift.
    """
    print("Extracting year-agnostic cyclic temporal features...")
    df["creation_month"] = df["creation_date"].dt.month
    df["creation_day"] = df["creation_date"].dt.day
    df["creation_dayofweek"] = df["creation_date"].dt.dayofweek
    df["creation_hour"] = df["creation_date"].dt.hour
    df["is_weekend"] = df["creation_dayofweek"].isin([5, 6]).astype(int)
    df["season"] = (df["creation_month"] % 12 + 3) // 3

    # Cyclic encodings
    df["month_sin"] = np.sin(2 * np.pi * df["creation_month"] / 12.0)
    df["month_cos"] = np.cos(2 * np.pi * df["creation_month"] / 12.0)
    df["dow_sin"] = np.sin(2 * np.pi * df["creation_dayofweek"] / 7.0)
    df["dow_cos"] = np.cos(2 * np.pi * df["creation_dayofweek"] / 7.0)
    df["hour_sin"] = np.sin(2 * np.pi * df["creation_hour"] / 24.0)
    df["hour_cos"] = np.cos(2 * np.pi * df["creation_hour"] / 24.0)

    return df


def generate_historical_features(df):
    """
    Generate zero-leakage chronological features:
    1. Submission workload volumes (recent_7d_vol_cat, recent_30d_vol_cat, hist_cat_vol, recent_30d_vol_ward)
       indexed by creation date and shifted by 1 day (up to T-1).
    2. Outcome-based resolution averages (hist_mean_res_time_cat, recent_90d_mean_res_time_cat, hist_mean_res_time_ward)
       indexed strictly by COMPLETION date and shifted by 1 day so day T only sees tickets
       actually completed on or before T-1 (eliminating future-outcome leakage).
    """
    print("Generating zero-leakage completion-indexed & rolling workload features...")

    df["date"] = df["creation_date"].dt.normalize()
    completion_dt = df["creation_date"] + pd.to_timedelta(df["resolution_time_days"], unit="D")
    df["completion_day"] = completion_dt.dt.normalize()

    min_date = df["date"].min()
    max_date = df["date"].max()
    all_dates = pd.date_range(start=min_date, end=max_date, freq="D")
    categories = df["issue_category"].dropna().unique()

    # --- 1. Submission-time workload volumes by category (no outcome leakage) ---
    sub_cat = (
        df.groupby(["date", "issue_category"])
        .size()
        .reset_index(name="daily_sub_vol")
    )
    cat_grid = pd.DataFrame(
        index=pd.MultiIndex.from_product([all_dates, categories], names=["date", "issue_category"])
    ).reset_index()
    sub_cat = pd.merge(cat_grid, sub_cat, on=["date", "issue_category"], how="left").fillna(0)
    sub_cat = sub_cat.sort_values(["issue_category", "date"])

    sub_cat["shifted_sub_vol"] = sub_cat.groupby("issue_category")["daily_sub_vol"].shift(1).fillna(0)
    sub_cat["hist_cat_vol"] = sub_cat.groupby("issue_category")["shifted_sub_vol"].cumsum()
    sub_cat["recent_7d_vol_cat"] = (
        sub_cat.groupby("issue_category")["shifted_sub_vol"]
        .rolling(window=7, min_periods=1)
        .sum()
        .reset_index(0, drop=True)
    )
    sub_cat["recent_30d_vol_cat"] = (
        sub_cat.groupby("issue_category")["shifted_sub_vol"]
        .rolling(window=30, min_periods=1)
        .sum()
        .reset_index(0, drop=True)
    )

    # --- 2. Completion-verified historical resolution times by category ---
    comp_cat = (
        df[df["completion_day"] <= max_date]
        .groupby(["completion_day", "issue_category"])
        .agg(
            daily_comp_cnt=("resolution_time_days", "count"),
            daily_comp_sum=("resolution_time_days", "sum"),
        )
        .reset_index()
        .rename(columns={"completion_day": "date"})
    )
    comp_cat = pd.merge(cat_grid, comp_cat, on=["date", "issue_category"], how="left").fillna(0)
    comp_cat = comp_cat.sort_values(["issue_category", "date"])

    comp_cat["shifted_cnt"] = comp_cat.groupby("issue_category")["daily_comp_cnt"].shift(1).fillna(0)
    comp_cat["shifted_sum"] = comp_cat.groupby("issue_category")["daily_comp_sum"].shift(1).fillna(0)
    comp_cat["cum_cnt"] = comp_cat.groupby("issue_category")["shifted_cnt"].cumsum()
    comp_cat["cum_sum"] = comp_cat.groupby("issue_category")["shifted_sum"].cumsum()
    comp_cat["hist_mean_res_time_cat"] = (
        comp_cat["cum_sum"] / comp_cat["cum_cnt"].replace(0, np.nan)
    ).fillna(0)

    comp_cat["roll90_cnt"] = (
        comp_cat.groupby("issue_category")["shifted_cnt"]
        .rolling(window=90, min_periods=1)
        .sum()
        .reset_index(0, drop=True)
    )
    comp_cat["roll90_sum"] = (
        comp_cat.groupby("issue_category")["shifted_sum"]
        .rolling(window=90, min_periods=1)
        .sum()
        .reset_index(0, drop=True)
    )
    comp_cat["recent_90d_mean_res_time_cat"] = (
        comp_cat["roll90_sum"] / comp_cat["roll90_cnt"].replace(0, np.nan)
    ).fillna(comp_cat["hist_mean_res_time_cat"])

    cat_features = pd.merge(
        sub_cat[["date", "issue_category", "recent_7d_vol_cat", "recent_30d_vol_cat", "hist_cat_vol"]],
        comp_cat[["date", "issue_category", "hist_mean_res_time_cat", "recent_90d_mean_res_time_cat"]],
        on=["date", "issue_category"],
        how="left",
    )
    df = pd.merge(df, cat_features, on=["date", "issue_category"], how="left")

    # --- 3. Ward-level submission workload & completion-verified historical resolution time ---
    wards = df["ward"].dropna().unique()
    if len(wards) > 0:
        ward_grid = pd.DataFrame(
            index=pd.MultiIndex.from_product([all_dates, wards], names=["date", "ward"])
        ).reset_index()

        sub_ward = df.groupby(["date", "ward"]).size().reset_index(name="daily_ward_sub")
        sub_ward = pd.merge(ward_grid, sub_ward, on=["date", "ward"], how="left").fillna(0)
        sub_ward = sub_ward.sort_values(["ward", "date"])
        sub_ward["shifted_sub"] = sub_ward.groupby("ward")["daily_ward_sub"].shift(1).fillna(0)
        sub_ward["recent_30d_vol_ward"] = (
            sub_ward.groupby("ward")["shifted_sub"]
            .rolling(window=30, min_periods=1)
            .sum()
            .reset_index(0, drop=True)
        )

        comp_ward = (
            df[df["completion_day"] <= max_date]
            .groupby(["completion_day", "ward"])
            .agg(
                daily_ward_cnt=("resolution_time_days", "count"),
                daily_ward_sum=("resolution_time_days", "sum"),
            )
            .reset_index()
            .rename(columns={"completion_day": "date"})
        )
        comp_ward = pd.merge(ward_grid, comp_ward, on=["date", "ward"], how="left").fillna(0)
        comp_ward = comp_ward.sort_values(["ward", "date"])
        comp_ward["shifted_cnt"] = comp_ward.groupby("ward")["daily_ward_cnt"].shift(1).fillna(0)
        comp_ward["shifted_sum"] = comp_ward.groupby("ward")["daily_ward_sum"].shift(1).fillna(0)
        comp_ward["cum_cnt"] = comp_ward.groupby("ward")["shifted_cnt"].cumsum()
        comp_ward["cum_sum"] = comp_ward.groupby("ward")["shifted_sum"].cumsum()
        comp_ward["hist_mean_res_time_ward"] = (
            comp_ward["cum_sum"] / comp_ward["cum_cnt"].replace(0, np.nan)
        ).fillna(0)

        ward_features = pd.merge(
            sub_ward[["date", "ward", "recent_30d_vol_ward"]],
            comp_ward[["date", "ward", "hist_mean_res_time_ward"]],
            on=["date", "ward"],
            how="left",
        )
        df = pd.merge(df, ward_features, on=["date", "ward"], how="left")
    else:
        df["recent_30d_vol_ward"] = 0.0
        df["hist_mean_res_time_ward"] = 0.0

    df.fillna(
        {
            "hist_mean_res_time_cat": 0.0,
            "recent_90d_mean_res_time_cat": 0.0,
            "recent_7d_vol_cat": 0.0,
            "recent_30d_vol_cat": 0.0,
            "hist_cat_vol": 0.0,
            "recent_30d_vol_ward": 0.0,
            "hist_mean_res_time_ward": 0.0,
        },
        inplace=True,
    )

    df.drop(columns=["date", "completion_day"], inplace=True)
    return df


def generate_eda(df):
    print("Generating EDA visualizations...")
    os.makedirs(FIG_DIR, exist_ok=True)

    plt.figure(figsize=(10, 6))
    sns.histplot(df[df["resolution_time_days"] <= 30]["resolution_time_days"], bins=30, kde=True)
    plt.title("Overall Resolution Time Distribution (Capped at 30 days)")
    plt.xlabel("Resolution Time (Days)")
    plt.ylabel("Frequency")
    plt.savefig(os.path.join(FIG_DIR, "01_overall_distribution.png"))
    plt.close()

    plt.figure(figsize=(14, 8))
    sns.boxplot(data=df[df["resolution_time_days"] <= 30], x="issue_category", y="resolution_time_days")
    plt.xticks(rotation=45, ha="right")
    plt.title("Resolution Time by Issue Category (Capped at 30 days)")
    plt.tight_layout()
    plt.savefig(os.path.join(FIG_DIR, "02_boxplot_category.png"))
    plt.close()

    plt.figure(figsize=(12, 6))
    median_times = df.groupby("issue_category")["resolution_time_days"].median().sort_values(ascending=False)
    median_times.plot(kind="bar", color="skyblue")
    plt.title("Median Resolution Time by Issue Category")
    plt.ylabel("Median Days")
    plt.xticks(rotation=45, ha="right")
    plt.tight_layout()
    plt.savefig(os.path.join(FIG_DIR, "03_median_by_category.png"))
    plt.close()

    plt.figure(figsize=(12, 6))
    counts = df["issue_category"].value_counts()
    counts.plot(kind="bar", color="coral")
    plt.title("Complaint Volume by Issue Category")
    plt.ylabel("Count")
    plt.xticks(rotation=45, ha="right")
    plt.tight_layout()
    plt.savefig(os.path.join(FIG_DIR, "04_volume_by_category.png"))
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
