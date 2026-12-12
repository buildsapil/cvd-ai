import { useMemo, useState } from "react";
import { resultsData } from "@/data/results";
import type { MetricKey } from "@/data/types";
import { BALANCING_LABEL, ChartNote, METRICS, SERVED, describe, meanSd } from "./shared";

type SortKey = "family" | "balancing" | MetricKey;

export function ResultsTable() {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "roc_auc", dir: -1 });

  const rows = useMemo(() => {
    const list = resultsData.results.map((r) => ({ ...r, ...describe(r.config) }));
    return list.sort((a, b) => {
      if (sort.key === "family" || sort.key === "balancing") {
        const av = sort.key === "family" ? a.family : BALANCING_LABEL[a.balancing];
        const bv = sort.key === "family" ? b.family : BALANCING_LABEL[b.balancing];
        return av.localeCompare(bv) * sort.dir;
      }
      return (a[`${sort.key}_mean`] - b[`${sort.key}_mean`]) * sort.dir;
    });
  }, [sort]);

  const click = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "family" || key === "balancing" || key === "brier" ? 1 : -1 }));

  const columns: { key: SortKey; label: string; numeric: boolean }[] = [
    { key: "family", label: "Model", numeric: false },
    { key: "balancing", label: "Balancing", numeric: false },
    ...METRICS.map((m) => ({ key: m.key as SortKey, label: m.short, numeric: true })),
  ];

  return (
    <div>
      <div className="overflow-x-auto rounded border border-line">
        <table className="table-plain min-w-[48rem]">
          <caption className="sr-only">
            Every model, mean ± standard deviation over 25 test folds. Click a column header to sort.
          </caption>
          <thead className="bg-wash">
            <tr>
              {columns.map((c) => {
                const on = sort.key === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
                    className={c.numeric ? "text-right" : ""}
                  >
                    <button
                      type="button"
                      onClick={() => click(c.key)}
                      className={`inline-flex items-end gap-1 font-semibold transition-colors duration-150 hover:text-accent ${c.numeric ? "text-right" : "text-left"} ${on ? "text-accent" : "text-ink"}`}
                    >
                      {c.label}
                      <span aria-hidden="true" className={`w-3 text-xs ${on ? "" : "text-line"}`}>
                        {on ? (sort.dir === 1 ? "▲" : "▼") : "▼"}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const served = r.config === SERVED;
              return (
                <tr key={r.config} className={`transition-colors duration-150 ${served ? "bg-accent-wash font-semibold" : "hover:bg-wash"}`}>
                  <td>
                    <span className="whitespace-nowrap">{r.family}</span>
                    {served && <span className="block text-xs font-medium text-accent">In the calculator</span>}
                  </td>
                  <td className="whitespace-nowrap">{BALANCING_LABEL[r.balancing]}</td>
                  {METRICS.map((m) => (
                    <td key={m.key} className="whitespace-nowrap text-right tabular-nums">
                      {meanSd(r[`${m.key}_mean`], r[`${m.key}_sd`])}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ChartNote>
        Every model and every measure, as mean ± standard deviation over the 25 test folds. Click a column header to
        sort by it; click again to reverse. For Brier score lower is better; for average predicted risk the target is
        the true rate, 0.152.
      </ChartNote>
    </div>
  );
}
