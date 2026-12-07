import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cvdReportsApi } from "@/services/api";
import type { CVDReport } from "@/types/auth";
import { MODEL_USED } from "@/lib/report";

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

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold sm:text-3xl">History</h1>
      <p className="mt-2 text-sub">Results you calculated while signed in. Each one is an estimate, not a diagnosis.</p>

      {error && (
        <p role="alert" className="mt-4 text-bad">
          {error}
        </p>
      )}

      {loading ? (
        <p className="mt-6">Loading…</p>
      ) : reports.length === 0 && !error ? (
        <p className="mt-6">
          Nothing saved yet. Results from the{" "}
          <Link to="/" className="link">
            calculator
          </Link>{" "}
          are saved here while you are signed in.
        </p>
      ) : (
        <ul className="mt-6 space-y-4">
          {reports.map((report) => {
            const isCurrentModel = report.predictionResult.modelUsed === MODEL_USED;
            const info = report.predictionResult.additionalInfo || {};
            const filledIn: string[] = Array.isArray(info.filledIn) ? info.filledIn : [];
            const used = (name: string) => (filledIn.includes(name) ? " (not entered)" : "");
            const h = report.healthData;
            return (
              <li key={report._id} className="rounded border border-line p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">
                    {new Date(report.reportDate).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </p>
                  <button type="button" onClick={() => handleDelete(report._id)} className="text-sm text-bad underline underline-offset-2">
                    Delete
                  </button>
                </div>

                {isCurrentModel ? (
                  <p className="mt-1">
                    10-year coronary heart disease risk:{" "}
                    <strong className="tabular-nums">{report.predictionResult.riskScore.toFixed(1)}%</strong>
                    {typeof info.framinghamRisk === "number" && (
                      <span className="text-sub">
                        {" "}
                        · Framingham Risk Score: <span className="tabular-nums">{info.framinghamRisk.toFixed(1)}%</span>
                      </span>
                    )}
                  </p>
                ) : (
                  <p className="mt-1 text-warn">
                    Made with an earlier model ({report.predictionResult.modelUsed}) that showed risks that were too
                    high. Its number ({report.predictionResult.riskScore.toFixed(1)}%) should not be trusted.{" "}
                    <Link to="/methods" className="link">
                      Why
                    </Link>
                  </p>
                )}

                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                  <Item term="Age, sex" value={`${report.userAge}, ${report.userGender}`} />
                  <Item term="Blood pressure" value={`${h.sysBP}/${h.diaBP} mmHg`} />
                  <Item term="BMI" value={`${h.BMI}`} />
                  <Item term="Cholesterol" value={`${h.totChol} mg/dL${used("totChol")}`} />
                  <Item term="Glucose" value={`${h.glucose} mg/dL${used("glucose")}`} />
                  <Item term="Heart rate" value={`${h.heartRate} /min${used("heartRate")}`} />
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Item({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-sub">{term}</dt>
      <dd>{value}</dd>
    </div>
  );
}
