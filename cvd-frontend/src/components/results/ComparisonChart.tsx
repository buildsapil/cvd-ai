import { useMemo, useState } from "react";
import { resultsData } from "@/data/results";
import type { MetricKey } from "@/data/types";
import {
  ChartNote,
  Marker,
  METRICS,
  SERVED,
  SHAPE,
  Swatch,
  TRUE_RATE,
  describe,
  f3,
  inSentence,
  meanSd,
  niceTicks,
  useWidth,
} from "./shared";

function foldValues(config: string, metric: MetricKey) {
  return resultsData.foldScores.filter((r) => r.config === config).map((r) => ({ fold: r.fold, value: r[metric] }));
}

// Spread the 25 fold points a little up and down so they do not sit on top of each other.
const jitter = (fold: number) => (((fold * 7) % 25) / 24 - 0.5) * 9;

export function ComparisonChart() {
  const [metricKey, setMetricKey] = useState<MetricKey>("roc_auc");
  const [showFolds, setShowFolds] = useState(true);
  const [active, setActive] = useState(SERVED);
  const [boxRef, boxWidth] = useWidth<HTMLDivElement>();
  const metric = METRICS.find((m) => m.key === metricKey)!;

  const rows = useMemo(() => {
    const list = resultsData.results.map((r) => ({
      ...describe(r.config),
      mean: r[`${metricKey}_mean`],
      sd: r[`${metricKey}_sd`],
      folds: foldValues(r.config, metricKey),
    }));
    const key = (m: number) =>
      metric.better === "higher" ? -m : metric.better === "lower" ? m : Math.abs(m - TRUE_RATE);
    return list.sort((a, b) => key(a.mean) - key(b.mean));
  }, [metricKey, metric.better]);

  // The axis covers every fold, so it does not jump when the fold points are hidden.
  const axis = useMemo(() => {
    const all = rows.flatMap((r) => r.folds.map((f) => f.value));
    if (metricKey === "mean_predicted_risk") all.push(TRUE_RATE);
    const min = Math.min(...all);
    const max = Math.max(...all);
    const pad = (max - min) * 0.04;
    return niceTicks(min - pad, max + pad, 6);
  }, [rows, metricKey]);

  const width = Math.max(boxWidth, 300);
  const compact = width < 640;
  const rowH = compact ? 46 : 30;
  const left = compact ? 18 : 280;
  const right = compact ? 18 : 124;
  const top = 6;
  const axisH = 30;
  const height = top + rows.length * rowH + axisH;
  const plotW = width - left - right;
  const x = (v: number) => left + ((v - axis.lo) / (axis.hi - axis.lo)) * plotW;
  const dotY = (i: number) => top + i * rowH + (compact ? 31 : rowH / 2);

  const activeRow = rows.find((r) => r.config === active) ?? rows[0];
  const activeValues = activeRow.folds.map((f) => f.value);
  const reference =
    metricKey === "mean_predicted_risk" ? { value: TRUE_RATE, label: "True rate 0.152" } : metricKey === "roc_auc" && axis.lo <= 0.5 ? { value: 0.5, label: "Coin flip" } : null;
  const betterText =
    metric.better === "higher" ? "Higher is better." : metric.better === "lower" ? "Lower is better." : "Closer to the true rate is better.";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div role="group" aria-label="Measure shown" className="inline-flex flex-wrap rounded border border-line">
          {METRICS.map((m) => {
            const on = m.key === metricKey;
            return (
              <button
                key={m.key}
                type="button"
                aria-pressed={on}
                onClick={() => setMetricKey(m.key)}
                className={`px-3 py-1.5 text-sm transition-colors duration-150 first:rounded-l last:rounded-r ${
                  on ? "bg-accent text-white" : "bg-white text-ink hover:bg-wash"
                }`}
              >
                {m.short}
              </button>
            );
          })}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={showFolds}
            onChange={(e) => setShowFolds(e.target.checked)}
            className="h-4 w-4 accent-accent"
          />
          Show all 25 test folds
        </label>
      </div>

      <p className="mt-3 text-sm text-sub">
        <span className="font-medium text-ink">{metric.label}.</span> {metric.note} {betterText}
      </p>

      <Legend />

      <div ref={boxRef} className="mt-2 overflow-x-auto">
        {boxWidth > 0 && (
          <svg
            width={width}
            height={height}
            role="group"
            aria-label={`${metric.label} for every model, mean and one standard deviation over 25 test folds, best first.`}
            className="block select-none"
          >
            {/* Grid and axis */}
            {axis.ticks.map((t) => (
              <g key={t}>
                <line x1={x(t)} x2={x(t)} y1={top} y2={height - axisH} className="stroke-line" strokeWidth={1} />
                <text x={x(t)} y={height - axisH + 18} textAnchor="middle" className="fill-sub text-[11px] tabular-nums">
                  {metricKey === "mean_predicted_risk" || axis.step < 0.01 ? t.toFixed(3) : t.toFixed(2)}
                </text>
              </g>
            ))}
            {reference && (
              <g>
                <line
                  x1={x(reference.value)}
                  x2={x(reference.value)}
                  y1={top}
                  y2={height - axisH}
                  className="stroke-ink"
                  strokeWidth={1}
                  strokeDasharray="4 3"
                />
              </g>
            )}

            {rows.map((r, i) => {
              const served = r.config === SERVED;
              const isActive = r.config === active;
              const tone = served ? "text-accent" : "text-ink";
              const y = dotY(i);
              // A halo in the row's own background keeps grid lines from crossing the text.
              const halo = { paintOrder: "stroke" as const, stroke: served ? "#e9eff7" : isActive ? "#f5f6f8" : "#ffffff", strokeWidth: 4 };
              return (
                <g
                  key={r.config}
                  tabIndex={0}
                  role="img"
                  aria-label={`${r.name}: ${metric.label} ${meanSd(r.mean, r.sd)}`}
                  onMouseEnter={() => setActive(r.config)}
                  onFocus={() => setActive(r.config)}
                  onClick={() => setActive(r.config)}
                  className="cursor-default outline-none"
                >
                  <rect
                    x={0}
                    y={top + i * rowH}
                    width={width}
                    height={rowH}
                    className={`transition-colors duration-150 ${
                      served ? "fill-accent-wash" : isActive ? "fill-wash" : "fill-transparent"
                    }`}
                  />
                  {isActive && !served && (
                    <rect x={0.5} y={top + i * rowH + 0.5} width={width - 1} height={rowH - 1} fill="none" className="stroke-accent" strokeWidth={1} />
                  )}
                  {compact ? (
                    <>
                      <text x={4} y={top + i * rowH + 14} style={halo} className={`text-[12px] ${served ? "fill-accent font-semibold" : "fill-ink"}`}>
                        {r.family} · {inSentence(r.balancing)}
                      </text>
                      <text x={width - 4} y={top + i * rowH + 14} textAnchor="end" style={halo} className="fill-ink text-[12px] tabular-nums">
                        {meanSd(r.mean, r.sd)}
                      </text>
                    </>
                  ) : (
                    <>
                      <text x={12} y={y + 4} style={halo} className={`text-[13px] ${served ? "fill-accent font-semibold" : "fill-ink"}`}>
                        {r.family}
                        <tspan className={served ? "fill-accent" : "fill-sub"}> · {inSentence(r.balancing)}</tspan>
                      </text>
                      <text x={width - 12} y={y + 4} textAnchor="end" style={halo} className={`text-[13px] tabular-nums ${served ? "fill-accent font-semibold" : "fill-ink"}`}>
                        {meanSd(r.mean, r.sd)}
                      </text>
                    </>
                  )}
                  {showFolds &&
                    r.folds.map((f) => (
                      <circle
                        key={f.fold}
                        cx={x(f.value)}
                        cy={y + jitter(f.fold)}
                        r={2}
                        className={served ? "fill-accent/40" : "fill-sub/35"}
                      />
                    ))}
                  <line x1={x(r.mean - r.sd)} x2={x(r.mean + r.sd)} y1={y} y2={y} stroke="currentColor" strokeWidth={2} className={tone} />
                  <line x1={x(r.mean - r.sd)} x2={x(r.mean - r.sd)} y1={y - 4} y2={y + 4} stroke="currentColor" strokeWidth={2} className={tone} />
                  <line x1={x(r.mean + r.sd)} x2={x(r.mean + r.sd)} y1={y - 4} y2={y + 4} stroke="currentColor" strokeWidth={2} className={tone} />
                  <Marker shape={SHAPE[r.balancing]} x={x(r.mean)} y={y} size={10} className={tone} hollow={r.balancing === "recalibrated"} />
                </g>
              );
            })}
          </svg>
        )}
      </div>

      <p aria-live="polite" className="mt-2 min-h-[2.5rem] rounded bg-wash px-3 py-2 text-sm tabular-nums text-ink">
        <span className="font-medium">{activeRow.name}</span>
        {activeRow.config === SERVED && <span className="text-accent"> (the model in the calculator)</span>}: mean{" "}
        {f3(activeRow.mean)}, SD {f3(activeRow.sd)}, lowest fold {f3(Math.min(...activeValues))}, highest fold{" "}
        {f3(Math.max(...activeValues))}.
      </p>

      <ChartNote>
        Each row is one model. The mark is the mean over the 25 test folds, the bar is one standard deviation either
        side{showFolds ? ", and the faint dots are the 25 folds themselves" : ""}.
        {reference ? ` The dashed line is ${reference.label === "Coin flip" ? "a coin flip" : "the true rate, 0.152"}.` : ""}{" "}
        Point at a row to see its numbers.
      </ChartNote>
    </div>
  );
}

function Legend() {
  const items: { label: string; shape: "circle" | "square" | "triangle" | "diamond"; hollow?: boolean }[] = [
    { label: "No balancing", shape: "circle" },
    { label: "Class weights", shape: "square" },
    { label: "SMOTE", shape: "triangle" },
    { label: "Framingham, as published", shape: "diamond" },
    { label: "Framingham, recalibrated", shape: "diamond", hollow: true },
  ];
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-sub" aria-label="Legend">
      {items.map((it) => (
        <li key={it.label} className="inline-flex items-center gap-1.5">
          <Swatch shape={it.shape} hollow={it.hollow} className="text-ink" />
          {it.label}
        </li>
      ))}
      <li className="inline-flex items-center gap-1.5">
        <Swatch shape="circle" className="text-accent" />
        <span className="text-accent">Model in the calculator</span>
      </li>
    </ul>
  );
}
