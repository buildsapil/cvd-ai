# CVD-AI: Cardiovascular Disease Risk Prediction System

CVD-AI estimates 10-year coronary heart disease risk from 15 routine measurements, using the public Framingham teaching file. It combines a Python ML pipeline, a FastAPI model service, an Express backend, and a React frontend. It is a student research project, not medical advice.

Live app: https://cvd-ai.vercel.app

## Key Results

Re-evaluated in December 2026. All 4,240 people, 5-fold cross-validation repeated 5 times (25 test folds), mean ± standard deviation. Full report: [`cvd-ai-python/reports/2026-12-reevaluation/REPORT.md`](cvd-ai-python/reports/2026-12-reevaluation/REPORT.md).

| Model | ROC-AUC | PR-AUC | Brier score | Average predicted risk (true rate 0.152) |
| --- | ---: | ---: | ---: | ---: |
| **Logistic Regression, no balancing** | **0.725 ± 0.020** | 0.347 ± 0.029 | 0.117 | 0.153 |
| Framingham Risk Score (published formula, not trained here) | 0.717 ± 0.020 | 0.330 ± 0.029 | 0.119 | 0.124 |
| Random Forest, no balancing | 0.704 ± 0.018 | 0.321 ± 0.029 | 0.119 | 0.157 |
| SVM, class weights | 0.694 ± 0.022 | 0.273 ± 0.023 | 0.121 | 0.153 |
| SVM, SMOTE | 0.660 ± 0.020 | 0.244 ± 0.020 | 0.203 | 0.379 |
| KNN, no balancing | 0.656 ± 0.022 | 0.269 ± 0.031 | 0.127 | 0.140 |
| Decision Tree, no balancing | 0.642 ± 0.026 | 0.242 ± 0.025 | 0.143 | 0.152 |

- The best model is plain logistic regression. It is 0.008 ahead of the Framingham Risk Score, a formula from 2008 that needs no training.
- SMOTE and class weights did not improve ranking. They made the predicted risks about three times too high.
- All 16 model and balancing combinations are in [`results.md`](cvd-ai-python/reports/2026-12-reevaluation/results.md).

### Earlier reported results (not valid)

This README used to report SVM as the best model with ROC-AUC 0.7919 on one 80/20 split. That number was wrong. The saved SVM had been trained on a different random split, so 576 of the 728 test rows were rows it had trained on. The old pipeline also removed 601 people as outliers before testing, including a quarter of all cases. The report explains each problem and the fix.

## Project Components

- **ML Core (`cvd-ai-python/`)**: evaluation, training scripts, saved models, and the FastAPI model server. The server has one endpoint, `POST /risk`. It takes the raw measurements and returns the logistic regression risk and the Framingham Risk Score.
- **Backend (`cvd-backend/`)**: Express + TypeScript API for accounts, saved results, and the assistant (general heart-health questions answered by a language model, open to everyone, rate limited). The calculator does not need it.
- **Frontend (`cvd-frontend/`)**: React + Vite. The home page is the calculator. "How it was tested" shows the results of the re-evaluation.
- **Docs (`docs/`)**: architecture diagrams and supporting project materials.

## Repository Structure

```text
cvd-ai/
├── README.md
├── LICENSE
├── requirements.txt
├── docs/
│   └── diagrams/
├── cvd-ai-python/
│   ├── src/
│   ├── Model_Training/
│   ├── processing/
│   ├── Trained_Models/
│   ├── VisualizedImages/
│   └── server/
├── cvd-backend/
└── cvd-frontend/
```

## Quick Start

### 1) ML service (FastAPI)

```bash
cd cvd-ai-python
python3 -m pip install -r requirements.txt
python3 run_server.py
```

Service runs on `http://localhost:8001`. Use Python 3.12 and the pinned versions in `requirements.txt`. The saved model only loads with the scikit-learn version it was saved with, and the server stops at startup if they differ.

The calculator and the "How it was tested" page work with only this service and the frontend running.

### 2) Backend (Express/TypeScript)

```bash
cd cvd-backend
npm install
npm run dev
```

### 3) Frontend (React/Vite)

```bash
cd cvd-frontend
npm install
npm run dev
```

## ML Pipeline Entry Points

- `cvd-ai-python/src/data_preprocess.py`, `src/train.py`, `src/evaluate.py`: the old pipeline. Kept so the report can reproduce the earlier numbers. The app no longer uses its models.
- `cvd-ai-python/src/evaluate_honest.py`: the December 2026 re-evaluation (cross-validation, calibration, Framingham baseline). Use this one for results.
- `cvd-ai-python/src/train_final.py`: fit the one model the app serves (logistic regression, no balancing, all 4,240 rows) and save it with its whole pipeline to `Trained_Models/chd_risk_pipeline.pkl`. It reuses the pipeline from `evaluate_honest.py`.
- `cvd-ai-python/src/inference.py`: local model inference utility.

Example:

```bash
cd cvd-ai-python
python3 src/evaluate_honest.py
```

## Visual Outputs

The plots below come from the old evaluation (`src/evaluate.py`) and show the earlier, invalid numbers. Current plots are in `cvd-ai-python/reports/2026-12-reevaluation/`.

Evaluation artifacts are generated in `cvd-ai-python/VisualizedImages/`:

- `roc_curve.png`
- `confusion_matrix_best_model.png`
- `feature_importance_random_forest.png`
- `model_metrics.csv`

![ROC Curve](cvd-ai-python/VisualizedImages/roc_curve.png)
![Best Model Confusion Matrix](cvd-ai-python/VisualizedImages/confusion_matrix_best_model.png)
![Random Forest Feature Importance](cvd-ai-python/VisualizedImages/feature_importance_random_forest.png)

## Architecture Diagrams

- Class diagram: `docs/diagrams/ClassDiagram.drawio`
- Sequence diagram: `docs/diagrams/sequenceDiagram.drawio`

## Makefile Shortcuts

```bash
make train-final
make ml-api
make preprocess
make train
make evaluate
```
