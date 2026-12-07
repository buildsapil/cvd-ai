import { Link } from "react-router-dom";
import type { RiskOutput } from "@/services/api";
import { INPUT_LABEL } from "@/lib/fields";
import { MAIN_MODEL } from "@/lib/report";
import type { SaveState } from "./CalculatorPage";
import { AskBox } from "./AskBox";

const percent = (risk: number) => `${(risk * 100).toFixed(1)}%`;

// "About 15 in 100", with the two ends handled so it never says "0 in 100" or "100 in 100".
function inHundred(risk: number): { count: number; text: string } {
  const count = Math.round(risk * 100);
  if (count < 1) return { count: 0, text: "Fewer than 1 in 100" };
  if (count > 99) return { count: 100, text: "More than 99 in 100" };
  return { count, text: `About ${count} in 100` };
}

export function RiskResult({ result, saveState }: { result: RiskOutput; saveState: SaveState }) {
  const headline = inHundred(result.model_risk);
  const filledIn = Object.entries(result.filled_in).filter(([name]) => INPUT_LABEL[name]?.unit);
  const educationBlank = "education" in result.filled_in;

  return (
    <section aria-labelledby="result-title" className="rounded border border-line p-5">
      <h2 id="result-title" className="text-sm font-semibold uppercase tracking-wide text-sub">
        Estimated 10-year risk
      </h2>
      <p className="mt-2 text-3xl font-semibold leading-tight">{headline.text}</p>
      <p className="mt-1">
        people with these values develop coronary heart disease within 10 years ({percent(result.model_risk)}).
      </p>

      <IconGrid filled={headline.count} />

      <h3 className="mt-6 font-semibold">For comparison</h3>
      <div className="mt-2 space-y-3">
        <Bar label="This model" note="Coronary heart disease" risk={result.model_risk} strong />
        <Bar label="Framingham Risk Score" note="All cardiovascular disease" risk={result.framingham_risk} />
        <Bar label="Average in the data" note="Coronary heart disease" risk={result.dataset_rate} />
      </div>
      <p className="mt-3 text-sm text-sub">
        The Framingham Risk Score is a published formula from 2008. It predicts a wider outcome (all cardiovascular
        disease, which also includes stroke and heart failure), so the two numbers are close but not the same thing.
      </p>

      <h3 className="mt-6 font-semibold">Read this before you use the number</h3>
      <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
        <li>
          <strong>This is not a diagnosis.</strong> It is a statistical estimate from a student research project. Talk
          to a doctor about your own health.
        </li>
        <li>
          <strong>The model is modest.</strong> Its ROC-AUC is {MAIN_MODEL.rocAuc} (0.5 is a coin flip, 1.0 is
          perfect). When set to correctly clear 90% of healthy people, it catches {MAIN_MODEL.sensAt90Spec} of future
          cases.
        </li>
        <li>
          On average its risks match what happened in the data: average predicted risk {MAIN_MODEL.meanPredictedRisk},
          true rate {MAIN_MODEL.trueRate}. It has not been tested on people outside that one data file.
        </li>
        {result.outside_training_range.length > 0 && (
          <li className="text-warn">
            Outside the data the model learned from:{" "}
            {result.outside_training_range.map((name) => INPUT_LABEL[name]?.label ?? name).join(", ")}. The estimate
            is less reliable here.
          </li>
        )}
        {(filledIn.length > 0 || educationBlank) && (
          <li>
            Left blank, so the model used the middle value from its data:{" "}
            {[
              ...filledIn.map(([name, value]) => `${INPUT_LABEL[name].label} (${value} ${INPUT_LABEL[name].unit})`),
              ...(educationBlank ? ["Education"] : []),
            ].join(", ")}
            .
          </li>
        )}
      </ul>

      <p className="mt-4 text-sm">
        <Link to="/methods" className="link">
          How the model was tested, and its limits
        </Link>
      </p>

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="font-semibold">Ask about this result</h3>
        <p className="mb-3 mt-1 text-sm text-sub">
          Answered by a language model (OpenAI gpt-4o-mini), not a doctor. General information only. It can be wrong.
          It is told the two risk numbers above and nothing else about you.
        </p>
        <AskBox
          key={`${result.model_risk}-${result.framingham_risk}`}
          context={{
            riskPercentage: Number((result.model_risk * 100).toFixed(1)),
            framinghamPercentage: Number((result.framingham_risk * 100).toFixed(1)),
          }}
          starters={["Explain this result in plain words", "Why do the two numbers differ?"]}
          placeholder="For example: what is coronary heart disease?"
        />
      </div>

      <p className="mt-4 border-t border-line pt-3 text-sm text-sub">
        {saveState === "saving" && "Saving to your history…"}
        {saveState === "saved" && (
          <>
            Saved to your{" "}
            <Link to="/history" className="link">
              history
            </Link>
            .
          </>
        )}
        {saveState === "failed" && (
          <span className="text-bad">This result could not be saved to your history. The result above is still correct.</span>
        )}
        {saveState === "signed-out" && (
          <>
            This result is not saved.{" "}
            <Link to="/login" className="link">
              Sign in
            </Link>{" "}
            to keep a history.
          </>
        )}
      </p>
    </section>
  );
}

// 100 small figures, the first `filled` of them dark. Shows the risk as a count of people.
function IconGrid({ filled }: { filled: number }) {
  return (
    <div
      role="img"
      aria-label={`${filled} of 100 figures are filled in.`}
      className="mt-4 grid max-w-[13rem] grid-cols-10 gap-1"
    >
      {Array.from({ length: 100 }, (_, i) => (
        <svg key={i} viewBox="0 0 12 20" aria-hidden="true" className={i < filled ? "fill-accent" : "fill-line"}>
          <circle cx="6" cy="3.5" r="3" />
          <path d="M1.5 9.5a2.5 2.5 0 0 1 2.5-2.5h4a2.5 2.5 0 0 1 2.5 2.5V20h-9z" />
        </svg>
      ))}
    </div>
  );
}

// One plain horizontal bar on a 0 to 100% scale.
function Bar({ label, note, risk, strong = false }: { label: string; note: string; risk: number; strong?: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>
          <span className={strong ? "font-semibold" : ""}>{label}</span> <span className="text-sub">· {note}</span>
        </span>
        <span className="font-semibold tabular-nums">{percent(risk)}</span>
      </div>
      <div className="mt-1 h-2 rounded-sm bg-wash">
        <div
          className={`h-2 rounded-sm ${strong ? "bg-accent" : "bg-sub/50"}`}
          style={{ width: `${Math.max(risk * 100, 0.5)}%` }}
        />
      </div>
    </div>
  );
}
