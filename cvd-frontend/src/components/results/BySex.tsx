import { resultsData } from "@/data/results";
import { ChartNote, FRS, Marker, SERVED, Swatch, f3, niceTicks, pct } from "./shared";

const GROUPS = (["men", "women"] as const).map((sex) => {
  const lr = resultsData.bySex.find((r) => r.config === SERVED && r.sex === sex)!;
  const frs = resultsData.bySex.find((r) => r.config === FRS && r.sex === sex)!;
  return { sex, label: sex === "men" ? "Men" : "Women", n: lr.n, rate: lr.observed_rate, lr, frs };
});

const SCALE = niceTicks(0, Math.max(...GROUPS.flatMap((g) => [g.rate, g.lr.mean_predicted_risk, g.frs.mean_predicted_risk])), 4);

export function BySex() {
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        {GROUPS.map((g) => (
          <div key={g.sex} className="rounded border border-line p-4">
            <h3 className="font-semibold text-ink">
              {g.label} <span className="font-normal text-sub">· {g.n.toLocaleString("en-US")} people</span>
            </h3>
            <table className="table-plain mt-2">
              <thead>
                <tr>
                  <th scope="col">Model</th>
                  <th scope="col" className="whitespace-nowrap text-right">ROC-AUC</th>
                  <th scope="col" className="text-right">Avg. predicted risk</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                <tr className="bg-accent-wash font-semibold">
                  <td>Logistic regression</td>
                  <td className="text-right">{f3(g.lr.roc_auc_mean)}</td>
                  <td className="text-right">{pct(g.lr.mean_predicted_risk)}</td>
                </tr>
                <tr>
                  <td>Framingham Risk Score</td>
                  <td className="text-right">{f3(g.frs.roc_auc_mean)}</td>
                  <td className="text-right">{pct(g.frs.mean_predicted_risk)}</td>
                </tr>
                <tr>
                  <td className="text-sub">True rate</td>
                  <td />
                  <td className="text-right text-sub">{pct(g.rate)}</td>
                </tr>
              </tbody>
            </table>
            <RiskStrip group={g} />
          </div>
        ))}
      </div>
      <ChartNote>
        The same out-of-fold predictions, split by sex. ROC-AUC is the mean over the 5 repeats. The strip under each
        table puts the average predicted risk next to the true rate (the black line). Logistic regression sits on the
        true rate for both sexes. The published Framingham score gives lower risks than the true rate, most of all for
        women ({pct(GROUPS[1].frs.mean_predicted_risk)} against {pct(GROUPS[1].rate)}).
      </ChartNote>
    </div>
  );
}

function RiskStrip({ group }: { group: (typeof GROUPS)[number] }) {
  const w = 300;
  const h = 46;
  const pad = 10;
  const x = (v: number) => pad + (v / SCALE.hi) * (w - 2 * pad);
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="block h-auto w-full" role="img" aria-label={`${group.label}: true rate ${pct(group.rate)}, logistic regression ${pct(group.lr.mean_predicted_risk)}, Framingham ${pct(group.frs.mean_predicted_risk)}`}>
        <line x1={pad} x2={w - pad} y1={16} y2={16} className="stroke-line" strokeWidth={2} />
        {SCALE.ticks.map((t) => (
          <text key={t} x={x(t)} y={40} textAnchor="middle" className="fill-sub text-[10px] tabular-nums">
            {Math.round(t * 100)}%
          </text>
        ))}
        <line x1={x(group.rate)} x2={x(group.rate)} y1={6} y2={26} className="stroke-ink" strokeWidth={2} />
        <Marker shape="diamond" x={x(group.frs.mean_predicted_risk)} y={16} size={10} className="text-ink" />
        <Marker shape="circle" x={x(group.lr.mean_predicted_risk)} y={16} size={10} className="text-accent" />
      </svg>
      <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-sub" aria-hidden="true">
        <span className="inline-flex items-center gap-1"><Swatch shape="circle" className="text-accent" /> Logistic regression</span>
        <span className="inline-flex items-center gap-1"><Swatch shape="diamond" className="text-ink" /> Framingham</span>
        <span className="inline-flex items-center gap-1">
          <svg width={8} height={14} aria-hidden="true"><line x1={4} x2={4} y1={1} y2={13} className="stroke-ink" strokeWidth={2} /></svg> True rate
        </span>
      </p>
    </div>
  );
}
