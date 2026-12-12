"""Write the numbers behind the website's "Model results" page.

Run from the cvd-ai-python folder, after evaluate_honest.py:

    python src/export_web_results.py

It writes one file, cvd-frontend/src/data/results.ts, with:

1. Every row of results.csv, fold_scores.csv, paired_comparisons.csv and
   by_sex.csv, copied without rounding.
2. Calibration points (predicted vs observed risk in 10 equal groups) for
   logistic regression with each balancing option and for the Framingham Risk
   Score. These need the out-of-fold predictions, which evaluate_honest.py does
   not save. So this script runs cross_validate from evaluate_honest.py again for
   those configs only, with the same folds and seeds.

Before writing anything, it checks that the scores of that new run equal the
scores in fold_scores.csv for every fold. If one differs, it stops with an error.
"""

from __future__ import annotations

import json
import sys
import warnings

import numpy as np
import pandas as pd
from joblib.externals.loky import get_reusable_executor

from evaluate_honest import (
    FEATURES,
    FRS,
    FRS_RECAL,
    N_REPEATS,
    N_SPLITS,
    CV_SEED,
    ML_ROOT,
    OUT_DIR,
    PRIMARY,
    RAW_DATA_PATH,
    TARGET,
    cross_validate,
)

WEB_FILE = ML_ROOT.parent / "cvd-frontend" / "src" / "data" / "results.ts"
METRICS = ["roc_auc", "pr_auc", "brier", "sens_at_spec90", "mean_predicted_risk"]
CALIBRATION_CONFIGS = [
    ("Logistic Regression", "none"),
    ("Logistic Regression", "class_weight"),
    ("Logistic Regression", "smote"),
    "framingham",  # gives both the published and the recalibrated score
]
N_GROUPS = 10


def read(name: str) -> pd.DataFrame:
    return pd.read_csv(OUT_DIR / name, float_precision="round_trip")


def check_same_scores(new: pd.DataFrame, saved: pd.DataFrame) -> None:
    """Stop if the new run does not give the saved fold scores."""
    configs = sorted(new["config"].unique())
    keys = ["config", "repeat", "fold"]
    old = saved[saved["config"].isin(configs)].set_index(keys).sort_index()
    now = new.set_index(keys).sort_index()
    if not old.index.equals(now.index):
        sys.exit("Stopped: the new run has different configs or folds than fold_scores.csv.")
    worst = float(np.max(np.abs(old[METRICS].to_numpy() - now[METRICS].to_numpy())))
    if worst > 1e-12:
        sys.exit(f"Stopped: the new run differs from fold_scores.csv (largest gap {worst:.3g}).")
    print(f"Check passed: {len(now)} fold scores equal fold_scores.csv (largest gap {worst:.3g}).")


def calibration_points(predictions: pd.DataFrame, config: str) -> list[dict]:
    """Sort all out-of-fold predictions into 10 equal groups by predicted risk.

    Same grouping as plot_calibration in evaluate_honest.py: the predictions of
    all 5 repeats are pooled, so every person appears 5 times.
    """
    part = predictions[predictions["config"] == config]
    groups = pd.qcut(part["prob"].rank(method="first"), N_GROUPS, labels=False)
    table = part.groupby(groups).agg(predicted=("prob", "mean"), observed=("y", "mean"), n=("y", "size"))
    return [
        {"group": int(g) + 1, "predicted": float(r.predicted), "observed": float(r.observed), "n": int(r.n)}
        for g, r in table.iterrows()
    ]


def records(df: pd.DataFrame) -> list[dict]:
    """Rows as plain dicts. json.dumps writes each float with all its digits."""
    return df.to_dict(orient="records")


def to_ts_object(data: dict) -> str:
    """JSON with one row per line, so a change shows up as a small diff."""
    parts = []
    for key, value in data.items():
        if isinstance(value, list):
            rows = ",\n".join(f"    {json.dumps(item)}" for item in value)
            parts.append(f'  "{key}": [\n{rows}\n  ]')
        else:
            parts.append(f'  "{key}": {json.dumps(value)}')
    return "{\n" + ",\n".join(parts) + "\n}"


def main() -> None:
    warnings.filterwarnings("ignore", category=FutureWarning)
    raw = pd.read_csv(RAW_DATA_PATH)
    x, y = raw[FEATURES], raw[TARGET].astype(int)

    results = read("results.csv")
    fold_scores = read("fold_scores.csv")
    paired = read("paired_comparisons.csv")
    sex = read("by_sex.csv")

    new_scores, predictions = cross_validate(x, y, CALIBRATION_CONFIGS, "calibration points")
    check_same_scores(new_scores, fold_scores)

    calibration_names = [f"{m} | {b}" for m, b in CALIBRATION_CONFIGS[:3]] + [FRS, FRS_RECAL]
    data = {
        "source": "cvd-ai-python/reports/2026-12-reevaluation",
        "protocol": {"nSplits": N_SPLITS, "nRepeats": N_REPEATS, "seed": CV_SEED},
        "data": {"rows": int(len(y)), "cases": int(y.sum()), "inputs": len(FEATURES)},
        "servedModel": PRIMARY,
        "results": records(results),
        "foldScores": records(fold_scores[["config", "repeat", "fold", *METRICS]]),
        "paired": records(paired),
        "bySex": records(sex),
        "calibration": [{"config": c, "points": calibration_points(predictions, c)} for c in calibration_names],
    }

    for row in data["results"] + data["foldScores"]:
        for key, value in row.items():
            if isinstance(value, float) and not np.isfinite(value):
                sys.exit(f"Stopped: {key} is not a finite number.")

    body = to_ts_object(data)
    WEB_FILE.parent.mkdir(parents=True, exist_ok=True)
    WEB_FILE.write_text(
        "// Generated by cvd-ai-python/src/export_web_results.py. Do not edit by hand.\n"
        "// Run that script again if the evaluation outputs change.\n"
        'import type { ResultsData } from "./types";\n\n'
        f"export const resultsData: ResultsData = {body};\n"
    )
    print(f"Wrote {WEB_FILE}")
    get_reusable_executor().shutdown(wait=True)


if __name__ == "__main__":
    main()
