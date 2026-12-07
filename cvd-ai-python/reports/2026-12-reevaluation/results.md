Mean ± standard deviation over 25 test folds (5-fold cross-validation repeated 5 times). 4240 people, 644 cases. Observed rate 0.152, so a well calibrated model has a mean predicted risk near that. Lower Brier is better. Sorted by ROC-AUC.

| Model | Balancing | ROC-AUC | PR-AUC | Brier | Sens. at 90% spec. | Mean predicted risk |
|---|---|---|---|---|---|---|
| Logistic Regression | class weights | 0.726 ± 0.020 | 0.345 ± 0.029 | 0.210 ± 0.004 | 0.304 ± 0.046 | 0.442 |
| Logistic Regression | no balancing | 0.725 ± 0.020 | 0.347 ± 0.029 | 0.117 ± 0.003 | 0.301 ± 0.046 | 0.153 |
| Logistic Regression | SMOTE | 0.724 ± 0.020 | 0.341 ± 0.027 | 0.211 ± 0.004 | 0.301 ± 0.045 | 0.440 |
| Framingham Risk Score (as published) | not applicable | 0.717 ± 0.020 | 0.330 ± 0.029 | 0.119 ± 0.003 | 0.297 ± 0.039 | 0.124 |
| Framingham Risk Score (recalibrated) | not applicable | 0.717 ± 0.020 | 0.330 ± 0.029 | 0.118 ± 0.003 | 0.297 ± 0.039 | 0.152 |
| Random Forest | no balancing | 0.704 ± 0.018 | 0.321 ± 0.029 | 0.119 ± 0.002 | 0.295 ± 0.036 | 0.157 |
| Random Forest | class weights | 0.699 ± 0.016 | 0.313 ± 0.023 | 0.129 ± 0.003 | 0.283 ± 0.040 | 0.238 |
| SVM | class weights | 0.694 ± 0.022 | 0.273 ± 0.023 | 0.121 ± 0.002 | 0.243 ± 0.045 | 0.153 |
| Random Forest | SMOTE | 0.689 ± 0.016 | 0.286 ± 0.022 | 0.148 ± 0.004 | 0.259 ± 0.034 | 0.294 |
| SVM | SMOTE | 0.660 ± 0.020 | 0.244 ± 0.020 | 0.203 ± 0.007 | 0.211 ± 0.034 | 0.379 |
| KNN | no balancing | 0.656 ± 0.022 | 0.269 ± 0.031 | 0.127 ± 0.003 | 0.231 ± 0.040 | 0.140 |
| Decision Tree | no balancing | 0.642 ± 0.026 | 0.242 ± 0.025 | 0.143 ± 0.007 | 0.233 ± 0.046 | 0.152 |
| KNN | SMOTE | 0.641 ± 0.020 | 0.230 ± 0.021 | 0.255 ± 0.008 | 0.195 ± 0.039 | 0.421 |
| Decision Tree | SMOTE | 0.631 ± 0.025 | 0.230 ± 0.022 | 0.213 ± 0.010 | 0.195 ± 0.048 | 0.331 |
| SVM | no balancing | 0.614 ± 0.026 | 0.281 ± 0.032 | 0.125 ± 0.002 | 0.275 ± 0.047 | 0.152 |
| Decision Tree | class weights | 0.608 ± 0.024 | 0.226 ± 0.021 | 0.231 ± 0.009 | 0.208 ± 0.032 | 0.347 |
