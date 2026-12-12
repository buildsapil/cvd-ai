# CVD-AI

**A 10-year coronary heart disease risk calculator, evaluated against the Framingham Risk Score.**

Live: **https://cvd-ai.vercel.app** · Technical report: [REPORT.md](cvd-ai-python/reports/2026-12-reevaluation/REPORT.md)

CVD-AI estimates the chance that a person develops coronary heart disease within 10 years, from 15 routine measurements. Five machine learning model families, each with three ways of handling class imbalance, were evaluated with repeated cross-validation and compared with the Framingham Risk Score, a formula already used in clinical practice. The calculator serves the model with the best overall results: plain logistic regression, which has the highest PR-AUC, the lowest Brier score and risks that match reality.

It is a research project. It is not a medical device and does not give medical advice.

<img src="docs/screenshots/calculator-result.jpg" alt="The calculator with a result of about 31 in 100, shown as a grid of 100 figures, with the form progress on the left and the AI assistant panel below the result" width="760">

## What the site does

| Page | What you get |
|---|---|
| [Calculator](https://cvd-ai.vercel.app) | Enter your values. Get one risk, written as "about N in 100 people", next to the Framingham Risk Score for the same values and the average in the data (15.2%). An AI assistant beside the form explains the result in plain words. No account needed. |
| [Results](https://cvd-ai.vercel.app/results) | Every model's results in interactive charts: ranking, calibration, every test fold, and men and women. |
| [Methods](https://cvd-ai.vercel.app/methods) | The data, the evaluation design, the full results table, both plots and the limits. |
| [Ask a question](https://cvd-ai.vercel.app/assistant) | General heart-health questions answered by a language model (OpenAI gpt-4o-mini). Clearly labelled, no diagnosis, no treatment advice. |
| History | Saved results and a trend chart for signed-in users. |

## Results

All 4,240 people, 5-fold cross-validation repeated 5 times (25 test folds), mean ± standard deviation.

| Model | ROC-AUC | Brier score | Average predicted risk (true rate 0.152) |
| --- | ---: | ---: | ---: |
| **Logistic regression, no balancing (served by the app)** | **0.725 ± 0.020** | **0.117** | **0.153** |
| Framingham Risk Score (published formula, not trained here) | 0.717 ± 0.020 | 0.119 | 0.124 |
| Random forest, no balancing | 0.704 ± 0.018 | 0.119 | 0.157 |
| SVM, class weights | 0.694 ± 0.022 | 0.121 | 0.153 |
| SVM, SMOTE | 0.660 ± 0.020 | 0.203 | 0.379 |
| KNN, no balancing | 0.656 ± 0.022 | 0.127 | 0.140 |
| Decision tree, no balancing | 0.642 ± 0.026 | 0.143 | 0.152 |

ROC-AUC measures how well a model ranks people by risk. 0.5 is a coin flip, 1.0 is perfect. The Brier score is the average squared gap between predicted risk and outcome; lower is better.

- **The simplest model is the best one.** Plain logistic regression beats every more complex model.
- **The gain over clinical practice is small but consistent.** It is 0.008 ahead of the Framingham Risk Score, in 23 of 25 folds. The score uses 7 inputs and needs no training.
- **Its risks are true on average.** Average predicted risk 15.3%, true rate 15.2%, and calibrated for men and women separately.
- **Class balancing hurts the risks.** SMOTE and class weights leave the ranking unchanged but make the predicted risks about 2.9 times too high, so the app serves the unbalanced model.
- **The model is modest.** When set to correctly clear 90% of healthy people, it catches about 30% of future cases.

All 16 model and balancing combinations are in [results.md](cvd-ai-python/reports/2026-12-reevaluation/results.md). Section 4.5 of the report shows how much single-split testing and removing extreme values can change these numbers.

<img src="docs/screenshots/results.jpg" alt="The Results page: ROC-AUC of every model, mean and one standard deviation over 25 test folds, with each fold as a faint dot. Logistic regression without balancing is highlighted." width="760">

## Evaluation design

| Choice | Why |
|---|---|
| All 4,240 people kept, nobody excluded | The model has to work for the highest-risk people too |
| Filling missing values, scaling and SMOTE inside one scikit-learn `Pipeline` | Each step is learned from the training rows of a fold only, so there is no leakage |
| 5-fold cross-validation repeated 5 times | Shows the spread over 25 test folds, not one lucky split |
| ROC-AUC, PR-AUC, Brier score, sensitivity at 90% specificity, calibration | Accuracy says little when 85% of people are healthy |
| Framingham Risk Score on the same folds | Shows what machine learning adds over clinical practice |
| Main model named in advance, nothing tuned | No choice is ever made on a test fold |

The headings of the report loosely follow TRIPOD+AI, the reporting standard for clinical prediction models.

## How it is built

```text
Browser (React + Vite, on Vercel)
   |
   |-- POST /risk --------> Model server (FastAPI, on Render)
   |                          one saved pipeline: fill missing values -> scale -> logistic regression
   |                          plus the Framingham Risk Score formula
   |
   '-- /api/... ----------> Backend (Express + MongoDB, on Render)
                              accounts, saved history, assistant (OpenAI gpt-4o-mini)
```

| Folder | What is in it |
|---|---|
| `cvd-ai-python/` | The evaluation, the training script, the saved model and the FastAPI model server. |
| `cvd-frontend/` | The React app. The calculator only needs the model server. |
| `cvd-backend/` | The Express API for accounts, saved results and the assistant. Optional. |
| `docs/` | Diagrams and screenshots. |

The model server takes raw measurements. Nothing is scaled in the browser. Blank optional inputs are filled by the saved pipeline, the same way they were filled during evaluation. Inputs outside the range seen in training are flagged in the result.

## Run it locally

The calculator, Results and Methods pages need only steps 1 and 2.

**1. Model server** (Python 3.12)

```bash
cd cvd-ai-python
python3 -m pip install -r requirements.txt
python3 run_server.py
```

It runs on `http://localhost:8001`. Use the pinned versions. The saved model only loads with the scikit-learn version it was saved with, and the server stops at startup if they differ.

**2. Frontend**

```bash
cd cvd-frontend
cp .env.example .env
npm install
npm run dev
```

It runs on `http://localhost:5173`.

**3. Backend** (optional: accounts, history, assistant)

```bash
cd cvd-backend
cp .env.example .env   # then fill in MONGODB_URI, JWT_SECRET, OPENAI_API_KEY
npm install
npm run dev
```

Without `MONGODB_URI` it still starts and serves the assistant only.

## Reproduce the results

```bash
cd cvd-ai-python
python3 src/evaluate_honest.py   # about 2 minutes, rewrites reports/2026-12-reevaluation/
python3 src/train_final.py       # fits the model the app serves, on all 4,240 rows
```

Random seeds are fixed, so a rerun gives the same files byte for byte.

| Script | What it does |
|---|---|
| `src/evaluate_honest.py` | The evaluation: cross-validation, calibration, Framingham baseline, the design comparison. |
| `src/train_final.py` | Fits the served model and saves it with its whole pipeline to `Trained_Models/chd_risk_pipeline.pkl`. It reuses the pipeline from the evaluation script. |
| `src/data_preprocess.py`, `src/train.py`, `src/evaluate.py` | The project's initial single-split pipeline, used in the design comparison (report section 4.5). The app does not use its models. |

## Deploying

| Part | Where | Notes |
|---|---|---|
| Frontend | Vercel | Needs `VITE_ML_API_URL`. The backend address is in `cvd-frontend/src/lib/config.ts`; `VITE_BACKEND_URL` overrides it. |
| Model server | Render | Python 3.12. Needs `ALLOWED_ORIGINS` set to the frontend address. |
| Backend | Render | [`render.yaml`](render.yaml) is a ready blueprint. It asks for `MONGODB_URI` and `OPENAI_API_KEY`. `FRONTEND_URL` must be the frontend address. |

## Limits

- The data is a public teaching file (`framingham.csv`), not research-grade data. Its exact origin could not be verified.
- Everything is cross-validation inside that one file. The model has not been tested on people from another place or time.
- The model predicts coronary heart disease. The Framingham score predicts all cardiovascular disease. The two are close, not identical.
- The data covers ages 32 to 70. Outside that range the calculator warns that the estimate is less reliable.

The full list, and next steps such as external validation on NHANES, are in sections 5 and 6 of the [report](cvd-ai-python/reports/2026-12-reevaluation/REPORT.md).

## Architecture diagrams

- Class diagram: `docs/diagrams/ClassDiagram.drawio`
- Sequence diagram: `docs/diagrams/sequenceDiagram.drawio`

## License

MIT. See [LICENSE](LICENSE).
