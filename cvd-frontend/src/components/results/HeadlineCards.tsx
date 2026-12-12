import type { ReactNode } from "react";
import { resultsData } from "@/data/results";
import { FRS, SERVED, TRUE_RATE, f3, meanSd } from "./shared";

const served = resultsData.results.find((r) => r.config === SERVED)!;
const frs = resultsData.results.find((r) => r.config === FRS)!;
const versusFrs = resultsData.paired.find((p) => p.a === SERVED && p.b === FRS && p.metric === "roc_auc")!;

export function HeadlineCards() {
  return (
    <div>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Card term="ROC-AUC" value={meanSd(served.roc_auc_mean, served.roc_auc_sd)}>
          Ranks a future case above a non-case about {Math.round(served.roc_auc_mean * 100)} times in 100. A coin flip
          scores 0.5.
        </Card>
        <Card term="PR-AUC" value={meanSd(served.pr_auc_mean, served.pr_auc_sd)}>
          How well the model finds the people who did develop heart disease. A coin flip scores the true rate, {f3(TRUE_RATE)}.
        </Card>
        <Card term="Brier score" value={meanSd(served.brier_mean, served.brier_sd)}>
          Average squared gap between predicted risk and outcome. Lower is better.
        </Card>
        <Card term="Sensitivity at 90% specificity" value={meanSd(served.sens_at_spec90_mean, served.sens_at_spec90_sd)}>
          With 90% of healthy people correctly cleared, about {Math.round(served.sens_at_spec90_mean * 100)} in 100
          future cases are caught.
        </Card>
        <Card term="Average predicted risk" value={`${f3(served.mean_predicted_risk_mean)} vs ${f3(TRUE_RATE)}`}>
          The model&apos;s average risk against the true rate ({resultsData.data.cases} of{" "}
          {resultsData.data.rows.toLocaleString("en-US")}). Close means well calibrated.
        </Card>
        <Card term="Against the Framingham Risk Score" value={`+${f3(versusFrs.mean_difference)} ROC-AUC`} emphasis>
          Ahead in {versusFrs.folds_a_better} of {versusFrs.folds_total} test folds. Framingham scores{" "}
          {meanSd(frs.roc_auc_mean, frs.roc_auc_sd)} on the same folds.
        </Card>
      </dl>
    </div>
  );
}

function Card({ term, value, children, emphasis = false }: { term: string; value: string; children: ReactNode; emphasis?: boolean }) {
  return (
    <div className={`rounded border p-4 ${emphasis ? "border-accent/40 bg-accent-wash" : "border-line bg-white"}`}>
      <dt className="text-sm text-sub">{term}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{value}</dd>
      <dd className="mt-2 text-sm text-sub">{children}</dd>
    </div>
  );
}
