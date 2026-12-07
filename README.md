# CVD-AI

**A 10-year heart disease risk calculator, and an honest account of how well it works.**

Live: **https://cvd-ai.vercel.app** · Technical report: [REPORT.md](cvd-ai-python/reports/2026-12-reevaluation/REPORT.md)

CVD-AI estimates the chance that a person gets coronary heart disease within 10 years, from 15 routine measurements. It started as a final-year team project. In December 2026 the models were tested again from scratch, the first results turned out to be wrong, and the app was rebuilt around what the new tests showed.

It is a student research project. It is not a medical device and does not give medical advice.

<img src="docs/screenshots/calculator-result.jpg" alt="The calculator with a result: about 29 in 100, shown as a grid of 100 figures, next to the Framingham Risk Score and the dataset average" width="760">

## What the site does

| Page | What you get |
|---|---|
| [Calculator](https://cvd-ai.vercel.app) | Enter your values. Get one risk, written as "about N in 100 people". Next to it: the Framingham Risk Score for the same values, and the average in the data (15.2%). No account needed. |
| [How it was tested](https://cvd-ai.vercel.app/methods) | The data, the full results table, both plots, what we got wrong first, and the limits. |
| Ask a question | General heart-health questions answered by a language model. Clearly labelled, no diagnosis, no treatment advice. Shown only while the backend is online. |
| History | Saved results for signed-in users. Shown only while the backend is online. |

## The short version of the results

All 4,240 people, 5-fold cross-validation repeated 5 times (25 test folds), mean ± standard deviation.

| Model | ROC-AUC | Brier score | Average predicted risk (true rate 0.152) |
| --- | ---: | ---: | ---: |
| **Logistic regression, no balancing (the model in the app)** | **0.725 ± 0.020** | 0.117 | 0.153 |
| Framingham Risk Score (published formula, not trained here) | 0.717 ± 0.020 | 0.119 | 0.124 |
| Random forest, no balancing | 0.704 ± 0.018 | 0.119 | 0.157 |
| SVM, class weights | 0.694 ± 0.022 | 0.121 | 0.153 |
| SVM, SMOTE (the old "best" model) | 0.660 ± 0.020 | 0.203 | 0.379 |
| KNN, no balancing | 0.656 ± 0.022 | 0.127 | 0.140 |
| Decision tree, no balancing | 0.642 ± 0.026 | 0.143 | 0.152 |

ROC-AUC measures how well a model ranks people by risk. 0.5 is a coin flip, 1.0 is perfect.

- **The simplest model is the best one.** Plain logistic regression beats every more complex model.
- **The gain over clinical practice is small.** It is 0.008 ahead of the Framingham Risk Score, a formula from 2008 that needs no training.
- **Its risks are true on average.** Average predicted risk 15.3%, true rate 15.2%.
- **The model is modest.** When set to correctly clear 90% of healthy people, it catches about 30% of future cases.

All 16 model and balancing combinations are in [results.md](cvd-ai-python/reports/2026-12-reevaluation/results.md).

## What we got wrong first

This README used to say the best model was an SVM with ROC-AUC 0.79. That number was not real.

- The saved SVM was tested on rows it had been trained on: 576 of the 728 test rows.
- 601 people were removed as "outliers" before testing. They included a quarter of all cases.
- The models were trained on SMOTE-balanced data, so the risks shown were about three times too high.
- The old app also sent the inputs to the models on the wrong scale. A healthy 40-year-old woman who does not smoke was shown about 70%. The current model gives her about 3%.

Tested honestly, that SVM scores 0.66. The [report](cvd-ai-python/reports/2026-12-reevaluation/REPORT.md) explains each problem and how it was found. The old numbers and plots are kept in the repository so the story can be checked.

<img src="docs/screenshots/how-it-was-tested.jpg" alt="The How it was tested page" width="420"> <img src="docs/screenshots/calculator-result-phone.jpg" alt="The calculator on a phone" width="210">

## How it is built

```text
Browser (React + Vite, on Vercel)
   |
   |-- POST /risk --------> Model server (FastAPI, on Render)
   |                          one saved pipeline: fill missing values -> scale -> logistic regression
   |                          plus the Framingham Risk Score formula
   |
   '-- /api/... ----------> Backend (Express + MongoDB)
                              accounts, saved history, assistant (OpenAI gpt-4o-mini)
```

| Folder | What is in it |
|---|---|
| `cvd-ai-python/` | The evaluation, the training script, the saved model and the FastAPI model server. |
| `cvd-frontend/` | The React app. The calculator only needs the model server. |
| `cvd-backend/` | The Express API for accounts, saved results and the assistant. Optional. |
| `docs/` | Diagrams and screenshots. |

The model server takes raw measurements. Nothing is scaled in the browser. Blank optional inputs are filled by the saved pipeline, the same way they were filled when the model was tested.

## Run it locally

The calculator and the "How it was tested" page need only steps 1 and 2.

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

Without `MONGODB_URI` it still starts and serves the assistant only. When the frontend cannot reach the backend, it hides the sign-in, history and assistant links.

## Reproduce the results

```bash
cd cvd-ai-python
python3 src/evaluate_honest.py   # about 90 seconds, rewrites reports/2026-12-reevaluation/
python3 src/train_final.py       # fits the model the app serves, on all 4,240 rows
```

| Script | What it does |
|---|---|
| `src/evaluate_honest.py` | The December 2026 re-evaluation: cross-validation, calibration, Framingham baseline. Use this one for results. |
| `src/train_final.py` | Fits the one model the app serves and saves it with its whole pipeline to `Trained_Models/chd_risk_pipeline.pkl`. It reuses the pipeline from `evaluate_honest.py`. |
| `src/data_preprocess.py`, `src/train.py`, `src/evaluate.py` | The old pipeline. Kept so the report can reproduce the earlier numbers. The app no longer uses its models. |

The plots in `cvd-ai-python/VisualizedImages/` come from the old evaluation and show the earlier, invalid numbers. Current plots are in `cvd-ai-python/reports/2026-12-reevaluation/`.

## Deploying

| Part | Where | Notes |
|---|---|---|
| Frontend | Vercel | Needs `VITE_ML_API_URL`. The backend address is in `cvd-frontend/src/lib/config.ts`; `VITE_BACKEND_URL` overrides it. |
| Model server | Render | Python 3.12. Needs `ALLOWED_ORIGINS` set to the frontend address. |
| Backend | Any Node host | [`render.yaml`](render.yaml) is a ready blueprint for Render. It asks for `MONGODB_URI` and `OPENAI_API_KEY`. `FRONTEND_URL` must be the frontend address. |

## Limits

- The data is a public teaching file (`framingham.csv`), not research-grade data. Its exact origin could not be verified.
- Everything is cross-validation inside that one file. The model has not been tested on people from another place or time.
- The model predicts coronary heart disease. The Framingham score predicts all cardiovascular disease. The two are close, not identical.
- The data covers ages 32 to 70. Outside that range the calculator warns that the estimate is less reliable.

The full list is in section 6 of the [report](cvd-ai-python/reports/2026-12-reevaluation/REPORT.md).

## Architecture diagrams

- Class diagram: `docs/diagrams/ClassDiagram.drawio`
- Sequence diagram: `docs/diagrams/sequenceDiagram.drawio`

## License

MIT. See [LICENSE](LICENSE).
