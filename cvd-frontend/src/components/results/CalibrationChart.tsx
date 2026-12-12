import { useState } from "react";
import { resultsData } from "@/data/results";
import type { CalibrationPoint } from "@/data/types";
import { ChartNote, Marker, SERVED, Swatch, describe, niceTicks, pct, useWidth, type Shape } from "./shared";

type Series = { config: string; label: string; shape: Shape; tone: string; dash: string; hollow?: boolean };

const PANELS: { title: string; series: Series[] }[] = [
  {
    title: "Logistic regression",
    series: [
      { config: SERVED, label: "No balancing (in the calculator)", shape: "circle", tone: "text-accent", dash: "" },
      { config: "Logistic Regression | class_weight", label: "Class weights", shape: "square", tone: "text-ink", dash: "6 4" },
      { config: "Logistic Regression | smote", label: "SMOTE", shape: "triangle", tone: "text-sub", dash: "2 3" },
    ],
  },
  {
    title: "Framingham Risk Score",
    series: [
      { config: "Framingham Risk Score (as published)", label: "As published", shape: "diamond", tone: "text-ink", dash: "" },
      { config: "Framingham Risk Score (recalibrated)", label: "Recalibrated", shape: "diamond", tone: "text-sub", dash: "6 4", hollow: true },
    ],
  },
];

const POINTS = new Map(resultsData.calibration.map((c) => [c.config, c.points]));
const all = resultsData.calibration.flatMap((c) => c.points);
// Both panels share one scale so they can be compared directly.
const X = niceTicks(0, Math.max(...all.map((p) => p.predicted)), 10);
const Y = niceTicks(0, Math.max(...all.map((p) => p.observed)), 5);
const POOLED = resultsData.data.rows * resultsData.protocol.nRepeats;
const GROUP_SIZE = resultsData.calibration[0].points[0].n;

export function CalibrationChart() {
  const [boxRef, boxWidth] = useWidth<HTMLDivElement>();
  const twoUp = boxWidth >= 680;
  const panelW = twoUp ? Math.floor((boxWidth - 32) / 2) : boxWidth;

  return (
    <div>
      <div ref={boxRef} className={`grid gap-8 ${twoUp ? "grid-cols-2" : "grid-cols-1"}`}>
        {boxWidth > 0 && PANELS.map((p) => <Panel key={p.title} title={p.title} series={p.series} width={panelW} />)}
      </div>
      <ChartNote>
        People are sorted by predicted risk and split into 10 equal groups. Each point compares a group&apos;s average
        predicted risk (across) with the share who really got heart disease (up). Points on the dashed line mean the
        predicted risks are true; points to the right of it mean the risks are too high. Every person is predicted once
        in each of the 5 repeats, so each line uses {POOLED.toLocaleString("en-US")} out-of-fold predictions,{" "}
        {GROUP_SIZE.toLocaleString("en-US")} per group.
      </ChartNote>
    </div>
  );
}

function Panel({ title, series, width }: { title: string; series: Series[]; width: number }) {
  const [active, setActive] = useState<{ config: string; point: CalibrationPoint } | null>(null);
  const margin = { left: 46, right: 12, top: 10, bottom: 40 };
  const plotW = Math.max(width - margin.left - margin.right, 200);
  const plotH = Math.min(Math.round(plotW * 0.75), 300);
  const w = plotW + margin.left + margin.right;
  const h = plotH + margin.top + margin.bottom;
  const x = (v: number) => margin.left + (v / X.hi) * plotW;
  const y = (v: number) => margin.top + plotH - (v / Y.hi) * plotH;
  const diagonalEnd = Math.min(X.hi, Y.hi);

  return (
    <figure className="min-w-0">
      <figcaption className="font-medium text-ink">{title}</figcaption>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-sub" aria-label={`Legend, ${title}`}>
        {series.map((s) => (
          <li key={s.config} className={`inline-flex items-center gap-1.5 ${s.tone}`}>
            <Swatch shape={s.shape} dash={s.dash} hollow={s.hollow} />
            <span className={s.config === SERVED ? "text-accent" : "text-sub"}>{s.label}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 overflow-x-auto">
        <svg width={w} height={h} role="group" aria-label={`Calibration, ${title}: predicted risk against observed rate in 10 risk groups.`} className="block">
          {X.ticks.map((t, i) => (
            <g key={`x${t}`}>
              <line x1={x(t)} x2={x(t)} y1={margin.top} y2={margin.top + plotH} className="stroke-line" />
              {(plotW >= 420 || i % 2 === 0) && (
                <text x={x(t)} y={margin.top + plotH + 16} textAnchor="middle" className="fill-sub text-[11px] tabular-nums">
                  {Math.round(t * 100)}%
                </text>
              )}
            </g>
          ))}
          {Y.ticks.map((t) => (
            <g key={`y${t}`}>
              <line x1={margin.left} x2={margin.left + plotW} y1={y(t)} y2={y(t)} className="stroke-line" />
              <text x={margin.left - 6} y={y(t) + 4} textAnchor="end" className="fill-sub text-[11px] tabular-nums">
                {Math.round(t * 100)}%
              </text>
            </g>
          ))}
          <text x={margin.left + plotW / 2} y={h - 4} textAnchor="middle" className="fill-sub text-[12px]">
            Predicted 10-year risk
          </text>
          <text
            transform={`translate(12 ${margin.top + plotH / 2}) rotate(-90)`}
            textAnchor="middle"
            className="fill-sub text-[12px]"
          >
            Observed rate
          </text>
          <line x1={x(0)} y1={y(0)} x2={x(diagonalEnd)} y2={y(diagonalEnd)} className="stroke-sub" strokeDasharray="4 3" />

          {series.map((s) => {
            const pts = POINTS.get(s.config) ?? [];
            return (
              <g key={s.config} className={s.tone}>
                <polyline
                  points={pts.map((p) => `${x(p.predicted)},${y(p.observed)}`).join(" ")}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeDasharray={s.dash || undefined}
                />
                {pts.map((p) => {
                  const on = active?.config === s.config && active.point.group === p.group;
                  return (
                    <g
                      key={p.group}
                      tabIndex={0}
                      role="img"
                      aria-label={`${describe(s.config).name}, group ${p.group} of 10: predicted ${pct(p.predicted)}, observed ${pct(p.observed)}`}
                      onMouseEnter={() => setActive({ config: s.config, point: p })}
                      onFocus={() => setActive({ config: s.config, point: p })}
                      onClick={() => setActive({ config: s.config, point: p })}
                      className="outline-none"
                    >
                      <circle cx={x(p.predicted)} cy={y(p.observed)} r={10} fill="transparent" />
                      {on && <circle cx={x(p.predicted)} cy={y(p.observed)} r={8} fill="none" stroke="currentColor" strokeWidth={1.5} />}
                      <Marker shape={s.shape} x={x(p.predicted)} y={y(p.observed)} size={8} hollow={s.hollow} />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      <p aria-live="polite" className="mt-1 min-h-[2.5rem] rounded bg-wash px-3 py-2 text-sm tabular-nums text-ink">
        {active ? (
          <>
            <span className="font-medium">{series.find((s) => s.config === active.config)?.label}</span>, group{" "}
            {active.point.group} of 10: predicted {pct(active.point.predicted)}, observed {pct(active.point.observed)}.
          </>
        ) : (
          <span className="text-sub">Point at a dot to see its numbers.</span>
        )}
      </p>
    </figure>
  );
}
