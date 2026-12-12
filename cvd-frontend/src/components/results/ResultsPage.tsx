import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { resultsData } from "@/data/results";
import { EVAL_SCRIPT_URL, REPORT_URL } from "@/lib/report";
import { BySex } from "./BySex";
import { CalibrationChart } from "./CalibrationChart";
import { ComparisonChart } from "./ComparisonChart";
import { HeadlineCards } from "./HeadlineCards";
import { ResultsTable } from "./ResultsTable";

const { rows, cases, inputs } = resultsData.data;
const { nSplits, nRepeats } = resultsData.protocol;
const folds = nSplits * nRepeats;
const modelRows = resultsData.results.filter((r) => !r.config.startsWith("Framingham")).length;

// Every number on this page comes from src/data/results.ts, which
// cvd-ai-python/src/export_web_results.py writes from the evaluation outputs.
export function ResultsPage() {
  return (
    <article className="mx-auto max-w-5xl px-4 py-8">
      <header className="max-w-3xl">
        <h1 className="text-2xl font-semibold sm:text-3xl">Model results</h1>
        <p className="mt-2 text-lg text-sub">
          How every trained model performed on the same test folds, next to the Framingham Risk Score.
        </p>
      </header>

      <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-4 border-y border-line py-5 text-sm sm:grid-cols-3">
        <Fact term="Compared">
          5 model families (logistic regression, SVM, random forest, decision tree, KNN) × 3 ways of handling class
          imbalance (none, class weights, SMOTE). KNN has no class-weight option, so {modelRows} models in all, plus
          the Framingham Risk Score as published and recalibrated.
        </Fact>
        <Fact term="Data">
          {rows.toLocaleString("en-US")} people, {cases} of whom developed coronary heart disease within 10 years.{" "}
          {inputs} routine inputs. Nobody is excluded.
        </Fact>
        <Fact term="Protocol">
          {nSplits}-fold cross-validation repeated {nRepeats} times: {folds} test folds. Filling, scaling and balancing
          are learned on the training rows of each fold only. Results are mean ± standard deviation (SD).
        </Fact>
      </dl>

      <Section
        title="The model in the calculator"
        lead="Logistic regression with no class balancing, named as the main model before testing. Mean ± SD over the 25 test folds."
      >
        <HeadlineCards />
      </Section>

      <Section title="All models compared" lead="Choose a measure. The model in the calculator is shown in blue.">
        <ComparisonChart />
      </Section>

      <Section
        title="Calibration"
        lead="Whether the predicted risks are true: of people given 20%, about 20 in 100 should develop the disease."
      >
        <CalibrationChart />
      </Section>

      <Section title="Full table" lead={`All ${resultsData.results.length} rows and every measure.`}>
        <ResultsTable />
      </Section>

      <Section title="Men and women" lead="The model in the calculator and the Framingham Risk Score, scored for each sex separately.">
        <BySex />
      </Section>

      <aside className="mt-12 rounded border border-line bg-wash p-4 text-sm text-ink">
        <p>
          The <a href={REPORT_URL} className="link">technical report</a> explains each measure and discusses the
          results. The page <Link to="/methods" className="link">How it was tested</Link> gives a short summary. All
          numbers come from{" "}
          <a href={EVAL_SCRIPT_URL} className="link">
            the evaluation script
          </a>{" "}
          (fixed seed {resultsData.protocol.seed}), so anyone can reproduce them.
        </p>
      </aside>
    </article>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-semibold text-ink">{term}</dt>
      <dd className="mt-1 text-sub">{children}</dd>
    </div>
  );
}

function Section({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-1 max-w-3xl text-sub">{lead}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}
