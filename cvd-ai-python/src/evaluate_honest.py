"""Honest re-evaluation of the CVD-AI models.

Run from the cvd-ai-python folder:

    python src/evaluate_honest.py

What this script does differently from data_preprocess.py + train.py + evaluate.py:

1. Nobody is removed. All 4,240 people stay in, including the "outliers".
2. Filling missing values, scaling and SMOTE live inside a Pipeline, so they are
   learned from the training rows of each fold only. Test rows are never seen.
3. Instead of one 80/20 split, it uses 5-fold cross-validation repeated 5 times
   (25 train/test rounds) and reports the mean and the spread.
4. It reports ROC-AUC, PR-AUC, Brier score and mean predicted risk, not accuracy.
5. It compares three ways to handle the 15% / 85% imbalance: nothing, class
   weights, and SMOTE.
6. It scores the Framingham Risk Score (BMI version, D'Agostino 2008) on the
   same test folds as a baseline from clinical practice.

Model settings are copied from train.py. Nothing is tuned here, so no test fold
is ever used to make a choice.

It also re-creates the old numbers (run_info.json) so the report can say
where the README's 0.79 came from.

Outputs go to reports/2026-12-reevaluation/.
"""

from __future__ import annotations

import json
import pickle
import platform
import warnings
from pathlib import Path

import imblearn
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import sklearn
from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline
from joblib import Parallel, delayed
from joblib.externals.loky import get_reusable_executor
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import RepeatedStratifiedKFold, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier

import data_preprocess as old_pipeline  # only used to reproduce the old numbers

ML_ROOT = Path(__file__).resolve().parents[1]
RAW_DATA_PATH = ML_ROOT / "data" / "raw" / "framingham.csv"
OUT_DIR = ML_ROOT / "reports" / "2026-12-reevaluation"
TARGET = "TenYearCHD"

# Fixed before the first run and never changed.
CV_SEED = 2026
N_SPLITS = 5
N_REPEATS = 5
MODEL_SEED = 4  # same seed train.py uses
README_AUC = 0.7919  # the SVM number in the README, for the dashed line in the plot

CONTINUOUS = ["age", "education", "cigsPerDay", "totChol", "sysBP", "diaBP", "BMI", "heartRate", "glucose"]
BINARY = ["male", "currentSmoker", "BPMeds", "prevalentStroke", "prevalentHyp", "diabetes"]
FEATURES = CONTINUOUS + BINARY

PRIMARY = "Logistic Regression | none"  # the model we name in advance as the main one
FRS = "Framingham Risk Score (as published)"
FRS_RECAL = "Framingham Risk Score (recalibrated)"


# --------------------------------------------------------------------------
# Models
# --------------------------------------------------------------------------

def build_model(name: str, class_weight: str | None):
    """Same settings as train.py. class_weight is the only thing that varies."""
    if name == "Decision Tree":
        return DecisionTreeClassifier(max_depth=8, random_state=MODEL_SEED, class_weight=class_weight)
    if name == "Random Forest":
        return RandomForestClassifier(
            n_estimators=300, min_samples_split=8, min_samples_leaf=2,
            random_state=MODEL_SEED, n_jobs=1, class_weight=class_weight,
        )
    if name == "Logistic Regression":
        return LogisticRegression(solver="liblinear", max_iter=1000, random_state=MODEL_SEED, class_weight=class_weight)
    if name == "SVM":
        return SVC(C=1.0, gamma="scale", kernel="rbf", probability=True, random_state=MODEL_SEED, class_weight=class_weight)
    if name == "KNN":
        return KNeighborsClassifier(n_neighbors=11, weights="distance")
    raise ValueError(name)


def build_pipeline(model_name: str, balancing: str) -> Pipeline:
    """Fill missing values -> scale -> (optional SMOTE) -> model.

    Because all steps are inside one Pipeline, calling .fit(train rows) learns
    the medians, the scaling and the synthetic SMOTE rows from the training rows
    only. SMOTE is skipped automatically when predicting.
    """
    fill = ColumnTransformer([
        ("continuous", SimpleImputer(strategy="median"), CONTINUOUS),
        ("binary", SimpleImputer(strategy="most_frequent"), BINARY),
    ])
    steps = [("fill", fill), ("scale", StandardScaler())]
    if balancing == "smote":
        steps.append(("smote", SMOTE(random_state=MODEL_SEED)))
    weight = "balanced" if balancing == "class_weight" else None
    steps.append(("model", build_model(model_name, weight)))
    return Pipeline(steps)


def all_configs() -> list[tuple[str, str]]:
    configs = []
    for model_name in ["Logistic Regression", "SVM", "Random Forest", "Decision Tree", "KNN"]:
        for balancing in ["none", "class_weight", "smote"]:
            if model_name == "KNN" and balancing == "class_weight":
                continue  # KNN has no class-weight option
            configs.append((model_name, balancing))
    return configs


# --------------------------------------------------------------------------
# Framingham Risk Score, BMI ("office-based") version
# D'Agostino et al., Circulation 2008;117:743-53.
# Coefficients read on 7 Dec 2026 from
# https://www.framinghamheartstudy.org/fhs-risk-functions/cardiovascular-disease-10-year-risk/
# Risk = 1 - S0 ^ exp(sum(beta * x) - constant)
# --------------------------------------------------------------------------

FRS_COEF = {
    "men": {
        "ln_age": 3.11296, "ln_bmi": 0.79277, "ln_sbp_untreated": 1.85508, "ln_sbp_treated": 1.92672,
        "smoker": 0.70953, "diabetes": 0.53160, "s0": 0.88431, "constant": 23.9388,
    },
    "women": {
        "ln_age": 2.72107, "ln_bmi": 0.51125, "ln_sbp_untreated": 2.81291, "ln_sbp_treated": 2.88267,
        "smoker": 0.61868, "diabetes": 0.77763, "s0": 0.94833, "constant": 26.0145,
    },
}


def framingham_risk(df: pd.DataFrame) -> np.ndarray:
    """10-year general cardiovascular risk for each row. Needs no missing values."""
    risk = np.zeros(len(df))
    for sex_value, key in [(1, "men"), (0, "women")]:
        c = FRS_COEF[key]
        rows = (df["male"] == sex_value).to_numpy()
        part = df[rows]
        treated = part["BPMeds"].to_numpy() == 1
        ln_sbp = np.log(part["sysBP"].to_numpy())
        score = (
            c["ln_age"] * np.log(part["age"].to_numpy())
            + c["ln_bmi"] * np.log(part["BMI"].to_numpy())
            + np.where(treated, c["ln_sbp_treated"], c["ln_sbp_untreated"]) * ln_sbp
            + c["smoker"] * part["currentSmoker"].to_numpy()
            + c["diabetes"] * part["diabetes"].to_numpy()
        )
        risk[rows] = 1 - c["s0"] ** np.exp(score - c["constant"])
    return risk


def _logit(p: np.ndarray) -> np.ndarray:
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return np.log(p / (1 - p))


def framingham_predict(x_train, y_train, x_test) -> tuple[np.ndarray, np.ndarray]:
    """Return (risk as published, recalibrated risk) for the test rows.

    The score needs BMI and BPMeds, which have a few missing values. They are
    filled with the training-fold median / most common value, like the models.

    The published score predicts all cardiovascular disease, not coronary
    heart disease alone, so its risks are not expected to match this outcome.
    The recalibrated version fits two numbers (a shift and a stretch) on the
    training fold so the risks match this outcome. The ranking does not change.
    """
    needed = ["BMI", "BPMeds"]
    fill = {"BMI": x_train["BMI"].median(), "BPMeds": x_train["BPMeds"].mode()[0]}
    train = x_train.fillna({k: fill[k] for k in needed})
    test = x_test.fillna({k: fill[k] for k in needed})
    risk_train, risk_test = framingham_risk(train), framingham_risk(test)
    recal = LogisticRegression(penalty=None, max_iter=1000)
    recal.fit(_logit(risk_train).reshape(-1, 1), y_train)
    risk_test_recal = recal.predict_proba(_logit(risk_test).reshape(-1, 1))[:, 1]
    return risk_test, risk_test_recal


# --------------------------------------------------------------------------
# Scoring
# --------------------------------------------------------------------------

def sensitivity_at_specificity(y_true, y_score, specificity: float = 0.90) -> float:
    """Share of true cases caught when 90% of healthy people are correctly cleared."""
    fpr, tpr, _ = roc_curve(y_true, y_score)
    return float(np.interp(1 - specificity, fpr, tpr))


def score(y_true, y_prob) -> dict:
    return {
        "roc_auc": roc_auc_score(y_true, y_prob),
        "pr_auc": average_precision_score(y_true, y_prob),
        "brier": brier_score_loss(y_true, y_prob),
        "sens_at_spec90": sensitivity_at_specificity(y_true, y_prob),
        "mean_predicted_risk": float(np.mean(y_prob)),
        "observed_rate": float(np.mean(y_true)),
    }


def run_fold(x: pd.DataFrame, y: pd.Series, fold_id: int, train_idx, test_idx, config) -> dict:
    x_train, x_test = x.iloc[train_idx], x.iloc[test_idx]
    y_train, y_test = y.iloc[train_idx], y.iloc[test_idx]
    out = {}
    if config == "framingham":
        published, recalibrated = framingham_predict(x_train, y_train, x_test)
        out[FRS] = published
        out[FRS_RECAL] = recalibrated
    else:
        model_name, balancing = config
        pipeline = build_pipeline(model_name, balancing)
        pipeline.fit(x_train, y_train)
        out[f"{model_name} | {balancing}"] = pipeline.predict_proba(x_test)[:, 1]
    return {"fold_id": fold_id, "test_idx": test_idx, "y_test": y_test.to_numpy(), "predictions": out}


def cross_validate(x: pd.DataFrame, y: pd.Series, configs: list, label: str):
    """Run every config on the same 25 folds. Returns (per-fold scores, out-of-fold predictions)."""
    cv = RepeatedStratifiedKFold(n_splits=N_SPLITS, n_repeats=N_REPEATS, random_state=CV_SEED)
    folds = list(cv.split(x, y))
    print(f"[{label}] {len(x)} people, {int(y.sum())} cases, {len(configs)} configs x {len(folds)} folds")
    results = Parallel(n_jobs=-1)(
        delayed(run_fold)(x, y, fold_id, train_idx, test_idx, config)
        for config in configs
        for fold_id, (train_idx, test_idx) in enumerate(folds)
    )
    fold_rows, prediction_rows = [], []
    for r in results:
        repeat = r["fold_id"] // N_SPLITS
        for name, prob in r["predictions"].items():
            fold_rows.append({"config": name, "repeat": repeat, "fold": r["fold_id"], **score(r["y_test"], prob)})
            prediction_rows.append(pd.DataFrame({
                "config": name, "repeat": repeat, "row": r["test_idx"], "y": r["y_test"], "prob": prob,
            }))
    return pd.DataFrame(fold_rows), pd.concat(prediction_rows, ignore_index=True)


def summarise(fold_scores: pd.DataFrame) -> pd.DataFrame:
    """Mean and standard deviation over the 25 test folds for each config."""
    metrics = ["roc_auc", "pr_auc", "brier", "sens_at_spec90", "mean_predicted_risk"]
    grouped = fold_scores.groupby("config")[metrics]
    table = grouped.mean().add_suffix("_mean").join(grouped.std().add_suffix("_sd"))
    table = table[[f"{m}_{s}" for m in metrics for s in ("mean", "sd")]]
    return table.sort_values("roc_auc_mean", ascending=False).reset_index()


# --------------------------------------------------------------------------
# The old pipeline, reproduced so the report can show where 0.79 came from
# --------------------------------------------------------------------------

def old_pipeline_numbers(raw: pd.DataFrame) -> dict:
    filled = old_pipeline._fill_missing_values(raw)
    filtered = old_pipeline._remove_outliers_iqr(filled)
    removed = filled.drop(filtered.index)
    x_old = filtered.drop(columns=[TARGET])
    y_old = filtered[TARGET].astype(int).reset_index(drop=True)
    x_old_scaled = pd.DataFrame(StandardScaler().fit_transform(x_old), columns=x_old.columns)

    # (a) Exactly what train.py + evaluate.py do: one split, seed 4.
    x_tr, x_te, y_tr, y_te = train_test_split(x_old_scaled, y_old, test_size=0.2, random_state=4)
    x_bal, y_bal = SMOTE(random_state=4).fit_resample(x_tr, y_tr)
    svm = build_model("SVM", None).fit(x_bal, y_bal)
    single_split_auc = roc_auc_score(y_te, svm.predict_proba(x_te)[:, 1])

    # (b) Same filtered data, same SVM + SMOTE, but 25 folds instead of one split.
    # Uses the unscaled filtered data and the Pipeline, so only the outlier
    # filter differs from the honest run.
    x_old_raw = x_old.reset_index(drop=True)[FEATURES]
    fold_scores, _ = cross_validate(x_old_raw, y_old, [("SVM", "smote")], "old filtered data")
    return {
        "rows_raw": int(len(raw)), "cases_raw": int(raw[TARGET].sum()),
        "rows_after_filter": int(len(filtered)), "cases_after_filter": int(filtered[TARGET].sum()),
        "rows_removed": int(len(removed)), "cases_removed": int(removed[TARGET].sum()),
        "case_rate_removed": float(removed[TARGET].mean()), "case_rate_kept": float(filtered[TARGET].mean()),
        "diabetics_raw": int(filled["diabetes"].sum()), "diabetics_after_filter": int(filtered["diabetes"].sum()),
        "old_test_rows": int(len(y_te)), "old_test_cases": int(y_te.sum()),
        "old_all_negative_accuracy": float(1 - y_te.mean()),
        "svm_smote_single_split_auc": float(single_split_auc),
        "svm_smote_filtered_cv_auc_mean": float(fold_scores["roc_auc"].mean()),
        "svm_smote_filtered_cv_auc_sd": float(fold_scores["roc_auc"].std()),
        "svm_smote_filtered_cv_auc_min": float(fold_scores["roc_auc"].min()),
        "svm_smote_filtered_cv_auc_max": float(fold_scores["roc_auc"].max()),
    }


def saved_svm_check() -> dict:
    """Why did the saved SVM score 0.79 in the README?

    The saved file Trained_Models/svmModel.pkl was made by Model_Training/SVM.py,
    which split the data with random_state=42. evaluate.py then tested it on a
    split made with random_state=4. The two splits are different, so most of the
    "test" rows had been used to train the model. This counts them and scores
    the saved model on each part.
    """
    x_old = pd.read_csv(old_pipeline.X_DATASET_PATH)
    y_old = pd.read_csv(old_pipeline.Y_DATASET_PATH).iloc[:, 0].astype(int)
    rows = np.arange(len(x_old))
    _, test_seed4 = train_test_split(rows, test_size=0.2, random_state=4)
    train_seed42, test_seed42 = train_test_split(rows, test_size=0.2, random_state=42)
    seen = np.intersect1d(test_seed4, train_seed42)
    unseen = np.intersect1d(test_seed4, test_seed42)
    try:
        with (ML_ROOT / "Trained_Models" / "svmModel.pkl").open("rb") as f:
            saved = pickle.load(f)
        prob = saved.predict_proba(x_old)[:, 1]
    except Exception as error:  # a different scikit-learn version may not open the old file
        return {"error": f"could not load the saved SVM: {error!r}"}
    return {
        "saved_svm_trained_with_split_seed": int(saved.get_params()["random_state"]),
        "readme_test_rows": int(len(test_seed4)),
        "readme_test_rows_seen_in_training": int(len(seen)),
        "readme_test_rows_never_seen": int(len(unseen)),
        "cases_among_never_seen": int(y_old[unseen].sum()),
        "auc_all_readme_test_rows": float(roc_auc_score(y_old[test_seed4], prob[test_seed4])),
        "auc_rows_seen_in_training": float(roc_auc_score(y_old[seen], prob[seen])),
        "auc_rows_never_seen": float(roc_auc_score(y_old[unseen], prob[unseen])),
    }


def leaky_preprocessing_check(raw: pd.DataFrame, honest_fold_scores: pd.DataFrame) -> dict:
    """How much did filling and scaling on all rows (the leak) change the score?

    Keeps all 4,240 people, but fills missing values the old way and scales
    using every row before cross-validation. Same folds, same two models.
    """
    filled = old_pipeline._fill_missing_values(raw)
    x_leaky = pd.DataFrame(StandardScaler().fit_transform(filled[FEATURES]), columns=FEATURES)
    y = raw[TARGET].astype(int)
    configs = [("Logistic Regression", "none"), ("SVM", "smote")]
    leaky_scores, _ = cross_validate(x_leaky, y, configs, "leaky preprocessing, nobody removed")
    out = {}
    for model_name, balancing in configs:
        name = f"{model_name} | {balancing}"
        leaky = leaky_scores[leaky_scores["config"] == name].set_index("fold")["roc_auc"]
        honest = honest_fold_scores[honest_fold_scores["config"] == name].set_index("fold")["roc_auc"]
        out[name] = {
            "auc_leaky_mean": float(leaky.mean()), "auc_honest_mean": float(honest.mean()),
            "mean_difference_leaky_minus_honest": float((leaky - honest).mean()),
        }
    return out


# --------------------------------------------------------------------------
# Extra tables
# --------------------------------------------------------------------------

def paired_difference(fold_scores: pd.DataFrame, a: str, b: str, metric: str = "roc_auc") -> dict:
    """a minus b on the same folds."""
    wide = fold_scores.pivot(index="fold", columns="config", values=metric)
    diff = wide[a] - wide[b]
    return {
        "a": a, "b": b, "metric": metric,
        "mean_difference": float(diff.mean()), "sd_difference": float(diff.std()),
        "folds_a_better": int((diff > 0).sum()), "folds_total": int(len(diff)),
    }


def by_sex(predictions: pd.DataFrame, x: pd.DataFrame, configs: list[str]) -> pd.DataFrame:
    """ROC-AUC for men and women separately, using each repeat's out-of-fold predictions."""
    male = x["male"].to_numpy()
    rows = []
    for config in configs:
        part = predictions[predictions["config"] == config]
        for sex_value, label in [(1, "men"), (0, "women")]:
            aucs, rates, risks = [], [], []
            for _, rep in part.groupby("repeat"):
                rep = rep[male[rep["row"].to_numpy()] == sex_value]
                aucs.append(roc_auc_score(rep["y"], rep["prob"]))
                rates.append(rep["y"].mean())
                risks.append(rep["prob"].mean())
            rows.append({
                "config": config, "sex": label, "n": int((male == sex_value).sum()),
                "observed_rate": float(np.mean(rates)), "mean_predicted_risk": float(np.mean(risks)),
                "roc_auc_mean": float(np.mean(aucs)), "roc_auc_sd_over_repeats": float(np.std(aucs, ddof=1)),
            })
    return pd.DataFrame(rows)


# --------------------------------------------------------------------------
# Plots
# --------------------------------------------------------------------------

INK, MUTED, GRID = "#1f1f1f", "#6b6b6b", "#e4e4e4"
BLUE, ORANGE, AQUA, VIOLET = "#257de0", "#f47230", "#00b894", "#6a4ce2"
BALANCING_LABEL = {"none": "no balancing", "class_weight": "class weights", "smote": "SMOTE"}
BALANCING_STYLE = {"none": (BLUE, "o"), "class_weight": (AQUA, "s"), "smote": (ORANGE, "^")}


def pretty(config: str) -> str:
    if " | " not in config:
        return config
    model_name, balancing = config.split(" | ")
    return f"{model_name}, {BALANCING_LABEL[balancing]}"


def _style(ax):
    ax.spines[["top", "right"]].set_visible(False)
    ax.spines[["left", "bottom"]].set_color(GRID)
    ax.tick_params(colors=MUTED, labelsize=9)
    ax.grid(color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)


def plot_discrimination(summary: pd.DataFrame, path: Path) -> None:
    """Dot = mean over 25 folds, bar = plus/minus one standard deviation."""
    order = summary.sort_values("roc_auc_mean")
    fig, axes = plt.subplots(1, 2, figsize=(11, 6.2), sharey=True)
    for ax, metric, title in [(axes[0], "roc_auc", "ROC-AUC (0.5 = coin flip)"), (axes[1], "pr_auc", "PR-AUC (0.15 = coin flip)")]:
        for y_pos, (_, row) in enumerate(order.iterrows()):
            if " | " in row["config"]:
                colour, marker = BALANCING_STYLE[row["config"].split(" | ")[1]]
            else:
                colour, marker = VIOLET, "D"
            ax.errorbar(row[f"{metric}_mean"], y_pos, xerr=row[f"{metric}_sd"], fmt=marker, color=colour,
                        ecolor=colour, elinewidth=2, markersize=8, markeredgecolor="white", markeredgewidth=1.5)
        ax.set_title(title, fontsize=11, color=INK, loc="left")
        _style(ax)
        ax.grid(axis="y", visible=False)
    axes[0].set_yticks(range(len(order)))
    axes[0].set_yticklabels([pretty(c) for c in order["config"]], color=INK, fontsize=9)
    axes[0].axvline(README_AUC, color=MUTED, linestyle="--", linewidth=1.2)
    axes[0].text(README_AUC - 0.004, 1.5, f"old README\nnumber: {README_AUC:.2f}", color=MUTED, fontsize=9, ha="right")
    handles = [plt.Line2D([], [], marker=m, color=c, linestyle="", markersize=8, label=BALANCING_LABEL[k])
               for k, (c, m) in BALANCING_STYLE.items()]
    handles.append(plt.Line2D([], [], marker="D", color=VIOLET, linestyle="", markersize=8, label="Framingham Risk Score"))
    fig.legend(handles=handles, loc="lower center", ncol=4, frameon=False, fontsize=9)
    fig.suptitle("How well each model ranks people by risk (mean of 25 test folds, bar = 1 SD)",
                 fontsize=12, color=INK, x=0.02, ha="left")
    fig.tight_layout(rect=(0, 0.05, 1, 0.96))
    fig.savefig(path, dpi=200)
    plt.close(fig)


def plot_calibration(predictions: pd.DataFrame, path: Path) -> None:
    """Sort people into 10 equal groups by predicted risk. Plot predicted vs what happened."""
    panels = [
        ("Logistic regression", [("Logistic Regression | none", BLUE, "o"),
                                 ("Logistic Regression | class_weight", AQUA, "s"),
                                 ("Logistic Regression | smote", ORANGE, "^")]),
        ("SVM (the old 'best' model)", [("SVM | none", BLUE, "o"),
                                         ("SVM | class_weight", AQUA, "s"),
                                         ("SVM | smote", ORANGE, "^")]),
        ("Framingham Risk Score", [(FRS, VIOLET, "D"), (FRS_RECAL, BLUE, "o")]),
    ]
    fig, axes = plt.subplots(1, 3, figsize=(14, 4.9), sharey=True)
    for ax, (title, lines) in zip(axes, panels):
        ax.plot([0, 1], [0, 1], color=MUTED, linestyle="--", linewidth=1)
        for config, colour, marker in lines:
            part = predictions[predictions["config"] == config]
            bins = pd.qcut(part["prob"].rank(method="first"), 10, labels=False)
            grouped = part.groupby(bins).agg(predicted=("prob", "mean"), observed=("y", "mean"))
            if " | " in config:
                label = BALANCING_LABEL[config.split(" | ")[1]]
            else:
                label = "as published" if config == FRS else "recalibrated"
            ax.plot(grouped["predicted"], grouped["observed"], marker=marker, color=colour, linewidth=2,
                    markersize=7, markeredgecolor="white", markeredgewidth=1.2, label=label)
        ax.set_title(title, fontsize=11, color=INK, loc="left")
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 0.62)
        ax.set_xlabel("Predicted 10-year risk", color=MUTED, fontsize=9)
        ax.legend(frameon=False, fontsize=9, loc="upper right")
        _style(ax)
    axes[0].set_ylabel("Share who really got heart disease", color=MUTED, fontsize=9)
    fig.suptitle("Calibration: are the predicted risks true? (points on the dashed line are; right of it is too high)",
                 fontsize=12, color=INK, x=0.02, ha="left")
    fig.tight_layout(rect=(0, 0, 1, 0.95))
    fig.savefig(path, dpi=200)
    plt.close(fig)


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------

def to_markdown(summary: pd.DataFrame) -> str:
    lines = [
        "| Model | Balancing | ROC-AUC | PR-AUC | Brier | Sens. at 90% spec. | Mean predicted risk |",
        "|---|---|---|---|---|---|---|",
    ]
    for _, r in summary.iterrows():
        if " | " in r["config"]:
            model_name, balancing = r["config"].split(" | ")
            balancing = BALANCING_LABEL[balancing]
        else:
            model_name, balancing = r["config"], "not applicable"
        cells = [f"{r[m + '_mean']:.3f} ± {r[m + '_sd']:.3f}" for m in ["roc_auc", "pr_auc", "brier", "sens_at_spec90"]]
        lines.append(f"| {model_name} | {balancing} | " + " | ".join(cells) + f" | {r['mean_predicted_risk_mean']:.3f} |")
    return "\n".join(lines) + "\n"


def main() -> None:
    warnings.filterwarnings("ignore", category=FutureWarning)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    raw = pd.read_csv(RAW_DATA_PATH)
    x, y = raw[FEATURES], raw[TARGET].astype(int)

    fold_scores, predictions = cross_validate(x, y, all_configs() + ["framingham"], "all 4,240 people")
    summary = summarise(fold_scores)
    old = old_pipeline_numbers(raw)

    fold_scores.to_csv(OUT_DIR / "fold_scores.csv", index=False)
    summary.to_csv(OUT_DIR / "results.csv", index=False)
    observed = float(y.mean())
    (OUT_DIR / "results.md").write_text(
        f"Mean ± standard deviation over {N_SPLITS * N_REPEATS} test folds "
        f"({N_SPLITS}-fold cross-validation repeated {N_REPEATS} times). "
        f"{len(y)} people, {int(y.sum())} cases. Observed rate {observed:.3f}, "
        "so a well calibrated model has a mean predicted risk near that. "
        "Lower Brier is better. Sorted by ROC-AUC.\n\n" + to_markdown(summary)
    )

    comparisons = [
        paired_difference(fold_scores, PRIMARY, FRS, "roc_auc"),
        paired_difference(fold_scores, PRIMARY, FRS_RECAL, "brier"),
        paired_difference(fold_scores, PRIMARY, "SVM | smote", "roc_auc"),
        paired_difference(fold_scores, "Logistic Regression | smote", PRIMARY, "roc_auc"),
        paired_difference(fold_scores, "Logistic Regression | smote", PRIMARY, "brier"),
        paired_difference(fold_scores, "Logistic Regression | class_weight", PRIMARY, "brier"),
    ]
    pd.DataFrame(comparisons).to_csv(OUT_DIR / "paired_comparisons.csv", index=False)

    sex_table = by_sex(predictions, x, [PRIMARY, FRS])
    sex_table.to_csv(OUT_DIR / "by_sex.csv", index=False)

    plot_discrimination(summary, OUT_DIR / "discrimination.png")
    plot_calibration(predictions, OUT_DIR / "calibration.png")

    run_info = {
        "cv": {"n_splits": N_SPLITS, "n_repeats": N_REPEATS, "seed": CV_SEED},
        "model_seed": MODEL_SEED,
        "data": {"rows": int(len(y)), "cases": int(y.sum()), "rows_with_missing_value": int(x.isna().any(axis=1).sum())},
        "old_pipeline": old,
        "saved_svm_check": saved_svm_check(),
        "leaky_preprocessing_check": leaky_preprocessing_check(raw, fold_scores),
        "versions": {
            "python": platform.python_version(), "scikit-learn": sklearn.__version__,
            "imbalanced-learn": imblearn.__version__, "numpy": np.__version__, "pandas": pd.__version__,
        },
    }
    (OUT_DIR / "run_info.json").write_text(json.dumps(run_info, indent=2) + "\n")

    pd.set_option("display.width", 200)
    print(summary.round(3).to_string(index=False))
    print(pd.DataFrame(comparisons).round(4).to_string(index=False))
    print(sex_table.round(3).to_string(index=False))
    print(json.dumps(run_info, indent=2))
    print(f"\nSaved everything to {OUT_DIR}")
    get_reusable_executor().shutdown(wait=True)  # close worker processes cleanly


if __name__ == "__main__":
    main()
