import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { resultsData } from "@/data/results";
import type { MetricKey } from "@/data/types";

// Names and formats shared by the charts and tables on the results page.

export const SERVED = resultsData.servedModel;
export const FRS = "Framingham Risk Score (as published)";
export const TRUE_RATE = resultsData.data.cases / resultsData.data.rows;

const FAMILY: Record<string, string> = {
  "Logistic Regression": "Logistic regression",
  SVM: "SVM",
  "Random Forest": "Random forest",
  "Decision Tree": "Decision tree",
  KNN: "KNN",
};

export type Balancing = "none" | "class_weight" | "smote" | "published" | "recalibrated";

export const BALANCING_LABEL: Record<Balancing, string> = {
  none: "No balancing",
  class_weight: "Class weights",
  smote: "SMOTE",
  published: "As published",
  recalibrated: "Recalibrated",
};

/** The balancing label inside a sentence: lower case, except the acronym SMOTE. */
export const inSentence = (b: Balancing) => (b === "smote" ? "SMOTE" : BALANCING_LABEL[b].toLowerCase());

export type ConfigInfo = { config: string; family: string; balancing: Balancing; name: string };

export function describe(config: string): ConfigInfo {
  if (config.startsWith("Framingham Risk Score")) {
    const balancing: Balancing = config.includes("recalibrated") ? "recalibrated" : "published";
    return { config, family: "Framingham Risk Score", balancing, name: `Framingham Risk Score, ${inSentence(balancing)}` };
  }
  const [model, b] = config.split(" | ");
  const balancing = b as Balancing;
  const family = FAMILY[model] ?? model;
  return { config, family, balancing, name: `${family}, ${inSentence(balancing)}` };
}

export type MetricInfo = {
  key: MetricKey;
  label: string;
  short: string;
  better: "higher" | "lower" | "closer";
  note: string;
};

export const METRICS: MetricInfo[] = [
  {
    key: "roc_auc",
    label: "ROC-AUC",
    short: "ROC-AUC",
    better: "higher",
    note: "How well the model ranks people by risk. 0.5 is a coin flip, 1.0 is perfect.",
  },
  {
    key: "pr_auc",
    label: "PR-AUC",
    short: "PR-AUC",
    better: "higher",
    note: "Like ROC-AUC, but focused on the people who did get heart disease. A coin flip scores the true rate, 0.152.",
  },
  {
    key: "brier",
    label: "Brier score",
    short: "Brier",
    better: "lower",
    note: "The average squared gap between predicted risk and what happened. Lower is better.",
  },
  {
    key: "sens_at_spec90",
    label: "Sensitivity at 90% specificity",
    short: "Sens. at 90% spec.",
    better: "higher",
    note: "When 90% of healthy people are correctly cleared, the share of future cases the model catches.",
  },
  {
    key: "mean_predicted_risk",
    label: "Average predicted risk",
    short: "Avg. predicted risk",
    better: "closer",
    note: "The average risk the model gives. A well calibrated model is close to the true rate, 0.152.",
  },
];

/** Three decimals, as in the technical report. */
export const f3 = (x: number) => x.toFixed(3);
export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
export const meanSd = (mean: number, sd: number) => `${f3(mean)} ± ${f3(sd)}`;

/** Width of an element, kept up to date when the window changes size. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.floor(el.getBoundingClientRect().width)); // measure before the first paint
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Evenly spaced axis ticks with a round step. */
export function niceTicks(lo: number, hi: number, target = 5) {
  const raw = (hi - lo) / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
  return { lo: start, hi: end, ticks, step };
}

export type Shape = "circle" | "square" | "triangle" | "diamond";

export const SHAPE: Record<Balancing, Shape> = {
  none: "circle",
  class_weight: "square",
  smote: "triangle",
  published: "diamond",
  recalibrated: "diamond",
};

/** A data marker. The white ring keeps it readable where marks overlap. */
export function Marker({
  shape,
  x,
  y,
  size = 9,
  className = "",
  hollow = false,
}: {
  shape: Shape;
  x: number;
  y: number;
  size?: number;
  className?: string;
  hollow?: boolean;
}) {
  const r = size / 2;
  const style = hollow
    ? { fill: "#ffffff", stroke: "currentColor", strokeWidth: 1.75 }
    : { fill: "currentColor", stroke: "#ffffff", strokeWidth: 1.5 };
  if (shape === "circle") return <circle cx={x} cy={y} r={r} className={className} style={style} />;
  if (shape === "square")
    return <rect x={x - r * 0.9} y={y - r * 0.9} width={r * 1.8} height={r * 1.8} className={className} style={style} />;
  if (shape === "triangle") {
    const h = r * 1.15;
    return <polygon points={`${x},${y - h} ${x + h},${y + h * 0.8} ${x - h},${y + h * 0.8}`} className={className} style={style} />;
  }
  const d = r * 1.2;
  return <polygon points={`${x},${y - d} ${x + d},${y} ${x},${y + d} ${x - d},${y}`} className={className} style={style} />;
}

/** A small legend swatch: the marker inside its own tiny SVG. */
export function Swatch({ shape, className = "", hollow = false, dash }: { shape: Shape; className?: string; hollow?: boolean; dash?: string }) {
  return (
    <svg width={dash ? 28 : 14} height={14} aria-hidden="true" className={`inline-block shrink-0 align-middle ${className}`}>
      {dash !== undefined && (
        <line x1={1} x2={27} y1={7} y2={7} stroke="currentColor" strokeWidth={2} strokeDasharray={dash || undefined} />
      )}
      <Marker shape={shape} x={dash ? 14 : 7} y={7} size={9} hollow={hollow} />
    </svg>
  );
}

export function ChartNote({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-sm text-sub">{children}</p>;
}
