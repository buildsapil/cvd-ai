import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  BY_SEX,
  DATA,
  EVAL_SCRIPT_URL,
  FRAMINGHAM,
  MAIN_MODEL,
  REPO_URL,
  REPORT_FOLDER_URL,
  REPORT_URL,
  RESULTS,
  TRAIN_SCRIPT_URL,
  WHERE_079_WENT,
} from "@/lib/report";

// Everything on this page is taken from the technical report (REPORT.md).
// The numbers live in src/lib/report.ts.
export function MethodsPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold sm:text-3xl">How it was tested</h1>
      <p className="mt-2 text-lg text-sub">
        A short version of the technical report from December 2026. The{" "}
        <a href={REPORT_URL} className="link">
          full report
        </a>{" "}
        has every number and the code to reproduce it.
      </p>

      <Section title="What the model is">
        <p>
          The calculator uses one model: plain logistic regression, with no class balancing. It takes 15 routine
          measurements and gives the chance that a person gets coronary heart disease within 10 years.
        </p>
        <p>
          Logistic regression was named as the main model before the first test run, because it is the standard method
          for clinical risk models. No settings were tuned.
        </p>
        <p>
          The model in the app is the same pipeline that was tested (fill missing values, scale, model), fitted once
          on all {DATA.people} people. See{" "}
          <a href={TRAIN_SCRIPT_URL} className="link">
            train_final.py
          </a>
          .
        </p>
      </Section>

      <Section title="The data">
        <TableWrap>
          <table className="table-plain">
            <tbody>
              <Row head="Source">
                <code>framingham.csv</code>, a public file widely shared on Kaggle. It is understood to come from
                Framingham Heart Study teaching data. Its exact origin could not be verified.
              </Row>
              <Row head="People">{DATA.people}. Age {DATA.ageRange}. 43% men.</Row>
              <Row head="Outcome">
                Coronary heart disease within 10 years. {DATA.cases} cases ({DATA.caseRate}).
              </Row>
              <Row head="Inputs">
                15: sex, age, education, smoking (yes/no, cigarettes per day), blood pressure medicine, earlier stroke,
                hypertension, diabetes, total cholesterol, systolic and diastolic blood pressure, BMI, heart rate,
                glucose.
              </Row>
              <Row head="Missing values">
                582 people (13.7%) miss at least one value. Glucose is the largest gap (388 people).
              </Row>
            </tbody>
          </table>
        </TableWrap>
        <p>Nobody is excluded.</p>
      </Section>

      <Section title="How it was tested">
        <ul className="list-disc space-y-1 pl-5">
          <li>5-fold cross-validation, repeated 5 times. That gives 25 test folds. Results are the mean and the standard deviation (SD).</li>
          <li>Every model is trained fresh inside each fold, so a model is never tested on its own training rows.</li>
          <li>Filling missing values, scaling and balancing are learned from the training rows of each fold only.</li>
          <li>
            The Framingham Risk Score (BMI version, D&apos;Agostino et al. 2008) is scored on the same test folds as a
            baseline. It is a published formula that doctors already use. It needs no training.
          </li>
        </ul>
        <p className="font-medium">The measures</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>ROC-AUC</strong>: how well a model ranks people by risk. 0.5 is a coin flip, 1.0 is perfect.</li>
          <li><strong>PR-AUC</strong>: like ROC-AUC but focused on the sick group. A coin flip scores 0.15 here.</li>
          <li><strong>Brier score</strong>: the average squared gap between the predicted risk and what happened. Lower is better. Predicting 15.2% for everyone scores 0.129.</li>
          <li><strong>Sensitivity at 90% specificity</strong>: if 90% of healthy people are correctly cleared, what share of future cases is caught.</li>
          <li><strong>Calibration</strong>: whether the risks are true. Of people told &quot;20%&quot;, about 20 in 100 should get the disease.</li>
        </ul>
      </Section>

      <Section title="Results">
        <p>
          Mean ± SD over 25 test folds. The true rate is 0.152, so a well calibrated model has an average predicted
          risk near that.
        </p>
        <TableWrap>
          <table className="table-plain min-w-[44rem]">
            <thead>
              <tr>
                <th>Model</th>
                <th>Balancing</th>
                <th>ROC-AUC</th>
                <th>PR-AUC</th>
                <th>Brier</th>
                <th>Sens. at 90% spec.</th>
                <th>Average predicted risk</th>
              </tr>
            </thead>
            <tbody>
              {RESULTS.map((r) => (
                <tr key={`${r.model}-${r.balancing}`} className={r.highlight ? "bg-accent-wash font-semibold" : ""}>
                  <td>{r.model}</td>
                  <td>{r.balancing}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.rocAuc}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.prAuc}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.brier}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.sens}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.meanRisk}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>The simplest model is the best one.</strong> Logistic regression scores {MAIN_MODEL.rocAuc}. The
            more complex models are all below it, and all below the Framingham score.
          </li>
          <li>
            <strong>The gain over the baseline is small.</strong> The Framingham Risk Score scores {FRAMINGHAM.rocAuc}{" "}
            with 7 inputs and no training on this file. Logistic regression is ahead by 0.008 on average, and ahead in
            23 of the 25 folds.
          </li>
          <li>
            <strong>The models are modest.</strong> At 90% specificity the best model catches about 30% of future
            cases.
          </li>
        </ul>
        <Figure
          src="/report/discrimination.png"
          alt="Dot plot of ROC-AUC and PR-AUC for all 16 models. Logistic regression is at the top, just above the Framingham Risk Score. The old README number of 0.79 is far to the right of every model."
          caption="How well each model ranks people by risk. Dot = mean of 25 test folds, bar = 1 SD."
        />
      </Section>

      <Section title="Are the risks true?">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Without balancing, logistic regression is well calibrated.</strong> Its average predicted risk is{" "}
            {MAIN_MODEL.meanPredictedRisk} and the true rate is {MAIN_MODEL.trueRate}.
          </li>
          <li>
            <strong>SMOTE and class weights changed the risks, not the ranking.</strong> (SMOTE creates synthetic
            cases until both classes are the same size.) For logistic regression, ROC-AUC stays the same (0.724 against
            0.725), but the average predicted risk jumps to 44%, about 2.9 times the truth.
          </li>
          <li>This is why the calculator uses the model without balancing.</li>
        </ul>
        <Figure
          src="/report/calibration.png"
          alt="Calibration plots for logistic regression, SVM and the Framingham Risk Score. Logistic regression without balancing follows the diagonal. The SMOTE and class weight versions sit far to the right of it."
          caption="Calibration. Points on the dashed line are true risks. Points to the right of it are too high."
        />
      </Section>

      <Section title="Men and women">
        <TableWrap>
          <table className="table-plain min-w-[36rem]">
            <thead>
              <tr>
                <th></th>
                <th>People</th>
                <th>True rate</th>
                <th>Logistic regression ROC-AUC</th>
                <th>Framingham ROC-AUC</th>
                <th>Framingham average predicted risk</th>
              </tr>
            </thead>
            <tbody>
              {BY_SEX.map((r) => (
                <tr key={r.group}>
                  <td>{r.group}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.people}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.trueRate}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.lrAuc}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.frsAuc}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.frsRisk}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <p>
          Ranking is about the same for both. The published Framingham score underestimates risk more for women than
          for men. Logistic regression is calibrated for both groups (18.9% and 12.5% predicted).
        </p>
      </Section>

      <Section title="What we got wrong first">
        <p>
          The project first reported that its best model was an SVM with ROC-AUC 0.79. That number is not a real
          result.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>The saved SVM was tested on its own training rows.</strong> Of the 728 &quot;test&quot; rows, 576
            (79%) had been used to train it. On those rows it scores 0.93. On the 152 rows it had never seen, it scores
            0.46.
          </li>
          <li>
            <strong>601 people were removed as &quot;outliers&quot; before testing.</strong> They were the highest-risk
            people, and a quarter of all cases went with them.
          </li>
          <li>
            <strong>The risks shown were about three times too high</strong>, because the models were trained on
            SMOTE-balanced data and nobody checked calibration.
          </li>
          <li>One split was used, the winner was picked on the test set, accuracy was reported, and there was no baseline.</li>
        </ul>
        <TableWrap>
          <table className="table-plain">
            <thead>
              <tr>
                <th>Step</th>
                <th>SVM + SMOTE, ROC-AUC</th>
              </tr>
            </thead>
            <tbody>
              {WHERE_079_WENT.map((r) => (
                <tr key={r.step}>
                  <td>{r.step}</td>
                  <td className="whitespace-nowrap tabular-nums">{r.auc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <p>
          Tested honestly, that SVM scores 0.66. Logistic regression beats it in all 25 folds. The earlier version of
          this app showed the SVM&apos;s number. It now shows the logistic regression.
        </p>
      </Section>

      <Section title="Limits">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>The outcomes differ.</strong> The model predicts coronary heart disease. The Framingham score predicts all cardiovascular disease, which also includes stroke and heart failure. Close, not identical.</li>
          <li><strong>Home advantage.</strong> The Framingham score was built on Framingham people, and this file is understood to come from the same study. The comparison favours the score.</li>
          <li><strong>Teaching-grade data.</strong> This public file is not research-grade data, and its origin could not be verified.</li>
          <li><strong>No outside test.</strong> Everything here is cross-validation inside one file. The models have not been tested on people from another place or time.</li>
          <li><strong>Yes/no outcome.</strong> The file has no dates, so people who left the study early cannot be handled properly.</li>
          <li><strong>No tuning.</strong> The project&apos;s model settings were kept. Tuned models might do a little better.</li>
          <li><strong>Simple filling of missing values.</strong> The median or the most common value from the training fold. Glucose is missing for 9% of people.</li>
          <li><strong>Spread, not confidence intervals.</strong> The SD over 25 folds shows how much the score moves between splits. The folds overlap, so it is not a formal confidence interval.</li>
          <li><strong>Sex groups only.</strong> The file has no ethnicity or income data, so fairness could not be checked beyond sex.</li>
        </ul>
      </Section>

      <Section title="Read more">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <a href={REPORT_URL} className="link">The full technical report (REPORT.md)</a>
          </li>
          <li>
            <a href={REPORT_FOLDER_URL} className="link">All result files: every fold score, both plots, software versions</a>
          </li>
          <li>
            <a href={EVAL_SCRIPT_URL} className="link">The evaluation script (evaluate_honest.py)</a>
          </li>
          <li>
            <a href={REPO_URL} className="link">The whole project on GitHub</a>
          </li>
        </ul>
        <p className="text-sm text-sub">
          Baseline: D&apos;Agostino RB, et al. General cardiovascular risk profile for use in primary care. Circulation.
          2008;117:743-53. Reporting loosely follows the TRIPOD+AI checklist (Collins GS, et al. BMJ. 2024;385:e078378).
        </p>
        <p>
          <Link to="/" className="link">Back to the calculator</Link>
        </p>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10 space-y-3">
      <h2 className="border-b border-line pb-2 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

// Lets a wide table scroll sideways on a phone instead of breaking the page.
function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}

function Row({ head, children }: { head: string; children: ReactNode }) {
  return (
    <tr>
      <th scope="row" className="w-36 !border-line !align-top">
        {head}
      </th>
      <td>{children}</td>
    </tr>
  );
}

function Figure({ src, alt, caption }: { src: string; alt: string; caption: string }) {
  return (
    <figure className="pt-2">
      <a href={src} title="Open the full-size plot">
        <img src={src} alt={alt} className="w-full rounded border border-line" />
      </a>
      <figcaption className="mt-1 text-sm text-sub">{caption} Select the plot to open it full size.</figcaption>
    </figure>
  );
}
