from pathlib import Path

# cvd-ai-python folder
ML_ROOT = Path(__file__).resolve().parents[2]

# Folder with src/evaluate_honest.py (the pipeline code and the Framingham score)
SRC_DIR = ML_ROOT / "src"

# The one model the app serves. Made by src/train_final.py.
RISK_MODEL_PATH = ML_ROOT / "Trained_Models" / "chd_risk_pipeline.pkl"
