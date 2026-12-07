// Every number the interface shows about the model comes from this file.
// Every number in this file is copied from
// cvd-ai-python/reports/2026-12-reevaluation/REPORT.md (and results.md).
// If the evaluation is run again, update this file from the new report.

export const REPO_URL = "https://github.com/buildsapil/cvd-ai";
export const REPORT_URL = `${REPO_URL}/blob/main/cvd-ai-python/reports/2026-12-reevaluation/REPORT.md`;
export const REPORT_FOLDER_URL = `${REPO_URL}/tree/main/cvd-ai-python/reports/2026-12-reevaluation`;
export const EVAL_SCRIPT_URL = `${REPO_URL}/blob/main/cvd-ai-python/src/evaluate_honest.py`;
export const TRAIN_SCRIPT_URL = `${REPO_URL}/blob/main/cvd-ai-python/src/train_final.py`;

// The name stored with a saved result. Used to tell new results from old ones.
export const MODEL_USED = "Logistic regression, no class balancing";

export const DATA = {
  people: "4,240",
  cases: "644",
  caseRate: "15.2%",
  ageRange: "32 to 70",
};

export const MAIN_MODEL = {
  rocAuc: "0.725 ± 0.020",
  sensAt90Spec: "about 30%",
  meanPredictedRisk: "15.3%",
  trueRate: "15.2%",
};

export const FRAMINGHAM = {
  rocAuc: "0.717 ± 0.020",
};

// REPORT.md section 5.2. Mean ± SD over 25 test folds.
export const RESULTS: {
  model: string;
  balancing: string;
  rocAuc: string;
  prAuc: string;
  brier: string;
  sens: string;
  meanRisk: string;
  highlight?: boolean;
}[] = [
  { model: "Logistic regression", balancing: "class weights", rocAuc: "0.726 ± 0.020", prAuc: "0.345 ± 0.029", brier: "0.210", sens: "0.30", meanRisk: "0.442" },
  { model: "Logistic regression", balancing: "none (main model)", rocAuc: "0.725 ± 0.020", prAuc: "0.347 ± 0.029", brier: "0.117", sens: "0.30", meanRisk: "0.153", highlight: true },
  { model: "Logistic regression", balancing: "SMOTE", rocAuc: "0.724 ± 0.020", prAuc: "0.341 ± 0.027", brier: "0.211", sens: "0.30", meanRisk: "0.440" },
  { model: "Framingham Risk Score", balancing: "as published", rocAuc: "0.717 ± 0.020", prAuc: "0.330 ± 0.029", brier: "0.119", sens: "0.30", meanRisk: "0.124", highlight: true },
  { model: "Framingham Risk Score", balancing: "recalibrated", rocAuc: "0.717 ± 0.020", prAuc: "0.330 ± 0.029", brier: "0.118", sens: "0.30", meanRisk: "0.152" },
  { model: "Random forest", balancing: "none", rocAuc: "0.704 ± 0.018", prAuc: "0.321 ± 0.029", brier: "0.119", sens: "0.30", meanRisk: "0.157" },
  { model: "Random forest", balancing: "class weights", rocAuc: "0.699 ± 0.016", prAuc: "0.313 ± 0.023", brier: "0.129", sens: "0.28", meanRisk: "0.238" },
  { model: "SVM", balancing: "class weights", rocAuc: "0.694 ± 0.022", prAuc: "0.273 ± 0.023", brier: "0.121", sens: "0.24", meanRisk: "0.153" },
  { model: "Random forest", balancing: "SMOTE", rocAuc: "0.689 ± 0.016", prAuc: "0.286 ± 0.022", brier: "0.148", sens: "0.26", meanRisk: "0.294" },
  { model: "SVM (the old setup)", balancing: "SMOTE", rocAuc: "0.660 ± 0.020", prAuc: "0.244 ± 0.020", brier: "0.203", sens: "0.21", meanRisk: "0.379" },
  { model: "KNN", balancing: "none", rocAuc: "0.656 ± 0.022", prAuc: "0.269 ± 0.031", brier: "0.127", sens: "0.23", meanRisk: "0.140" },
  { model: "Decision tree", balancing: "none", rocAuc: "0.642 ± 0.026", prAuc: "0.242 ± 0.025", brier: "0.143", sens: "0.23", meanRisk: "0.152" },
  { model: "KNN", balancing: "SMOTE", rocAuc: "0.641 ± 0.020", prAuc: "0.230 ± 0.021", brier: "0.255", sens: "0.20", meanRisk: "0.421" },
  { model: "Decision tree", balancing: "SMOTE", rocAuc: "0.631 ± 0.025", prAuc: "0.230 ± 0.022", brier: "0.213", sens: "0.20", meanRisk: "0.331" },
  { model: "SVM", balancing: "none", rocAuc: "0.614 ± 0.026", prAuc: "0.281 ± 0.032", brier: "0.125", sens: "0.28", meanRisk: "0.152" },
  { model: "Decision tree", balancing: "class weights", rocAuc: "0.608 ± 0.024", prAuc: "0.226 ± 0.021", brier: "0.231", sens: "0.21", meanRisk: "0.347" },
];

// REPORT.md section 5.1.
export const WHERE_079_WENT: { step: string; auc: string }[] = [
  { step: "README number (saved model, mismatched split)", auc: "0.79" },
  { step: "Same model on the test rows it trained on (576 rows)", auc: "0.93" },
  { step: "Retrained as train.py says, matching split, outliers removed", auc: "0.65" },
  { step: "Same filtered data, 25 test folds", auc: "0.63 ± 0.02 (range 0.59 to 0.67)" },
  { step: "All 4,240 people, 25 test folds (honest)", auc: "0.66 ± 0.02" },
];

// REPORT.md section 5.5.
export const BY_SEX: { group: string; people: string; trueRate: string; lrAuc: string; frsAuc: string; frsRisk: string }[] = [
  { group: "Men", people: "1,820", trueRate: "18.8%", lrAuc: "0.713", frsAuc: "0.712", frsRisk: "17.0%" },
  { group: "Women", people: "2,420", trueRate: "12.4%", lrAuc: "0.722", frsAuc: "0.714", frsRisk: "9.0%" },
];
