"""Loads the saved pipeline once and turns raw inputs into the two risks."""

import sys

import joblib
import numpy as np
import pandas as pd
import sklearn

from server.core.config import RISK_MODEL_PATH, SRC_DIR
from server.schemas.model_input import RiskInput, RiskOutput

# evaluate_honest.py lives in src/ and holds the Framingham Risk Score.
# Importing it (instead of copying the formula) keeps one source of truth.
sys.path.insert(0, str(SRC_DIR))
from evaluate_honest import FEATURES, framingham_risk  # noqa: E402

_saved = joblib.load(RISK_MODEL_PATH)
PIPELINE = _saved["pipeline"]
INFO = _saved["info"]

# A pipeline saved by one scikit-learn version is not safe to use with another.
# Stop at startup instead of serving numbers nobody tested.
if INFO["versions"]["scikit-learn"] != sklearn.__version__:
    raise RuntimeError(
        f"The model was saved with scikit-learn {INFO['versions']['scikit-learn']} "
        f"but this server runs {sklearn.__version__}. "
        "Install the versions in requirements.txt or run src/train_final.py again."
    )
if INFO["features"] != FEATURES:
    raise RuntimeError("The saved model and evaluate_honest.py disagree on the input columns.")


def predict_risk(input_data: RiskInput) -> RiskOutput:
    values = input_data.model_dump()
    row = pd.DataFrame([{name: values[name] for name in FEATURES}], dtype=float)

    model_risk = float(PIPELINE.predict_proba(row)[0, 1])
    # The Framingham score uses only required inputs, so it never sees a blank.
    frs_risk = float(framingham_risk(row)[0])

    filled_in = {name: float(INFO["fill_values"][name]) for name in FEATURES if np.isnan(row.at[0, name])}
    outside = [
        name for name, (low, high) in INFO["training_range"].items()
        if not np.isnan(row.at[0, name]) and not (low <= row.at[0, name] <= high)
    ]
    return RiskOutput(
        model=INFO["model"],
        model_risk=model_risk,
        framingham_risk=frs_risk,
        dataset_rate=INFO["observed_rate"],
        filled_in=filled_in,
        outside_training_range=outside,
    )
