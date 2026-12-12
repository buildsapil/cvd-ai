# CVD-AI: predicting 10-year coronary heart disease risk, and how machine learning compares with the Framingham Risk Score

**Technical report. Apil Acharya.**

This is a technical report, not a peer-reviewed paper. It describes the models behind CVD-AI, a web-based risk calculator built as a final-year team project, and how they were evaluated. The headings loosely follow the TRIPOD+AI checklist, the reporting standard for clinical prediction models [1].

## Summary

- **Task.** Predict the chance that a person develops coronary heart disease within 10 years, from 15 routine measurements, using the public `framingham.csv` file (4,240 people, 644 cases).
- **Protocol.** Five model families (logistic regression, SVM, random forest, decision tree, KNN), each with three ways of handling class imbalance (none, class weights, SMOTE). Every preprocessing step sits inside the cross-validation. 5-fold cross-validation repeated 5 times gives 25 test folds. Results are mean ± standard deviation. (ROC-AUC measures how well a model ranks people by risk. 0.5 is a coin flip, 1.0 is perfect.)
- **Best model.** Plain logistic regression, ROC-AUC **0.725 ± 0.020**. It is also the model the web app serves.
- **Clinical baseline.** The published Framingham Risk Score, which needs no training, scores **0.717 ± 0.020** on the same test folds. Logistic regression is ahead by 0.008, in 23 of 25 folds. The gain is consistent but small.
- **Calibration.** Without balancing, logistic regression gives risks that match reality (average predicted 15.3%, true rate 15.2%). SMOTE and class weights did not improve ranking and made the risks about 2.9 times too high.
- **Complexity did not help.** SVM, random forest, KNN and decision tree all scored below logistic regression and below the Framingham score.

## 1. Background and goal

CVD-AI is a machine learning pipeline, a model API and a web app. A user enters routine measurements and sees an estimated 10-year risk, next to the Framingham Risk Score for the same values.

A risk shown to a person has to be right in two ways. It must rank people correctly (discrimination), and the number itself must be true (calibration). It also has to beat, or at least match, what doctors already use. The goal of this report is therefore narrow: **measure how well each model ranks and calibrates on people it has not seen, and compare it with the Framingham Risk Score.** The model settings were fixed in advance and not tuned.

## 2. Data

| Item | Value |
|---|---|
| Source | `framingham.csv`, a public file widely shared on Kaggle. It is understood to come from Framingham Heart Study teaching data. Its exact origin could not be verified |
| People | 4,240. Age 32 to 70. 43% men |
| Outcome | `TenYearCHD`: coronary heart disease within 10 years. 644 cases (15.2%) |
| Predictors | 15: sex, age, education, smoking (yes/no, cigarettes per day), blood pressure medicine, earlier stroke, hypertension, diabetes, total cholesterol, systolic and diastolic blood pressure, BMI, heart rate, glucose |
| Missing values | 582 people (13.7%) miss at least one value. Glucose is the largest gap (388), then education (105), blood pressure medicine (53), cholesterol (50), cigarettes per day (29), BMI (19), heart rate (1) |
| Cases per predictor | 644 / 15 = about 43 |

Nobody is excluded. The model has to work for the people it is meant for, including those with extreme values.

## 3. Methods

The evaluation script is `src/evaluate_honest.py`.

| Design choice | Why |
|---|---|
| All 4,240 people kept | Removing extreme values would remove the highest-risk people, the very people a risk tool is for |
| Filling missing values, scaling and SMOTE sit inside a scikit-learn `Pipeline` | Each step is learned from the training rows of a fold only, so test rows never shape the training (no leakage [5]) |
| 5-fold cross-validation, repeated 5 times (25 test folds), mean and SD reported | One split can be lucky or unlucky. 25 folds show the spread |
| Every model trained fresh inside each fold | A model is never tested on rows it was trained on |
| ROC-AUC, PR-AUC, Brier score, sensitivity at 90% specificity, average predicted risk, calibration plot | Accuracy says little when 85% of people are healthy |
| No balancing, class weights and SMOTE side by side | To see what balancing does to ranking and to the risks |
| Framingham Risk Score on the same test folds | To see what machine learning adds over clinical practice |
| Main model named before the first run, nothing tuned | No choice is ever made on a test fold |

Short explanations of the measures:

- **PR-AUC** is like ROC-AUC but focuses on the sick group. A coin flip scores 0.15 here.
- **Brier score** is the average squared gap between the predicted risk and what happened. Lower is better. Predicting 15.2% for everyone scores 0.129.
- **Sensitivity at 90% specificity**: if the alarm is set so that 90% of healthy people are correctly cleared, what share of future cases does it catch?
- **Calibration** asks whether the risks are true. Of people told "20%", about 20 in 100 should get the disease.

**Models.** Logistic regression, SVM, random forest, decision tree and KNN, with the settings in `src/train.py`. Plain logistic regression without balancing was named as the main model before the first run, because it is the standard method for clinical risk models.

**Baseline.** The Framingham Risk Score, BMI ("office") version, from D'Agostino et al. 2008 [2]. It uses age, sex, BMI, systolic blood pressure, blood pressure medicine, smoking and diabetes. The coefficients come from the Framingham Heart Study website [3]. It is reported two ways: as published, and recalibrated (two numbers fitted on the training folds so its risks match this outcome; its ranking does not change).

**Served model.** `src/train_final.py` fits the same pipeline as the main model on all 4,240 people and saves it as one file. The web app sends it raw measurements; missing optional inputs are filled by the pipeline, exactly as during evaluation.

## 4. Results

### 4.1 All models

Mean ± SD over 25 test folds. True rate is 0.152. Full table: `results.csv`.

| Model | Balancing | ROC-AUC | PR-AUC | Brier | Sens. at 90% spec. | Average predicted risk |
|---|---|---|---|---|---|---|
| Logistic regression | class weights | 0.726 ± 0.020 | 0.345 ± 0.029 | 0.210 | 0.30 | 0.442 |
| **Logistic regression** | **none (main model)** | **0.725 ± 0.020** | **0.347 ± 0.029** | **0.117** | **0.30** | **0.153** |
| Logistic regression | SMOTE | 0.724 ± 0.020 | 0.341 ± 0.027 | 0.211 | 0.30 | 0.440 |
| **Framingham Risk Score** | as published | **0.717 ± 0.020** | 0.330 ± 0.029 | 0.119 | 0.30 | 0.124 |
| Framingham Risk Score | recalibrated | 0.717 ± 0.020 | 0.330 ± 0.029 | 0.118 | 0.30 | 0.152 |
| Random forest | none | 0.704 ± 0.018 | 0.321 ± 0.029 | 0.119 | 0.30 | 0.157 |
| Random forest | class weights | 0.699 ± 0.016 | 0.313 ± 0.023 | 0.129 | 0.28 | 0.238 |
| SVM | class weights | 0.694 ± 0.022 | 0.273 ± 0.023 | 0.121 | 0.24 | 0.153 |
| Random forest | SMOTE | 0.689 ± 0.016 | 0.286 ± 0.022 | 0.148 | 0.26 | 0.294 |
| SVM | SMOTE | 0.660 ± 0.020 | 0.244 ± 0.020 | 0.203 | 0.21 | 0.379 |
| KNN | none | 0.656 ± 0.022 | 0.269 ± 0.031 | 0.127 | 0.23 | 0.140 |
| Decision tree | none | 0.642 ± 0.026 | 0.242 ± 0.025 | 0.143 | 0.23 | 0.152 |
| KNN | SMOTE | 0.641 ± 0.020 | 0.230 ± 0.021 | 0.255 | 0.20 | 0.421 |
| Decision tree | SMOTE | 0.631 ± 0.025 | 0.230 ± 0.022 | 0.213 | 0.20 | 0.331 |
| SVM | none | 0.614 ± 0.026 | 0.281 ± 0.032 | 0.125 | 0.28 | 0.152 |
| Decision tree | class weights | 0.608 ± 0.024 | 0.226 ± 0.021 | 0.231 | 0.21 | 0.347 |

![ROC-AUC and PR-AUC for every model](discrimination.png)

- **The simplest model is the best one.** Logistic regression leads on every measure. The more complex models (SVM, random forest, KNN, decision tree) are all below it, and all below the Framingham score.
- **SVM with SMOTE is clearly weaker.** It scores 0.66. Logistic regression beats it in all 25 folds, by 0.066 on average.
- **The models are modest.** At 90% specificity the best model catches about 30% of future cases.

### 4.2 Comparison with the Framingham Risk Score

| | Logistic regression | Framingham Risk Score |
|---|---|---|
| ROC-AUC | 0.725 ± 0.020 | 0.717 ± 0.020 |
| Brier score | 0.117 | 0.118 (recalibrated), 0.119 (as published) |
| Inputs | 15 | 7 |
| Trained on this data | Yes | No |

Logistic regression is ahead by **0.008** in ROC-AUC on average (SD of the difference 0.008). It is ahead in 23 of the 25 folds, so the gain is consistent, but it is small. A formula published in 2008, using 7 inputs and no training on this file, does almost as well as any model trained here.

As published, the Framingham score predicts an average risk of 12.4% against a true rate of 15.2%. This is the opposite of what one would expect, because the score predicts a wider outcome (all cardiovascular disease). The reason is unknown. It may be how this public file was put together.

### 4.3 Calibration and class balancing

![Calibration plot](calibration.png)

- **Without balancing, logistic regression is well calibrated.** Its average predicted risk is 15.3% and the true rate is 15.2%. The blue line sits on the dashed line.
- **SMOTE and class weights changed the risks, not the ranking.** For logistic regression, ROC-AUC stays the same (0.724 against 0.725), but the average predicted risk jumps to 44%, about 2.9 times the truth. The Brier score gets worse in all 25 folds (0.211 against 0.117).
- **This decides which model a calculator may show.** A person whose real risk is about 15% would be shown about 44% by a balanced model. The web app therefore serves logistic regression without balancing.
- This matches the warning of Van Calster et al.: a model can rank well and still give risks that are unsafe to show [4].

### 4.4 Men and women

| | People | True rate | Logistic regression ROC-AUC | Framingham ROC-AUC | Framingham average predicted risk |
|---|---|---|---|---|---|
| Men | 1,820 | 18.8% | 0.713 | 0.712 | 17.0% |
| Women | 2,420 | 12.4% | 0.722 | 0.714 | 9.0% |

Ranking is about the same for both. The published Framingham score underestimates risk more for women (9.0% predicted, 12.4% true) than for men. Logistic regression is calibrated for both groups (18.9% and 12.5% predicted).

### 4.5 Sensitivity to evaluation design

The project's initial pipeline (`src/data_preprocess.py`, `src/train.py`, `src/evaluate.py`) used a common but fragile design: extreme values removed from the whole file, missing values filled and features scaled on all rows, then one 80/20 split. Running both designs on the same data shows how much these choices matter. The numbers are in `run_info.json`.

| Design | SVM + SMOTE, ROC-AUC |
|---|---|
| Saved model scored on a different random split (576 of its 728 test rows were training rows) | 0.79 |
| Same saved model, only the 576 rows it was trained on | 0.93 |
| Same saved model, only the 152 rows it never saw (25 cases, so rough) | 0.46 |
| Retrained on a matching single split, extreme values removed | 0.65 |
| Extreme values removed, 25 test folds | 0.63 ± 0.02 (range 0.59 to 0.67) |
| All 4,240 people, 25 test folds (this report) | **0.66 ± 0.02** |

- **Testing on training rows is the largest effect by far.** A model saved from one random split and scored on another looks strong (0.79) because most of its "test" rows were training rows.
- **Removing extreme values changed who the model is for.** The filter dropped 601 of 4,240 people (14%). They were the highest-risk people: 26.6% of them developed heart disease, against 13.3% of those kept. Cases fell from 644 to 484, and only 19 of 109 people with diabetes were left. The score itself moved little (0.63 against 0.66).
- **Filling and scaling on all rows had no measurable effect here.** Running it both ways on the same folds changed ROC-AUC by less than 0.001. It is still avoided, because the effect can be large elsewhere [5].
- **Accuracy is misleading on this data.** In a test set where 88.5% of people are healthy, predicting "healthy" for everyone scores 88.5% accuracy.

## 5. Limits

- **The outcomes differ.** The model predicts coronary heart disease. The Framingham score predicts all cardiovascular disease, which also includes stroke and heart failure. Close, not identical.
- **Home advantage.** The Framingham score was built on Framingham people, and this file is understood to come from the same study. The comparison favours the score.
- **Teaching-grade data.** This public file is suitable for a report. It is not research-grade data, and its origin could not be verified.
- **No outside test.** Everything here is cross-validation inside one file. The models have not been tested on people from another place or time.
- **Yes/no outcome.** The file only says whether heart disease happened within 10 years. It has no dates, so people who left the study early cannot be handled properly.
- **No tuning.** The model settings were fixed. Tuned models might do a little better. That would need nested cross-validation.
- **Simple filling of missing values.** The median or the most common value from the training fold. Glucose is missing for 9% of people.
- **SMOTE and yes/no inputs.** SMOTE creates in-between values for yes/no inputs such as diabetes. This was kept so all balancing methods use the same settings.
- **Spread, not confidence intervals.** The SD over 25 folds shows how much the score moves between splits. The folds overlap, so it is not a formal confidence interval.
- **Sex groups only.** The file has no ethnicity or income data, so fairness could not be checked beyond sex.

## 6. Future work

1. **External validation.** Repeat the comparison on NHANES with linked death records: research-grade data from a different population.
2. **Time-to-event modelling.** With proper follow-up dates, use survival methods instead of a yes/no outcome.
3. **Clinical usefulness.** Decision curve analysis shows whether using the model leads to better decisions than treating everyone or no one.
4. **Tuning.** Tune inside nested cross-validation and report whether it changes the picture.

## 7. How to reproduce

From a clean checkout, in `cvd-ai-python`:

```bash
pip install -r requirements.txt
python src/evaluate_honest.py
```

It takes about 90 seconds on a laptop and rewrites every file in this folder. Random seeds are fixed in the script. Run with Python 3.12, scikit-learn 1.6.1, imbalanced-learn 0.12.4. Some harmless `ResourceTracker` messages may print while it runs.

| File | What it holds |
|---|---|
| `results.csv`, `results.md` | The main table |
| `fold_scores.csv` | Every model's score on each of the 25 folds |
| `paired_comparisons.csv` | Fold-by-fold differences between models |
| `by_sex.csv` | Results for men and women |
| `run_info.json` | Seeds, software versions, and the design comparison in section 4.5 |
| `discrimination.png`, `calibration.png` | The two plots |

## References

1. Collins GS, et al. TRIPOD+AI statement: updated guidance for reporting clinical prediction models that use regression or machine learning methods. BMJ. 2024;385:e078378.
2. D'Agostino RB, Vasan RS, Pencina MJ, Wolf PA, Cobain M, Massaro JM, Kannel WB. General cardiovascular risk profile for use in primary care. Circulation. 2008;117:743-53.
3. Framingham Heart Study. Cardiovascular Disease (10-year risk). https://www.framinghamheartstudy.org/fhs-risk-functions/cardiovascular-disease-10-year-risk/ (read 7 December 2026).
4. Van Calster B, et al. Calibration: the Achilles heel of predictive analytics. BMC Medicine. 2019;17:230.
5. Kapoor S, Narayanan A. Leakage and the reproducibility crisis in machine-learning-based science. Patterns. 2023;4(9):100804.
