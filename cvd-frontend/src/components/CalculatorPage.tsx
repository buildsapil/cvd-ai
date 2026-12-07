import { useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { cvdReportsApi, riskApi } from "@/services/api";
import type { RiskInput, RiskOutput } from "@/services/api";
import { EDUCATION_OPTIONS, NUMBER_FIELDS, checkNumber, isOutsideData } from "@/lib/fields";
import type { NumberFieldName } from "@/lib/fields";
import { MODEL_USED } from "@/lib/report";
import { RiskResult } from "./RiskResult";
import { useBackendStatus } from "../hooks/useBackendStatus";

type YesNo = "" | "yes" | "no";
type YesNoName = "currentSmoker" | "BPMeds" | "diabetes" | "prevalentStroke" | "prevalentHyp";

interface FormValues {
  sex: "" | "female" | "male";
  education: string;
  numbers: Record<NumberFieldName, string>;
  yesNo: Record<YesNoName, YesNo>;
}

const EMPTY: FormValues = {
  sex: "",
  education: "",
  numbers: { age: "", cigsPerDay: "", totChol: "", sysBP: "", diaBP: "", BMI: "", heartRate: "", glucose: "" },
  yesNo: { currentSmoker: "", BPMeds: "", diabetes: "", prevalentStroke: "", prevalentHyp: "" },
};

const YES_NO_QUESTIONS: { name: YesNoName; label: string; hint?: string }[] = [
  { name: "currentSmoker", label: "Do you smoke cigarettes now?" },
  { name: "BPMeds", label: "Do you take medicine for blood pressure?" },
  { name: "prevalentHyp", label: "Have you been told you have high blood pressure (hypertension)?" },
  { name: "diabetes", label: "Do you have diabetes?" },
  { name: "prevalentStroke", label: "Have you ever had a stroke?" },
];

export type SaveState = "signed-out" | "saving" | "saved" | "failed";

// Finds every problem in the form. Keys are field names, values are the text shown under the field.
function validate(values: FormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!values.sex) errors.sex = "Choose one.";
  for (const field of Object.values(NUMBER_FIELDS)) {
    if (field.name === "cigsPerDay" && values.yesNo.currentSmoker !== "yes") continue; // only asked of smokers
    const problem = checkNumber(field, values.numbers[field.name]);
    if (problem) errors[field.name] = problem;
  }
  for (const question of YES_NO_QUESTIONS) {
    if (!values.yesNo[question.name]) errors[question.name] = "Choose yes or no.";
  }
  const sys = Number(values.numbers.sysBP);
  const dia = Number(values.numbers.diaBP);
  if (!errors.sysBP && !errors.diaBP && dia >= sys) {
    errors.diaBP = "Diastolic pressure must be lower than systolic pressure.";
  }
  return errors;
}

// Turns the form into what the model server expects. Blank optional fields become null.
function toRiskInput(values: FormValues): RiskInput {
  const num = (name: NumberFieldName) => (values.numbers[name].trim() === "" ? null : Number(values.numbers[name]));
  const bit = (name: YesNoName) => (values.yesNo[name] === "yes" ? 1 : 0);
  return {
    male: values.sex === "male" ? 1 : 0,
    age: Number(values.numbers.age),
    education: values.education ? Number(values.education) : null,
    currentSmoker: bit("currentSmoker"),
    cigsPerDay: values.yesNo.currentSmoker === "yes" ? num("cigsPerDay") : 0,
    BPMeds: bit("BPMeds"),
    prevalentStroke: bit("prevalentStroke"),
    prevalentHyp: bit("prevalentHyp"),
    diabetes: bit("diabetes"),
    totChol: num("totChol"),
    sysBP: Number(values.numbers.sysBP),
    diaBP: num("diaBP"),
    BMI: Number(values.numbers.BMI),
    heartRate: num("heartRate"),
    glucose: num("glucose"),
  };
}

export function CalculatorPage() {
  const { user } = useAuth();
  const backend = useBackendStatus();
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [result, setResult] = useState<RiskOutput | null>(null);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("signed-out");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);

  // After the first failed submit, keep the messages in step with what the user types.
  const update = (next: FormValues) => {
    setValues(next);
    if (showErrors) setErrors(validate(next));
  };
  const setNumber = (name: NumberFieldName, text: string) =>
    update({ ...values, numbers: { ...values.numbers, [name]: text } });
  const setYesNo = (name: YesNoName, answer: YesNo) =>
    update({ ...values, yesNo: { ...values.yesNo, [name]: answer } });

  const bmiFromHeightWeight = () => {
    const h = Number(height) / 100;
    const w = Number(weight);
    if (h > 0 && w > 0) setNumber("BMI", (w / (h * h)).toFixed(1));
  };

  // Keeps a copy in the signed-in user's history. The result is shown either way.
  const saveToHistory = async (input: RiskInput, output: RiskOutput) => {
    setSaveState("saving");
    const used = (name: "diaBP" | "heartRate" | "glucose" | "totChol") => input[name] ?? output.filled_in[name];
    const percent = output.model_risk * 100;
    try {
      await cvdReportsApi.createReport({
        userAge: Math.round(input.age),
        userGender: input.male === 1 ? "male" : "female",
        // The saved record needs every measurement. For a blank field it stores
        // the value the model used, and additionalInfo.filledIn says which ones.
        healthData: {
          sysBP: input.sysBP,
          diaBP: used("diaBP"),
          BMI: input.BMI,
          heartRate: used("heartRate"),
          glucose: used("glucose"),
          totChol: used("totChol"),
        },
        predictionResult: {
          // The record format needs a band. These are the usual 10-year bands (under 10%, 10 to 20%, over 20%).
          // The app does not show them.
          riskLevel: percent < 10 ? "low" : percent <= 20 ? "medium" : "high",
          riskScore: percent,
          recommendations: ["This is a research estimate, not a diagnosis."],
          modelUsed: MODEL_USED,
          additionalInfo: {
            framinghamRisk: output.framingham_risk * 100,
            filledIn: Object.keys(output.filled_in),
          },
        },
      });
      setSaveState("saved");
    } catch {
      setSaveState("failed");
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    setShowErrors(true);
    if (Object.keys(found).length > 0) {
      const first = document.querySelector<HTMLElement>('[aria-invalid="true"]');
      first?.focus();
      return;
    }

    const input = toRiskInput(values);
    setLoading(true);
    setSlow(false);
    setServerError(null);
    // The first request after a quiet period is slow. After a few seconds, add one calm line so it does not look stuck.
    const slowTimer = window.setTimeout(() => setSlow(true), 4000);
    try {
      const output = await riskApi.estimate(input);
      setResult(output);
      setSaveState("signed-out");
      if (user) saveToHistory(input, output);
      window.setTimeout(() => resultRef.current?.scrollIntoView({ block: "start" }), 0);
    } catch (error) {
      setResult(null);
      setServerError(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      window.clearTimeout(slowTimer);
      setLoading(false);
    }
  };

  const numberInput = (name: NumberFieldName) => {
    const field = NUMBER_FIELDS[name];
    const text = values.numbers[name];
    const error = errors[name];
    const outside = isOutsideData(field, text);
    return (
      <div>
        <label htmlFor={name} className="block font-medium">
          {field.label}
          {!field.required && <span className="font-normal text-sub"> (optional)</span>}
        </label>
        <p id={`${name}-hint`} className="text-sm text-sub">
          {field.unit}. In the data: {field.inData[0]} to {field.inData[1]}.
        </p>
        <input
          id={name}
          name={name}
          type="number"
          inputMode="decimal"
          step={field.step ?? "any"}
          value={text}
          onChange={(e) => setNumber(name, e.target.value)}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={`${name}-hint ${name}-msg`}
          className="field-input mt-1"
        />
        <p id={`${name}-msg`} className="mt-1 min-h-5 text-sm">
          {error ? (
            <span className="text-bad">{error}</span>
          ) : outside ? (
            <span className="text-warn">
              Outside the data the model learned from. The estimate is less reliable here.
            </span>
          ) : null}
        </p>
      </div>
    );
  };

  const radioGroup = (name: string, legend: string, options: { value: string; label: string }[], current: string, onPick: (value: string) => void) => (
    <fieldset aria-invalid={errors[name] ? "true" : "false"} tabIndex={-1}>
      <legend className="font-medium">{legend}</legend>
      <div className="mt-1 flex gap-6">
        {options.map((option) => (
          <label key={option.value} className="flex items-center gap-2 py-1">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={current === option.value}
              onChange={() => onPick(option.value)}
              className="h-4 w-4 accent-accent"
            />
            {option.label}
          </label>
        ))}
      </div>
      <p className="min-h-5 text-sm text-bad">{errors[name]}</p>
    </fieldset>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold sm:text-3xl">10-year heart disease risk calculator</h1>
      <p className="mt-2 max-w-2xl text-lg text-sub">
        Estimates 10-year coronary heart disease risk from 15 routine measurements. A student research project,
        not medical advice.
      </p>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
        <li>
          <Link to="/methods" className="link">How it was tested</Link>
          <span className="text-sub"> · the results, the mistakes we fixed, the limits</span>
        </li>
        {backend.assistant && (
          <li>
            <Link to="/assistant" className="link">Ask a question</Link>
            <span className="text-sub"> · general heart-health questions, answered by a language model</span>
          </li>
        )}
      </ul>

      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <form onSubmit={handleSubmit} noValidate className="lg:col-span-7">
          <Section title="About you">
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {radioGroup(
                "sex",
                "Sex",
                [
                  { value: "female", label: "Female" },
                  { value: "male", label: "Male" },
                ],
                values.sex,
                (value) => update({ ...values, sex: value as FormValues["sex"] })
              )}
              {numberInput("age")}
              <div className="sm:col-span-2">
                <label htmlFor="education" className="block font-medium">
                  Education <span className="font-normal text-sub">(optional)</span>
                </label>
                <select
                  id="education"
                  value={values.education}
                  onChange={(e) => update({ ...values, education: e.target.value })}
                  className="field-input mt-1 sm:max-w-sm"
                >
                  <option value="">Prefer not to say</option>
                  {EDUCATION_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-sm text-sub">
                  The data records four levels. It is one of the 15 inputs, so it is asked here.
                </p>
              </div>
            </div>
          </Section>

          <Section title="Measurements">
            <p className="mb-4 text-sm text-sub">
              Optional fields may be left blank. The model then uses the middle value from its data.
            </p>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {numberInput("sysBP")}
              {numberInput("diaBP")}
              <div>
                {numberInput("BMI")}
                <details className="text-sm">
                  <summary className="link cursor-pointer">Work it out from height and weight</summary>
                  <div className="mt-2 flex flex-wrap items-end gap-3">
                    <label className="block">
                      Height (cm)
                      <input type="number" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} className="field-input mt-1 w-28" />
                    </label>
                    <label className="block">
                      Weight (kg)
                      <input type="number" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} className="field-input mt-1 w-28" />
                    </label>
                    <button type="button" onClick={bmiFromHeightWeight} className="btn-quiet">
                      Fill in BMI
                    </button>
                  </div>
                </details>
              </div>
              {numberInput("totChol")}
              {numberInput("glucose")}
              {numberInput("heartRate")}
            </div>
          </Section>

          <Section title="History">
            <div className="grid gap-y-2">
              {YES_NO_QUESTIONS.map((question) => (
                <div key={question.name}>
                  {radioGroup(
                    question.name,
                    question.label,
                    [
                      { value: "yes", label: "Yes" },
                      { value: "no", label: "No" },
                    ],
                    values.yesNo[question.name],
                    (value) => setYesNo(question.name, value as YesNo)
                  )}
                  {question.name === "currentSmoker" && values.yesNo.currentSmoker === "yes" && (
                    <div className="sm:max-w-xs">{numberInput("cigsPerDay")}</div>
                  )}
                </div>
              ))}
            </div>
          </Section>

          {showErrors && Object.keys(errors).length > 0 && (
            <p role="alert" className="mb-3 text-bad">
              {Object.keys(errors).length === 1 ? "One field needs" : `${Object.keys(errors).length} fields need`} attention above.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn" disabled={loading}>
              {loading ? "Calculating…" : "Calculate risk"}
            </button>
            <button
              type="button"
              className="btn-quiet"
              onClick={() => {
                setValues(EMPTY);
                setErrors({});
                setShowErrors(false);
                setResult(null);
                setServerError(null);
              }}
            >
              Clear
            </button>
          </div>
          <p className="mt-3 text-sm text-sub">
            Your values are sent to the model server to compute the result. They are stored only if you are signed in.
          </p>
        </form>

        <div ref={resultRef} className="scroll-mt-4 lg:col-span-5" aria-live="polite">
          <div>
            {loading ? (
              <Panel>
                <p className="flex items-center gap-3 font-medium" role="status">
                  <span
                    aria-hidden="true"
                    className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent"
                  />
                  Calculating…
                </p>
                {slow && <p className="mt-2 text-sm text-sub">This can take a little longer the first time.</p>}
              </Panel>
            ) : serverError ? (
              <Panel>
                <p className="font-medium text-bad">No result</p>
                <p className="mt-2 text-sm">{serverError}</p>
                <p className="mt-2 text-sm text-sub">Nothing was calculated. Please try again in a moment.</p>
              </Panel>
            ) : result ? (
              <RiskResult result={result} saveState={user ? saveState : "signed-out"} />
            ) : (
              <Panel>
                <p className="font-medium">Your result will appear here</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-sub">
                  <li>One risk estimate from a logistic regression model.</li>
                  <li>The Framingham Risk Score for the same values, for comparison.</li>
                  <li>The average in the data the model learned from.</li>
                </ul>
              </Panel>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-4 border-b border-line pb-2 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="rounded border border-line bg-wash p-5">{children}</div>;
}
