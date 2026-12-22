"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Collected against expenses, month by month. Bars start at zero; a month
 * with nothing on one side simply has no bar there. The one month that
 * matters (spending above what came in) is named on the chart, and the
 * same figures are one tap away as a table.
 */

export type TrendMonth = { month: string; collected: number; expenses: number };

const short = (ym: string) =>
  new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-GB", { month: "short" });
const long = (ym: string) =>
  new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const k = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(Math.round(n)));
const money = (n: number) => `${n.toLocaleString("en-GB", { maximumFractionDigits: 0 })} MAD`;

function niceMax(v: number) {
  if (v <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

export function TrendChart({ months }: { months: TrendMonth[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [table, setTable] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.getBoundingClientRect().width));
    ro.observe(el);
    setW(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, [table]);

  const flagged = useMemo(() => {
    // The latest month where more went out than came in.
    for (let i = months.length - 1; i >= 0; i--) {
      if (months[i].expenses > months[i].collected && months[i].expenses > 0) return i;
    }
    return -1;
  }, [months]);

  const H = 210;
  const base = 176;
  const left = 36;
  const top = 38;
  const max = niceMax(Math.max(...months.flatMap((m) => [m.collected, m.expenses]), 0));
  const y = (v: number) => (v / max) * (base - top);
  const step = w > left ? (w - left) / Math.max(months.length, 1) : 0;
  const bw = Math.max(3, Math.min(26, step / 2 - 3));
  const labelEvery = step >= 30 ? 1 : step >= 16 ? 2 : 3;

  if (months.length === 0) {
    return <p className="py-6 text-sm text-[var(--fg-dim)]">No months in this stretch.</p>;
  }

  return (
    <div>
      <div className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--fg-dim)]">
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block size-2.5 rounded-[2px] bg-[var(--color-jx)]" />
          Collected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block size-2.5 rounded-[2px] bg-[var(--color-signal)]" />
          Expenses
        </span>
      </div>

      {table ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[18rem] text-sm tabular-nums">
            <thead>
              <tr className="text-left text-xs text-[var(--fg-faint)]">
                <th className="py-2 font-normal">Month</th>
                <th className="py-2 text-right font-normal">Collected</th>
                <th className="py-2 text-right font-normal">Expenses</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month} className="border-t border-[var(--hairline)]">
                  <td className="py-2">{long(m.month)}</td>
                  <td className="py-2 text-right">{m.collected ? money(m.collected) : "–"}</td>
                  <td className="py-2 text-right">{m.expenses ? money(m.expenses) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="w-full">
          {w > 0 && (
            <svg width={w} height={H} role="img" aria-label="Collected and expenses by month">
              {[0, 0.5, 1].map((f) => (
                <g key={f}>
                  <line
                    x1={left}
                    x2={w}
                    y1={base - y(max * f)}
                    y2={base - y(max * f)}
                    stroke={f === 0 ? "var(--fg-faint)" : "var(--hairline)"}
                  />
                  <text x={0} y={base - y(max * f) + 4} fontSize={12} fill="var(--fg-faint)" fontFamily="var(--font-mono)">
                    {f === 0 ? "0" : k(max * f)}
                  </text>
                </g>
              ))}
              {months.map((m, i) => {
                const x = left + i * step + (step - 2 * bw - 2) / 2;
                return (
                  <g key={m.month}>
                    {m.collected > 0 && (
                      <rect x={x} y={base - y(m.collected)} width={bw} height={y(m.collected)} rx={2} fill="var(--color-jx)">
                        <title>{`${long(m.month)}: collected ${money(m.collected)}`}</title>
                      </rect>
                    )}
                    {m.expenses > 0 && (
                      <rect x={x + bw + 2} y={base - y(m.expenses)} width={bw} height={y(m.expenses)} rx={2} fill="var(--color-signal)">
                        <title>{`${long(m.month)}: expenses ${money(m.expenses)}`}</title>
                      </rect>
                    )}
                    {i % labelEvery === 0 && (
                      <text
                        x={left + i * step + step / 2}
                        y={base + 18}
                        fontSize={12}
                        textAnchor="middle"
                        fill="var(--fg-faint)"
                        fontFamily="var(--font-mono)"
                      >
                        {short(m.month)}
                      </text>
                    )}
                  </g>
                );
              })}
              {flagged >= 0 &&
                (() => {
                  const text = `${short(months[flagged].month)}: spent more than collected`;
                  const lw = Math.min(text.length * 7.25 + 16, w - 4);
                  const cx = left + flagged * step + step / 2;
                  const lx = Math.max(2, Math.min(cx - lw / 2, w - lw - 2));
                  const barTop = base - y(Math.max(months[flagged].expenses, months[flagged].collected));
                  return (
                    <g>
                      <rect x={lx} y={4} width={lw} height={24} rx={4} fill="var(--fg)" />
                      <text x={lx + 8} y={20} fontSize={12} fill="var(--ground)" fontFamily="var(--font-mono)">
                        {text.length * 7.25 + 16 > w - 4 ? `${short(months[flagged].month)}: spent > collected` : text}
                      </text>
                      <line x1={cx} x2={cx} y1={28} y2={Math.max(30, barTop - 3)} stroke="var(--fg)" strokeDasharray="3 3" />
                    </g>
                  );
                })()}
            </svg>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setTable((t) => !t)}
        className="mt-1 min-h-11 text-sm font-medium text-[var(--link)] hover:underline"
      >
        {table ? "View as chart" : "View as table"}
      </button>
    </div>
  );
}
