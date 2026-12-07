"""Train the one model the app serves.

Run from the cvd-ai-python folder:

    python src/train_final.py

It fits the main model of the re-evaluation (plain logistic regression, no
class balancing) on all 4,240 rows of data/raw/framingham.csv and saves it.

The pipeline is the same one evaluate_honest.py tested: build_pipeline is
imported from there, not copied. Nothing is tuned here. The saved file holds
the whole pipeline (fill missing values -> scale -> model), so the server can
pass in raw measurements and never has to scale anything itself.

The honest test scores for this pipeline are in
reports/2026-12-reevaluation/. This script does not produce a score: a model
trained on every row has no rows left to be tested on.

Outputs, both in Trained_Models/:
    chd_risk_pipeline.pkl   the fitted pipeline plus the facts the server needs
    chd_risk_pipeline.json  the same facts in a readable form (not loaded by the server)
"""

from __future__ import annotations

import json
import platform

import imblearn
import joblib
import numpy as np
import pandas as pd
import sklearn

from evaluate_honest import BINARY, CONTINUOUS, FEATURES, ML_ROOT, RAW_DATA_PATH, TARGET, build_pipeline

MODEL_PATH = ML_ROOT / "Trained_Models" / "chd_risk_pipeline.pkl"
INFO_PATH = MODEL_PATH.with_suffix(".json")
MODEL_NAME = "Logistic regression, no class balancing"


def main() -> None:
    raw = pd.read_csv(RAW_DATA_PATH)
    x, y = raw[FEATURES], raw[TARGET].astype(int)

    pipeline = build_pipeline("Logistic Regression", "none")
    pipeline.fit(x, y)

    # The values the pipeline puts in when an input is missing, read back from
    # the fitted pipeline so the server can tell the user what was used.
    fill = pipeline.named_steps["fill"]
    fill_values = dict(zip(CONTINUOUS, fill.named_transformers_["continuous"].statistics_.tolist()))
    fill_values.update(zip(BINARY, fill.named_transformers_["binary"].statistics_.tolist()))

    info = {
        "model": MODEL_NAME,
        "features": FEATURES,
        "rows": int(len(y)),
        "cases": int(y.sum()),
        "observed_rate": float(y.mean()),
        "mean_predicted_risk_on_training_rows": float(pipeline.predict_proba(x)[:, 1].mean()),
        "fill_values": fill_values,
        "training_range": {c: [float(x[c].min()), float(x[c].max())] for c in CONTINUOUS},
        "versions": {
            "python": platform.python_version(), "scikit-learn": sklearn.__version__,
            "imbalanced-learn": imblearn.__version__, "numpy": np.__version__, "pandas": pd.__version__,
        },
    }

    joblib.dump({"pipeline": pipeline, "info": info}, MODEL_PATH)
    INFO_PATH.write_text(json.dumps(info, indent=2) + "\n")
    print(json.dumps(info, indent=2))
    print(f"\nSaved {MODEL_PATH}")


if __name__ == "__main__":
    main()
