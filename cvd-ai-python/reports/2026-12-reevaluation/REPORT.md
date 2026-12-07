# CVD-AI: an honest re-evaluation

**Technical report, December 2026. Apil Acharya.**

This is a technical report, not a peer-reviewed paper. It re-checks the models from my final-year project, CVD-AI. The headings loosely follow the TRIPOD+AI checklist, the reporting standard for clinical prediction models [1].

## Summary

- **What CVD-AI does.** It predicts the chance that a person gets coronary heart disease within 10 years, from 15 routine measurements, using the public `framingham.csv` file (4,240 people, 644 cases).
- **What we first reported.** The README said the best model was an SVM with ROC-AUC 0.79. (ROC-AUC measures how well a model ranks people by risk. 0.5 is a coin flip, 1.0 is perfect.)
- **What I found.** The 0.79 is not a real result. The saved SVM was tested on rows it had been trained on. The pipeline also removed 601 people as "outliers" before testing, including a quarter of all cases, and it showed risks that were about three times too high.
- **The honest numbers.** With all 4,240 people and repeated cross-validation, the same SVM setup scores **0.66**. The best model is plain logistic regression at **0.725 ± 0.020**.
- **The baseline.** The published Framingham Risk Score, which needs no training at all, scores **0.717 ± 0.020** on the same test folds. My best model beats it by 0.008. That is a small gain.
- **Calibration.** SMOTE and class weights did not improve ranking. They made the predicted risks about 2.9 times too high (average predicted risk 44%, true rate 15%).

## 1. Background and goal

CVD-AI was a team project: a machine learning pipeline, a model API and a web app. A user enters their measurements and sees a 10-year risk.

When I re-read the code in December 2026, I saw that the way we tested the models could not be trusted. The goal of this report is narrow: **measure how good these models really are, and compare them with a risk score doctors already use.** I did not try to build a better model. All model settings are the ones the project already had.

## 2. Data

| Item | Value |
|---|---|
| Source | `framingham.csv`, a public file widely shared on Kaggle. It is understood to come from Framingham Heart Study teaching data. I could not verify its exact origin |
| People | 4,240. Age 32 to 70. 43% men |
| Outcome | `TenYearCHD`: coronary heart disease within 10 years. 644 cases (15.2%) |
| Predictors | 15: sex, age, education, smoking (yes/no, cigarettes per day), blood pressure medicine, earlier stroke, hypertension, diabetes, total cholesterol, systolic and diastolic blood pressure, BMI, heart rate, glucose |
| Missing values | 582 people (13.7%) miss at least one value. Glucose is the largest gap (388), then education (105), blood pressure medicine (53), cholesterol (50), cigarettes per day (29), BMI (19), heart rate (1) |
| Cases per predictor | 644 / 15 = about 43 |

Nobody is excluded in this re-evaluation.

## 3. What was wrong

I confirmed each problem by running the old code. The numbers are in `run_info.json`.

**3.1 The saved SVM was tested on its own training rows.** This is the main reason for the 0.79. The saved model file came from an older script (`Model_Training/SVM.py`) that split the data with random seed 42. The evaluation script (`src/evaluate.py`) tested it on a split made with seed 4. The two splits are different. Of the 728 "test" rows, **576 (79%) had been used to train the model**. On those 576 rows the saved SVM scores 0.93. On the 152 rows it had never seen, it scores 0.46 (only 25 cases, so that number is rough). When I retrain the SVM exactly as `src/train.py` says and test it on the matching split, it scores **0.65**, not 0.79.

**3.2 "Outliers" were removed from the whole dataset before the split.** The filter dropped 601 of 4,240 people (14%). They were the highest-risk people: 26.6% of them got heart disease, against 13.3% of those kept. Cases fell from 644 to 484, so a quarter of all cases were gone before any testing. Of 109 people with diabetes, only 19 were left. A risk tool is meant for exactly these people, and the model never saw them.

**3.3 Missing values were filled and features were scaled using all rows.** This is leakage: the test rows shaped the numbers used in training. Leakage is one of the most common flaws in machine learning studies [5].

**3.4 One split, and the winner was picked on the test set.** A single 80/20 split with one seed can be lucky or unlucky. Choosing the "best" model by its test score makes the winner look better than it is.

**3.5 Accuracy was reported.** In the old test set, 88.5% of people were healthy. The saved decision tree scored 88.5% accuracy by predicting "healthy" for every single person.

**3.6 Risks were shown without a calibration check.** The models were trained on SMOTE-balanced data (SMOTE creates synthetic cases until both classes are the same size) and the model API returned their probabilities as they were.

**3.7 No baseline.** Nothing showed whether machine learning added anything over a formula that doctors already use.

## 4. What I changed

The new script is `src/evaluate_honest.py`. The old scripts are untouched.

| Old | New | Why |
|---|---|---|
| 601 people removed | All 4,240 kept | The model must be tested on the people it is for |
| Fill and scale on all rows, then split | Filling, scaling and SMOTE sit inside a scikit-learn `Pipeline` | Each step is learned from the training rows of that fold only |
| One 80/20 split | 5-fold cross-validation, repeated 5 times (25 test folds). I report the mean and the standard deviation (SD) | Shows the spread, not one lucky number |
| Saved model files from another split | Every model is trained fresh inside each fold | A model can never be tested on its own training rows |
| Accuracy | ROC-AUC, PR-AUC, Brier score, sensitivity at 90% specificity, average predicted risk, a calibration plot | Accuracy says nothing when 85% are healthy |
| SMOTE only | No balancing, class weights and SMOTE, side by side | To see what balancing does to ranking and to the risks |
| No baseline | Framingham Risk Score on the same test folds | To see what machine learning adds |

Short explanations of the measures:

- **PR-AUC** is like ROC-AUC but focuses on the sick group. A coin flip scores 0.15 here.
- **Brier score** is the average squared gap between the predicted risk and what happened. Lower is better. Predicting 15.2% for everyone scores 0.129.
- **Sensitivity at 90% specificity**: if the alarm is set so that 90% of healthy people are correctly cleared, what share of future cases does it catch?
- **Calibration** asks whether the risks are true. Of people told "20%", about 20 in 100 should get the disease.

**Models.** Logistic regression, SVM, random forest, decision tree and KNN, with the settings from `src/train.py`. Nothing was tuned, so no choice was ever made on a test fold. Before the first run I named plain logistic regression (no balancing) as the main model, because it is the standard method for clinical risk models.

**Baseline.** The Framingham Risk Score, BMI ("office") version, from D'Agostino et al. 2008 [2]. It uses age, sex, BMI, systolic blood pressure, blood pressure medicine, smoking and diabetes. I took the coefficients from the Framingham Heart Study website [3]. I report it two ways: as published, and recalibrated (two numbers fitted on the training folds so its risks match this outcome; its ranking does not change).

## 5. Results

### 5.1 Where the 0.79 went

| Step | SVM + SMOTE, ROC-AUC |
|---|---|
| README number (saved model, mismatched split) | 0.79 |
| Same model on the test rows it trained on (576 rows) | 0.93 |
| Retrained as `train.py` says, matching split, outliers removed | 0.65 |
| Same filtered data, 25 test folds | 0.63 ± 0.02 (range 0.59 to 0.67) |
| All 4,240 people, 25 test folds (honest) | **0.66 ± 0.02** |

Two things surprised me.

- The outlier filter did not push the score up. On the filtered data the SVM ranks slightly worse (0.63) than on everyone (0.66). The filter's harm is different: it changed who the model is for.
- The scaling leak had no measurable effect. Running it both ways on the same folds changed ROC-AUC by less than 0.001. It is still wrong, but it is not what moved the number here.

### 5.2 All models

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
| SVM (the old setup) | SMOTE | 0.660 ± 0.020 | 0.244 ± 0.020 | 0.203 | 0.21 | 0.379 |
| KNN | none | 0.656 ± 0.022 | 0.269 ± 0.031 | 0.127 | 0.23 | 0.140 |
| Decision tree | none | 0.642 ± 0.026 | 0.242 ± 0.025 | 0.143 | 0.23 | 0.152 |
| KNN | SMOTE | 0.641 ± 0.020 | 0.230 ± 0.021 | 0.255 | 0.20 | 0.421 |
| Decision tree | SMOTE | 0.631 ± 0.025 | 0.230 ± 0.022 | 0.213 | 0.20 | 0.331 |
| SVM | none | 0.614 ± 0.026 | 0.281 ± 0.032 | 0.125 | 0.28 | 0.152 |
| Decision tree | class weights | 0.608 ± 0.024 | 0.226 ± 0.021 | 0.231 | 0.21 | 0.347 |

![ROC-AUC and PR-AUC for every model](discrimination.png)

What the table says:

- **The simplest model is the best one.** Logistic regression leads on every measure. The more complex models (SVM, random forest, KNN, decision tree) are all below it, and all below the Framingham score.
- **The old "best" model is near the bottom.** SVM with SMOTE scores 0.66. Logistic regression beats it in all 25 folds, by 0.066 on average.
- **The models are modest.** At 90% specificity the best model catches about 30% of future cases.

### 5.3 The baseline comparison

| | Logistic regression | Framingham Risk Score |
|---|---|---|
| ROC-AUC | 0.725 ± 0.020 | 0.717 ± 0.020 |
| Brier score | 0.117 | 0.118 (recalibrated), 0.119 (as published) |
| Inputs | 15 | 7 |
| Trained on this data | Yes | No |

Logistic regression is ahead by **0.008** in ROC-AUC on average (SD of the difference 0.008). It is ahead in 23 of the 25 folds, so the gain is consistent, but it is small. A formula published in 2008, using 7 inputs and no training on this file, does almost as well as anything I trained.

As published, the Framingham score predicts an average risk of 12.4% against a true rate of 15.2%. I expected the opposite, because the score predicts a wider outcome (all cardiovascular disease). I do not know the reason. It may be how this public file was put together.

### 5.4 Calibration and SMOTE

![Calibration plot](calibration.png)

- **Without balancing, logistic regression is well calibrated.** Its average predicted risk is 15.3% and the true rate is 15.2%. The blue line sits on the dashed line.
- **SMOTE and class weights changed the risks, not the ranking.** For logistic regression, ROC-AUC stays the same (0.724 against 0.725), but the average predicted risk jumps to 44%, about 2.9 times the truth. The Brier score gets worse in all 25 folds (0.211 against 0.117).
- **This matters for the app.** A person whose real risk is about 15% would be shown about 44%. The project's model API returns the probabilities of SMOTE-trained models as they are.
- This matches what Van Calster et al. warn about: a model can rank well and still give risks that are unsafe to show [4].

### 5.5 Men and women

| | People | True rate | Logistic regression ROC-AUC | Framingham ROC-AUC | Framingham average predicted risk |
|---|---|---|---|---|---|
| Men | 1,820 | 18.8% | 0.713 | 0.712 | 17.0% |
| Women | 2,420 | 12.4% | 0.722 | 0.714 | 9.0% |

Ranking is about the same for both. The published Framingham score underestimates risk more for women (9.0% predicted, 12.4% true) than for men. Logistic regression is calibrated for both groups (18.9% and 12.5% predicted).

## 6. Limits

- **The outcomes differ.** My outcome is coronary heart disease. The Framingham score predicts all cardiovascular disease, which also includes stroke and heart failure. Close, not identical.
- **Home advantage.** The Framingham score was built on Framingham people, and this file is understood to come from the same study. The comparison favours the score.
- **Teaching-grade data.** This public file is fine for a report. It is not research-grade data, and I could not verify its origin.
- **No outside test.** Everything here is cross-validation inside one file. I have not tested the models on people from another place or time.
- **Yes/no outcome.** The file only says whether heart disease happened within 10 years. It has no dates, so people who left the study early cannot be handled properly.
- **No tuning.** I kept the project's model settings. Tuned models might do a little better. That would need nested cross-validation to stay honest.
- **Simple filling of missing values.** I used the median or the most common value from the training fold. Glucose is missing for 9% of people.
- **SMOTE and yes/no inputs.** SMOTE creates in-between values for yes/no inputs such as diabetes. I kept this so the comparison with the old pipeline is fair.
- **Spread, not confidence intervals.** The SD over 25 folds shows how much the score moves between splits. The folds overlap, so it is not a formal confidence interval.
- **Sex groups only.** The file has no ethnicity or income data, so I could not check fairness beyond sex.

## 7. What I would do next

1. **Fix the app.** Serve the logistic regression without SMOTE, so users see calibrated risks. Retrain it on all rows and save it with its pipeline.
2. **Test on other data.** Repeat this on NHANES with linked death records, which is real research data from a different population.
3. **Use the dates.** With proper follow-up data, use survival methods instead of a yes/no outcome.
4. **Check usefulness, not only accuracy.** Decision curve analysis shows whether using the model leads to better decisions than treating everyone or no one.
5. **Tune inside nested cross-validation**, and report whether it changes the picture.

## 8. How to reproduce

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
| `run_info.json` | Seeds, software versions, and the old-pipeline checks from section 3 |
| `discrimination.png`, `calibration.png` | The two plots |

## References

1. Collins GS, et al. TRIPOD+AI statement: updated guidance for reporting clinical prediction models that use regression or machine learning methods. BMJ. 2024;385:e078378.
2. D'Agostino RB, Vasan RS, Pencina MJ, Wolf PA, Cobain M, Massaro JM, Kannel WB. General cardiovascular risk profile for use in primary care. Circulation. 2008;117:743-53.
3. Framingham Heart Study. Cardiovascular Disease (10-year risk). https://www.framinghamheartstudy.org/fhs-risk-functions/cardiovascular-disease-10-year-risk/ (read 7 December 2026).
4. Van Calster B, et al. Calibration: the Achilles heel of predictive analytics. BMC Medicine. 2019;17:230.
5. Kapoor S, Narayanan A. Leakage and the reproducibility crisis in machine-learning-based science. Patterns. 2023;4(9):100804.
