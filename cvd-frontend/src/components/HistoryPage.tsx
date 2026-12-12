import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cvdReportsApi } from "@/services/api";
import type { CVDReport } from "@/types/auth";
import { DATA, MODEL_USED } from "@/lib/report";

const AVERAGE_IN_DATA = parseFloat(DATA.caseRate); // 15.2, from the report

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

// Saved results of the signed-in user, newest first.
export function HistoryPage() {
  const [reports, setReports] = useState<CVDReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    cvdReportsApi
      .getHistory()
      .then((response) => setReports(response.data?.reports || []))
      .catch(() => setError("Your history could not be loaded. Please try again later."))
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this saved result? This cannot be undone.")) return;
    try {
      await cvdReportsApi.deleteReport(id);
      setReports((current) => current.filter((report) => report._id !== id));
      setError(null);
    } catch {
      setError("That result could not be deleted. Please try again.");
    }
  };

  // Only results from the current model can be compared with each other.
  const current = reports.filter((report) => report.predictionResult.modelUsed === MODEL_USED);
  const latest = current[0];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold sm:text-3xl">History</h1>
        <Link to="/" className="btn">
          New calculation
        </Link>
      </div>
      <p className="mt-2 text-sub">Results you calculated while signed in. Each one is an estimate, not a diagnosis.</p>

      {error && (
        <p role="alert" className="mt-4 text-bad">
          {error}
        </p>
      )}

      {loading ? (
        <p className="mt-6">Loading…</p>
      ) : reports.length === 0 && !error ? (
        <div className="mt-6 rounded border border-line bg-wash p-5">
          <p className="font-medium">Nothing saved yet</p>
          <p className="mt-1 text-sub">
            Use the{" "}
            <Link to="/" className="link">
              calculator
            </Link>{" "}
            while signed in. Each result is saved here with the values you entered.
          </p>
        </div>
      ) : (
        <>
          {latest && (
            <section className="mt-6 rounded border border-line p-5" aria-label="Summary">
              <div className="grid gap-4 sm:grid-cols-3">
                <Fact label="Latest result" value={`${latest.predictionResult.riskScore.toFixed(1)}%`} note={longDate(latest.reportDate)} />
                <Fact label="Saved results" value={`${current.length}`} note="from the current model" />
                <Fact label="Average in the data" value={`${AVERAGE_IN_DATA}%`} note="for comparison" />
              </div>
              {current.length >= 2 && <TrendChart reports={current} />}
            </section>
          )}

          <h2 className="mt-8 text-lg font-semibold">All saved results</h2>
          <ul className="mt-3 space-y-4">
            {reports.map((report) => (
              <ReportCard key={report._id} report={report} onDelete={() => handleDelete(report._id)} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div>
      <p className="text-sm text-sub">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-sm text-sub">{note}</p>
    </div>
  );
}

// A plain line of the saved risks, oldest on the left, with the data average as a dashed line.
function TrendChart({ reports }: { reports: CVDReport[] }) {
  const points = [...reports].reverse(); // oldest first
  const width = 640;
  const height = 180;
  const pad = { left: 40, right: 16, top: 12, bottom: 28 };
  const top = Math.max(30, Math.ceil(Math.max(...points.map((r) => r.predictionResult.riskScore), AVERAGE_IN_DATA) / 10) * 10);
  const x = (i: number) => pad.left + (i * (width - pad.left - pad.right)) / (points.length - 1);
  const y = (value: number) => pad.top + (1 - value / top) * (height - pad.top - pad.bottom);
  const ticks = [0, top / 2, top];

  return (
    <figure className="mt-5 border-t border-line pt-4">
      <figcaption className="text-sm font-medium">Your saved results over time</figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-2 w-full"
        role="img"
        aria-label={`Line chart of ${points.length} saved results, from ${points[0].predictionResult.riskScore.toFixed(1)}% to ${points[points.length - 1].predictionResult.riskScore.toFixed(1)}%.`}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className="stroke-line" />
            <text x={pad.left - 6} y={y(tick) + 4} textAnchor="end" className="fill-sub text-[11px]">
              {tick}%
            </text>
          </g>
        ))}
        <line x1={pad.left} x2={width - pad.right} y1={y(AVERAGE_IN_DATA)} y2={y(AVERAGE_IN_DATA)} strokeDasharray="4 4" className="stroke-sub" />
        <text x={width - pad.right} y={y(AVERAGE_IN_DATA) - 5} textAnchor="end" className="fill-sub text-[11px]">
          average in the data
        </text>
        <polyline
          fill="none"
          strokeWidth="2"
          className="stroke-accent"
          points={points.map((r, i) => `${x(i)},${y(r.predictionResult.riskScore)}`).join(" ")}
        />
        {points.map((r, i) => (
          <circle key={r._id} cx={x(i)} cy={y(r.predictionResult.riskScore)} r="4" className="fill-accent" />
        ))}
        <text x={x(0)} y={height - 8} textAnchor="start" className="fill-sub text-[11px]">
          {shortDate(points[0].reportDate)}
        </text>
        <text x={x(points.length - 1)} y={height - 8} textAnchor="end" className="fill-sub text-[11px]">
          {shortDate(points[points.length - 1].reportDate)}
        </text>
      </svg>
      <p className="text-sm text-sub">
        The line moves when the values you enter change. It is not a measurement of your health.
      </p>
    </figure>
  );
}

function ReportCard({ report, onDelete }: { report: CVDReport; onDelete: () => void }) {
  const isCurrentModel = report.predictionResult.modelUsed === MODEL_USED;
  const info = report.predictionResult.additionalInfo || {};
  const filledIn: string[] = Array.isArray(info.filledIn) ? info.filledIn : [];
  const blank = (name: string) => filledIn.includes(name);
  const h = report.healthData;
  const risk = report.predictionResult.riskScore;

  return (
    <li className="rounded border border-line p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">{longDate(report.reportDate)}</p>
        <button type="button" onClick={onDelete} className="text-sm text-bad underline underline-offset-2">
          Delete
        </button>
      </div>

      {isCurrentModel ? (
        <div className="mt-2">
          <p>
            <span className="text-2xl font-semibold tabular-nums">{risk.toFixed(1)}%</span>{" "}
            <span className="text-sub">10-year coronary heart disease risk</span>
          </p>
          <div className="mt-1 h-2 max-w-md rounded-sm bg-wash">
            <div className="h-2 rounded-sm bg-accent" style={{ width: `${Math.max(risk, 0.5)}%` }} />
          </div>
          {typeof info.framinghamRisk === "number" && (
            <p className="mt-1 text-sm text-sub">
              Framingham Risk Score (all cardiovascular disease):{" "}
              <span className="tabular-nums">{info.framinghamRisk.toFixed(1)}%</span>
            </p>
          )}
        </div>
      ) : (
        <p className="mt-2 text-warn">
          Made with a model that is no longer served ({report.predictionResult.modelUsed}). It was trained on
          class-balanced data, which makes risks too high, so its number ({risk.toFixed(1)}%) is not comparable with
          current results.{" "}
          <Link to="/methods" className="link">
            Why balancing matters
          </Link>
        </p>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3 text-sm sm:grid-cols-3">
        <Item term="Age, sex" value={`${report.userAge}, ${report.userGender}`} />
        <Item term="Blood pressure" value={`${h.sysBP}/${h.diaBP} mmHg`} />
        <Item term="BMI" value={`${h.BMI}`} />
        <Item term="Cholesterol" value={`${h.totChol} mg/dL`} blank={blank("totChol")} />
        <Item term="Glucose" value={`${h.glucose} mg/dL`} blank={blank("glucose")} />
        <Item term="Heart rate" value={`${h.heartRate} /min`} blank={blank("heartRate")} />
      </dl>
      {filledIn.length > 0 && (
        <p className="mt-2 text-sm text-sub">Grey values were left blank. The model used the middle value from its data.</p>
      )}
    </li>
  );
}

function Item({ term, value, blank = false }: { term: string; value: string; blank?: boolean }) {
  return (
    <div>
      <dt className="text-sub">{term}</dt>
      <dd className={blank ? "text-sub" : ""}>{value}</dd>
    </div>
  );
}
