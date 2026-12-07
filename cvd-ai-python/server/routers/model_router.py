from fastapi import APIRouter

from server.risk_model import predict_risk
from server.schemas.model_input import RiskInput, RiskOutput

router = APIRouter(tags=["Risk"])


@router.post("/risk", response_model=RiskOutput)
def risk(input_data: RiskInput) -> RiskOutput:
    """10-year coronary heart disease risk from the calibrated logistic regression,
    and the Framingham Risk Score for the same person."""
    return predict_risk(input_data)
