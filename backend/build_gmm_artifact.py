"""
Build the Phase 2 GMM artifact for the CCO backend.

Run from the backend repository root:
    python build_gmm_artifact.py

This reproduces the Phase 2 notebook's final GMM procedure:
- 10 numeric features
- StandardScaler
- 4 components, full covariance
- n_init=1, max_iter=300
- random seeds 0..9; keep the model with the lowest BIC
"""
from pathlib import Path
import urllib.request

import joblib
import numpy as np
import pandas as pd
from sklearn.mixture import GaussianMixture
from sklearn.preprocessing import StandardScaler

DATA_URL = (
    "https://raw.githubusercontent.com/jooryA/SWE485-Project-Group6/"
    "main/Dataset/retail_customer_churn.csv"
)
FEATURES = [
    "purchase_frequency",
    "avg_order_value",
    "total_spent",
    "recency_days",
    "website_visits",
    "discount_usage_rate",
    "email_open_rate",
    "cart_abandonment_rate",
    "loyalty_score",
    "engagement_score",
]
PERSONAS = {
    0: "One-time Buyers",
    1: "Occasional Buyers",
    2: "Regular Buyers",
    3: "Heavy Users",
}

ROOT = Path(__file__).resolve().parent
ARTIFACT_DIR = ROOT / "artifacts"
ARTIFACT_PATH = ARTIFACT_DIR / "gmm_segments_phase2.joblib"
DATA_PATH = ROOT / "retail_customer_churn.csv"

def main():
    if not DATA_PATH.exists():
        print("Downloading the exact Phase 2 dataset...")
        urllib.request.urlretrieve(DATA_URL, DATA_PATH)

    frame = pd.read_csv(DATA_PATH)
    missing = [name for name in FEATURES if name not in frame.columns]
    if missing:
        raise ValueError(f"Dataset is missing required features: {missing}")

    X = frame[FEATURES].astype(float)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    print(f"Dataset shape: {frame.shape}; training matrix: {X_scaled.shape}")
    fits = {}
    for seed in range(10):
        model = GaussianMixture(
            n_components=4,
            covariance_type="full",
            n_init=1,
            max_iter=300,
            random_state=seed,
        ).fit(X_scaled)
        fits[seed] = model
        print(
            f"seed={seed}: BIC={model.bic(X_scaled):.3f}, "
            f"converged={model.converged_}, iterations={model.n_iter_}"
        )

    best_seed = min(fits, key=lambda seed: fits[seed].bic(X_scaled))
    model = fits[best_seed]
    labels = model.predict(X_scaled)

    # Preserve the Phase 2 notebook's ordering: ascending mean purchase frequency.
    order = list(
        pd.DataFrame({
            "label": labels,
            "frequency": frame["purchase_frequency"].to_numpy(),
        })
        .groupby("label")["frequency"]
        .mean()
        .sort_values()
        .index
    )

    artifact = {
        "preprocess": scaler,
        "gmm": model,
        "order": order,
        "features": FEATURES,
    }

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, ARTIFACT_PATH, compress=3)

    # Verify that the saved bundle reloads and returns valid probabilities.
    loaded = joblib.load(ARTIFACT_PATH)
    sample = loaded["preprocess"].transform(X.iloc[:5])
    probabilities = loaded["gmm"].predict_proba(sample)[:, loaded["order"]]
    if not np.allclose(probabilities.sum(axis=1), 1.0, atol=1e-6):
        raise RuntimeError("Saved artifact failed probability validation.")

    print("\nArtifact created successfully.")
    print(f"Best seed: {best_seed}")
    print(f"Best BIC: {model.bic(X_scaled):.3f}")
    print(f"Converged: {model.converged_}; iterations: {model.n_iter_}")
    print(f"Artifact: {ARTIFACT_PATH}")
    print(f"Artifact size: {ARTIFACT_PATH.stat().st_size / 1024 / 1024:.2f} MB")
    print("Cluster order (raw IDs, low to high purchase frequency):", order)
    print("Probability validation: passed")

if __name__ == "__main__":
    main()
