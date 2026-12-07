// The number inputs of the calculator.
// "allowed" only blocks impossible values. It matches the limits in
// cvd-ai-python/server/schemas/model_input.py.
// "inData" is the lowest and highest value in the 4,240 people the model
// learned from (Trained_Models/chd_risk_pipeline.json). Outside it the model
// is guessing, so the form warns but still lets the user continue.

export type NumberFieldName =
  | "age"
  | "cigsPerDay"
  | "totChol"
  | "sysBP"
  | "diaBP"
  | "BMI"
  | "heartRate"
  | "glucose";

export interface NumberField {
  name: NumberFieldName;
  label: string;
  unit: string;
  allowed: [number, number];
  inData: [number, number];
  required: boolean;
  step?: string;
}

export const NUMBER_FIELDS: Record<NumberFieldName, NumberField> = {
  age: { name: "age", label: "Age", unit: "years", allowed: [18, 100], inData: [32, 70], required: true },
  cigsPerDay: { name: "cigsPerDay", label: "Cigarettes per day", unit: "cigarettes", allowed: [0, 100], inData: [0, 70], required: true },
  sysBP: { name: "sysBP", label: "Systolic blood pressure", unit: "mmHg", allowed: [70, 300], inData: [83.5, 295], required: true },
  diaBP: { name: "diaBP", label: "Diastolic blood pressure", unit: "mmHg", allowed: [40, 160], inData: [48, 142.5], required: true },
  BMI: { name: "BMI", label: "Body mass index (BMI)", unit: "kg/m²", allowed: [10, 70], inData: [15.54, 56.8], required: true, step: "0.1" },
  totChol: { name: "totChol", label: "Total cholesterol", unit: "mg/dL", allowed: [80, 700], inData: [107, 696], required: false },
  glucose: { name: "glucose", label: "Blood glucose", unit: "mg/dL", allowed: [30, 600], inData: [40, 394], required: false },
  heartRate: { name: "heartRate", label: "Resting heart rate", unit: "beats/min", allowed: [30, 220], inData: [44, 143], required: false },
};

// The file codes education as 1 to 4. These are the labels usually given with
// the public file. Its exact origin could not be verified (REPORT.md, section 2).
export const EDUCATION_OPTIONS = [
  { value: "1", label: "Some high school" },
  { value: "2", label: "High school diploma or GED" },
  { value: "3", label: "Some college or vocational school" },
  { value: "4", label: "College degree" },
];

// Plain names for every model input, used when the result lists what was left blank.
export const INPUT_LABEL: Record<string, { label: string; unit: string }> = {
  education: { label: "Education", unit: "" },
  cigsPerDay: { label: "Cigarettes per day", unit: "" },
  totChol: { label: "Total cholesterol", unit: "mg/dL" },
  diaBP: { label: "Diastolic blood pressure", unit: "mmHg" },
  heartRate: { label: "Resting heart rate", unit: "beats/min" },
  glucose: { label: "Blood glucose", unit: "mg/dL" },
  prevalentStroke: { label: "Earlier stroke", unit: "" },
  prevalentHyp: { label: "Hypertension", unit: "" },
  age: { label: "Age", unit: "years" },
  sysBP: { label: "Systolic blood pressure", unit: "mmHg" },
  BMI: { label: "BMI", unit: "kg/m²" },
};

// Returns an error text, or null when the value is fine. Empty is fine for optional fields.
export function checkNumber(field: NumberField, text: string): string | null {
  if (text.trim() === "") {
    return field.required ? "Enter a value." : null;
  }
  const value = Number(text);
  if (!Number.isFinite(value)) return "Enter a number.";
  const [low, high] = field.allowed;
  if (value < low || value > high) return `Must be between ${low} and ${high} ${field.unit}.`;
  return null;
}

// True when the value is valid but outside what the model saw in its data.
export function isOutsideData(field: NumberField, text: string): boolean {
  if (text.trim() === "" || checkNumber(field, text)) return false;
  const value = Number(text);
  return value < field.inData[0] || value > field.inData[1];
}
