// Shapes of the generated file results.ts.
// Field names match the CSV columns in cvd-ai-python/reports/2026-12-reevaluation.

export type MetricKey = "roc_auc" | "pr_auc" | "brier" | "sens_at_spec90" | "mean_predicted_risk";

export type SummaryRow = { config: string } & {
  [K in `${MetricKey}_mean` | `${MetricKey}_sd`]: number;
};

export type FoldRow = { config: string; repeat: number; fold: number } & Record<MetricKey, number>;

export type PairedRow = {
  a: string;
  b: string;
  metric: MetricKey;
  mean_difference: number;
  sd_difference: number;
  folds_a_better: number;
  folds_total: number;
};

export type SexRow = {
  config: string;
  sex: "men" | "women";
  n: number;
  observed_rate: number;
  mean_predicted_risk: number;
  roc_auc_mean: number;
  roc_auc_sd_over_repeats: number;
};

export type CalibrationPoint = { group: number; predicted: number; observed: number; n: number };

export type ResultsData = {
  source: string;
  protocol: { nSplits: number; nRepeats: number; seed: number };
  data: { rows: number; cases: number; inputs: number };
  servedModel: string;
  results: SummaryRow[];
  foldScores: FoldRow[];
  paired: PairedRow[];
  bySex: SexRow[];
  calibration: { config: string; points: CalibrationPoint[] }[];
};
