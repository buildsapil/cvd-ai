from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class RiskInput(BaseModel):
    """Raw measurements, in the units of the Framingham file. Nothing is scaled by the client.

    The seven inputs the Framingham Risk Score needs are required. The other
    eight may be left out (null). The saved pipeline fills them in the same way
    it did when it was tested.
    The limits only block impossible values. They are wider than the data.
    """

    male: int = Field(ge=0, le=1, description="1 = man, 0 = woman")
    age: float = Field(ge=18, le=100, description="years")
    currentSmoker: int = Field(ge=0, le=1)
    BPMeds: int = Field(ge=0, le=1, description="1 = takes blood pressure medicine")
    diabetes: int = Field(ge=0, le=1)
    sysBP: float = Field(ge=70, le=300, description="systolic blood pressure, mmHg")
    BMI: float = Field(ge=10, le=70, description="kg/m2")

    education: Optional[int] = Field(default=None, ge=1, le=4, description="1 to 4, as coded in the file")
    cigsPerDay: Optional[float] = Field(default=None, ge=0, le=100)
    prevalentStroke: Optional[int] = Field(default=None, ge=0, le=1)
    prevalentHyp: Optional[int] = Field(default=None, ge=0, le=1)
    totChol: Optional[float] = Field(default=None, ge=80, le=700, description="total cholesterol, mg/dL")
    diaBP: Optional[float] = Field(default=None, ge=40, le=160, description="diastolic blood pressure, mmHg")
    heartRate: Optional[float] = Field(default=None, ge=30, le=220, description="beats per minute")
    glucose: Optional[float] = Field(default=None, ge=30, le=600, description="mg/dL")


class RiskOutput(BaseModel):
    model: str
    # 10-year risk of coronary heart disease from the logistic regression, 0 to 1
    model_risk: float
    # 10-year risk of any cardiovascular disease from the Framingham Risk Score, 0 to 1
    framingham_risk: float
    # Share of people in the data who got coronary heart disease within 10 years
    dataset_rate: float
    # Inputs that were left out, with the value the pipeline used instead
    filled_in: Dict[str, float]
    # Inputs that are outside what the model saw in its data
    outside_training_range: List[str]
