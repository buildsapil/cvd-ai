import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { cvdReportsApi, riskApi } from "@/services/api";
import type { RiskInput, RiskOutput } from "@/services/api";
import { EDUCATION_OPTIONS, NUMBER_FIELDS, checkNumber, isOutsideData } from "@/lib/fields";
import type { NumberFieldName } from "@/lib/fields";
import { MODEL_USED } from "@/lib/report";
import { RiskResult } from "./RiskResult";
import { AssistantPanel } from "./AssistantPanel";
import { QUESTION_INPUT_ID } from "./AskBox";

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

// The three parts of the form, for the progress line and the checks beside each heading.
// "required" must be answered; "optional" may be blank but must be valid if filled in.
interface SectionPlan {
  id: string;
  title: string;
  required: string[];
  optional: string[];
}

function sectionPlans(values: FormValues): SectionPlan[] {
  return [
    { id: "about-you", title: "About you", required: ["sex", "age"], optional: ["education"] },
    { id: "measurements", title: "Measurements", required: ["sysBP", "diaBP", "BMI"], optional: ["totChol", "glucose", "heartRate"] },
    {
      id: "history",
      title: "History",
      required: [
        ...YES_NO_QUESTIONS.map((question) => question.name),
        ...(values.yesNo.currentSmoker === "yes" ? ["cigsPerDay"] : []),
      ],
      optional: [],
    },
  ];
}

// Smooth scrolling, unless the reader asked the system for less motion.
const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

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
  const [bmiNote, setBmiNote] = useState("");
  const [assistantInView, setAssistantInView] = useState(true);
  const resultRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // After a new result is drawn, scroll to it and put keyboard focus on its heading,
  // so the next Tab continues from there.
  const moveToResult = useRef(false);
  useEffect(() => {
    if (!moveToResult.current || !result || loading) return;
    moveToResult.current = false;
    resultRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    document.getElementById("result-title")?.focus({ preventScroll: true });
  }, [result, loading]);

  // Notes whether the assistant panel is on screen. When it is not, a small bar offers a way back to it.
  useEffect(() => {
    const panel = document.getElementById("assistant");
    if (!panel) return;
    const observer = new IntersectionObserver(([entry]) => setAssistantInView(entry.isIntersecting));
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  // Progress is worked out from the same rules as the error messages, but shown without them.
  const liveErrors = validate(values);
  const sections = sectionPlans(values).map((plan) => {
    const answered = plan.required.filter((name) => !liveErrors[name]).length;
    const optionalOk = plan.optional.every((name) => !liveErrors[name]);
    return { ...plan, answered, done: answered === plan.required.length && optionalOk };
  });
  const requiredTotal = sections.reduce((sum, section) => sum + section.required.length, 0);
  const requiredAnswered = sections.reduce((sum, section) => sum + section.answered, 0);
  const section = (id: string) => sections.find((item) => item.id === id)!;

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
    if (h > 0 && w > 0) {
      const bmi = (w / (h * h)).toFixed(1);
      setNumber("BMI", bmi);
      setBmiNote(`BMI set to ${bmi}.`);
    } else {
      setBmiNote("Enter both height and weight.");
    }
  };
  // Enter in the height or weight box fills in BMI instead of sending the whole form.
  const bmiOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      bmiFromHeightWeight();
    }
  };

  const goToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  };

  // Brings the assistant into view and puts the cursor in its question box.
  const goToAssistant = () => {
    const panel = document.getElementById("assistant");
    if (!panel) return;
    const top = panel.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.6) panel.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    document.getElementById(QUESTION_INPUT_ID)?.focus({ preventScroll: true });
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
      // Wait one render so the fields carry their error state, then go to the first one.
      window.setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }

    const input = toRiskInput(values);
    setLoading(true);
    setSlow(false);
    setServerError(null);
    resultRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" }); // shows the "Calculating" panel
    // The first request after a quiet period is slow. After a few seconds, add one calm line so it does not look stuck.
    const slowTimer = window.setTimeout(() => setSlow(true), 4000);
    try {
      const output = await riskApi.estimate(input);
      setResult(output);
      setSaveState("signed-out");
      if (user) saveToHistory(input, output);
      moveToResult.current = true;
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
    <fieldset aria-invalid={errors[name] ? "true" : "false"} tabIndex={-1} className="rounded">
      <legend className="font-medium">{legend}</legend>
      <div className="mt-1 flex gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex h-10 min-w-24 cursor-pointer items-center gap-2 rounded border px-3 transition-colors duration-150 hover:border-sub/60 has-[:checked]:border-accent has-[:checked]:bg-accent-wash has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/25 ${
              errors[name] ? "border-bad" : "border-line"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={current === option.value}
              onChange={() => onPick(option.value)}
              className="h-4 w-4 accent-accent focus-visible:outline-none"
            />
            {option.label}
          </label>
        ))}
      </div>
      <p className="mt-1 min-h-5 text-sm text-bad">{errors[name]}</p>
    </fieldset>
  );

  const context = result
    ? {
        riskPercentage: Number((result.model_risk * 100).toFixed(1)),
        framinghamPercentage: Number((result.framingham_risk * 100).toFixed(1)),
      }
    : undefined;
  const allAnswered = requiredAnswered === requiredTotal;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold sm:text-3xl">10-year heart disease risk calculator</h1>
      <p className="mt-2 max-w-2xl text-lg text-sub">
        Estimates 10-year coronary heart disease risk from 15 routine measurements. A student research project,
        not medical advice.
      </p>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
        <li>
          <Link to="/methods" className="link">Methods</Link>
          <span className="text-sub"> · how the model was evaluated and its limits</span>
        </li>
        <li>
          <Link to="/results" className="link">See all model results</Link>
        </li>
        <li>
          <button type="button" onClick={goToAssistant} className="link">
            Ask the AI assistant
          </button>
          <span className="text-sub"> · general questions and your result, answered by a language model</span>
        </li>
      </ul>

      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="lg:col-span-7">
          <nav
            aria-label="Form progress"
            className="z-10 -mx-4 mb-6 border-b border-line bg-white px-4 py-3 lg:sticky lg:top-0 lg:mx-0 lg:px-0"
          >
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium tabular-nums">
                {requiredAnswered} of {requiredTotal} required answers
              </span>
              <span className="hidden text-sub sm:inline">
                {allAnswered ? "Ready to calculate" : "Optional fields may stay blank"}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Required answers given"
              aria-valuemin={0}
              aria-valuemax={requiredTotal}
              aria-valuenow={requiredAnswered}
              className="mt-2 h-1 overflow-hidden rounded-full bg-wash"
            >
              <div
                className="h-1 rounded-full bg-accent transition-[width] duration-200 ease-out"
                style={{ width: `${(requiredAnswered / requiredTotal) * 100}%` }}
              />
            </div>
            <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {sections.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => goToSection(item.id)}
                    className="flex items-center gap-1.5 rounded py-0.5 text-sub transition-colors duration-150 hover:text-ink"
                  >
                    <StepMark done={item.done} />
                    <span className={item.done ? "text-ink" : ""}>{item.title}</span>
                    <span className="sr-only">{item.done ? ", complete" : `, ${item.answered} of ${item.required.length} answered`}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          <Section {...section("about-you")}>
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
                  className="field-input mt-1 cursor-pointer sm:max-w-sm"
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

          <Section {...section("measurements")}>
            <p className="mb-4 text-sm text-sub">
              Optional fields may be left blank. The model then uses the middle value from its data.
            </p>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {numberInput("sysBP")}
              {numberInput("diaBP")}
              <div>
                {numberInput("BMI")}
                <details className="group mb-2 text-sm">
                  <summary className="link inline-flex cursor-pointer list-none items-center gap-1 rounded [&::-webkit-details-marker]:hidden">
                    <svg viewBox="0 0 12 12" aria-hidden="true" className="h-3 w-3 fill-current transition-transform duration-150 group-open:rotate-90">
                      <path d="M4 2l5 4-5 4z" />
                    </svg>
                    Work it out from height and weight
                  </summary>
                  <div className="mt-2 flex animate-appear flex-wrap items-end gap-3">
                    <label className="block">
                      Height (cm)
                      <input type="number" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} onKeyDown={bmiOnEnter} className="field-input mt-1 w-28" />
                    </label>
                    <label className="block">
                      Weight (kg)
                      <input type="number" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} onKeyDown={bmiOnEnter} className="field-input mt-1 w-28" />
                    </label>
                    <button type="button" onClick={bmiFromHeightWeight} className="btn-quiet">
                      Fill in BMI
                    </button>
                  </div>
                  <p className="mt-1 min-h-5 text-sub" aria-live="polite">
                    {bmiNote}
                  </p>
                </details>
              </div>
              {numberInput("totChol")}
              {numberInput("glucose")}
              {numberInput("heartRate")}
            </div>
          </Section>

          <Section {...section("history")}>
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
                    <div className="animate-appear sm:max-w-xs">{numberInput("cigsPerDay")}</div>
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
                setHeight("");
                setWeight("");
                setBmiNote("");
                formRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
              }}
            >
              Clear
            </button>
            <span className="text-sm tabular-nums text-sub">
              {allAnswered ? "All required answers given." : `${requiredTotal - requiredAnswered} required ${requiredTotal - requiredAnswered === 1 ? "answer" : "answers"} left.`}
            </span>
          </div>
          <p className="mt-3 text-sm text-sub">
            Your values are sent to the model server to compute the result. They are stored only if you are signed in.
          </p>
        </form>

        <aside aria-label="Result and assistant" className="flex flex-col gap-6 lg:col-span-5">
          <div ref={resultRef} className="scroll-mt-4" aria-live="polite">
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
              <RiskResult result={result} saveState={user ? saveState : "signed-out"} onAsk={goToAssistant} />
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

          {/* Stays at the bottom of the screen while the result is in view and the assistant is not.
              It lives inside this column, so on a phone it never covers the form. */}
          <div className="sticky bottom-4 z-10 -mt-6 h-0">
            <button
              type="button"
              onClick={goToAssistant}
              tabIndex={assistantInView ? -1 : 0}
              aria-hidden={assistantInView}
              className={`absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 rounded border border-accent/25 bg-accent-wash px-4 py-3 text-left shadow-sm transition-opacity duration-150 hover:border-accent/50 ${
                assistantInView ? "pointer-events-none opacity-0" : "opacity-100"
              }`}
            >
              <span>
                <span className="font-semibold text-accent-dark">AI assistant</span>
                <span className="text-sub"> · language model</span>
                <span className="block text-sm text-ink">
                  {result ? "Ask what this result means" : "Ask about any measurement"}
                </span>
              </span>
              <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4 shrink-0 fill-none stroke-accent" strokeWidth="1.8">
                <path d="M8 3v10M3.5 8.5L8 13l4.5-4.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>

          <div className="lg:sticky lg:top-4">
            <AssistantPanel context={context} />
          </div>
        </aside>
      </div>
    </div>
  );
}

interface SectionProps {
  id: string;
  title: string;
  done: boolean;
  answered: number;
  required: string[];
  children: ReactNode;
}

function Section({ id, title, done, answered, required, children }: SectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mb-8">
      <div className="mb-4 flex items-baseline justify-between gap-3 border-b border-line pb-2">
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {title}
        </h2>
        <span className={`flex items-center gap-1.5 text-sm tabular-nums ${done ? "text-accent" : "text-sub"}`}>
          <StepMark done={done} />
          {done ? "Complete" : `${answered} of ${required.length} required`}
        </span>
      </div>
      {children}
    </section>
  );
}

// A small circle, with a check inside once the part is complete.
function StepMark({ done }: { done: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4 shrink-0 self-center">
      {done ? (
        <>
          <circle cx="8" cy="8" r="7.5" className="fill-accent" />
          <path d="M4.5 8.2l2.3 2.3 4.7-4.9" className="fill-none stroke-white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <circle cx="8" cy="8" r="6.75" className="fill-none stroke-line" strokeWidth="1.5" />
      )}
    </svg>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="animate-appear rounded border border-line bg-wash p-5">{children}</div>;
}
