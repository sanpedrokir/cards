"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { todayIso } from "@/lib/format";
import type { Card } from "@/lib/types";
import { cardProfit } from "@/lib/calculations";

// "Performance": revenue (sale prices) or P/L (after cost and fees) over time
// as a glowing area line.
// Days for the short ranges, months for the year. Touch or hover a point to
// read its exact amount; a hidden table carries the same numbers for screen
// readers.

type Range = "7d" | "30d" | "90d" | "12m";
type Metric = "revenue" | "pl";
const METRICS: { value: Metric; label: string }[] = [
  { value: "revenue", label: "Revenue" },
  { value: "pl", label: "P/L" },
];
const RANGES: { value: Range; label: string }[] = [
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
  { value: "12m", label: "Last 12 Months" },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const GREEN = "#2ef08a";
const SURFACE = "#0c1636";

// ISO date arithmetic in UTC so it never shifts with the device's time zone.
function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
function dayLabel(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
}
function monthLabel(ym: string): string {
  return `${MONTHS[Number(ym.slice(5, 7)) - 1]} '${ym.slice(2, 4)}`;
}

function buckets(cards: Card[], range: Range, metric: Metric) {
  const today = todayIso();
  const keys: string[] = [];
  if (range === "12m") {
    for (let i = 11; i >= 0; i--) keys.push(addMonths(today.slice(0, 7), -i));
  } else {
    const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
    for (let i = days - 1; i >= 0; i--) keys.push(addDays(today, -i));
  }
  const len = range === "12m" ? 7 : 10;
  const totals = new Map(keys.map((k) => [k, 0]));
  for (const c of cards) {
    const d = c.sale?.saleDate;
    if (!d) continue;
    const k = d.slice(0, len);
    const v = metric === "pl" ? cardProfit(c) : c.sale!.salePrice;
    if (totals.has(k)) totals.set(k, totals.get(k)! + v);
  }
  return keys.map((k) => ({
    key: k,
    label: range === "12m" ? monthLabel(k) : dayLabel(k),
    value: totals.get(k)!,
  }));
}

// A round axis top (1, 2, 2.5, 5 × 10^n) so the ticks read cleanly.
function niceMax(v: number): number {
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

// The value axis: always includes zero, rounded ends, and room below zero
// when P/L has losses.
function axisRange(values: number[]): { lo: number; hi: number } {
  const most = Math.max(0, ...values);
  const least = Math.min(0, ...values);
  if (most === 0 && least === 0) return { lo: 0, hi: 100 };
  return { lo: least < 0 ? -niceMax(-least) : 0, hi: most > 0 ? niceMax(most) : 0 };
}

// Monotone cubic curve (Fritsch–Carlson): smooth like the design, but it never
// overshoots a point (so a flat stretch stays flat).
function smoothPath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n === 1) return `M${pts[0].x},${pts[0].y}`;
  const dx = pts.slice(1).map((p, i) => p.x - pts[i].x);
  const s = pts.slice(1).map((p, i) => (p.y - pts[i].y) / dx[i]);
  const m = pts.map((_, i) =>
    i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (s[i - 1] + s[i]) / 2
  );
  for (let i = 0; i < n - 1; i++) {
    if (s[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / s[i];
    const b = m[i + 1] / s[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      m[i] = t * a * s[i];
      m[i + 1] = t * b * s[i];
    }
  }
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const c = dx[i] / 3;
    d += ` C${pts[i].x + c},${pts[i].y + m[i] * c} ${pts[i + 1].x - c},${pts[i + 1].y - m[i + 1] * c} ${pts[i + 1].x},${pts[i + 1].y}`;
  }
  return d;
}

export default function SalesTrend({ cards, currency }: { cards: Card[]; currency: string }) {
  const [range, setRange] = useState<Range>("30d");
  const [metric, setMetric] = useState<Metric>("revenue");
  const [hover, setHover] = useState<number | null>(null);
  const data = useMemo(() => buckets(cards, range, metric), [cards, range, metric]);
  // Draw at the real on-screen width so labels stay the same size on phones
  // and tablets (a fixed viewBox would blow the text up on wide screens).
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(360);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const compact = useMemo(
    () =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        notation: "compact",
        maximumFractionDigits: 1,
      }),
    [currency]
  );
  const full = useMemo(
    () => new Intl.NumberFormat("en-US", { style: "currency", currency }),
    [currency]
  );

  // Chart geometry, in CSS pixels.
  const H = W > 600 ? 240 : 190;
  const left = 56;
  const right = 10;
  const top = 12;
  const bottom = 26;
  const plotW = W - left - right;
  const plotH = H - top - bottom;

  const { lo, hi } = axisRange(data.map((d) => d.value));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => lo + f * (hi - lo));
  const x = (i: number) => left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const y = (v: number) => top + plotH - ((v - lo) / (hi - lo)) * plotH;
  const pts = data.map((d, i) => ({ x: x(i), y: y(d.value) }));
  const line = smoothPath(pts);
  const area = `${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const hasSales = data.some((d) => d.value !== 0);
  const total = data.reduce((s, d) => s + d.value, 0);
  const xLabels =
    W > 600
      ? [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (data.length - 1)))
      : [0, Math.floor((data.length - 1) / 2), data.length - 1];
  // Markers on sale days (and the latest point), so a long range isn't a row of beads.
  const showDot = (i: number) => data[i].value !== 0 || i === data.length - 1;

  function onPointer(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((sx - left) / plotW) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  }

  const h = hover !== null ? data[hover] : null;

  return (
    <section className="surface p-4 sm:p-5" aria-labelledby="sales-trend-title">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id="sales-trend-title" className="text-lg font-bold text-white">
            Performance
          </h2>
        </div>
        <label className="relative inline-flex items-center">
          <span className="sr-only">Time range</span>
          <select
            value={range}
            onChange={(e) => {
              setRange(e.target.value as Range);
              setHover(null);
            }}
            className="appearance-none rounded-full border border-[#25336b] bg-[#0d1838] py-1.5 pl-3 pr-8 text-sm font-medium text-white focus:outline-none [&>option]:bg-slate-800 [&>option]:text-white"
          >
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <svg viewBox="0 0 24 24" fill="none" className="pointer-events-none absolute right-2.5 h-4 w-4 text-slate-300" aria-hidden="true">
            <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </label>
      </div>

      <div role="tablist" aria-label="Show" className="mt-3 flex gap-2">
        {METRICS.map((m) => (
          <button
            key={m.value}
            type="button"
            role="tab"
            aria-selected={metric === m.value}
            onClick={() => {
              setMetric(m.value);
              setHover(null);
            }}
            className={metric === m.value ? "pill-active" : "pill"}
          >
            {m.label}
          </button>
        ))}
      </div>

      <p className="mt-2 text-sm text-slate-400">
        {metric === "pl" ? (
          <>
            <span className={total < 0 ? "text-rose-400" : "text-emerald-400"}>{full.format(total)}</span> P/L
          </>
        ) : (
          <>{full.format(total)} in revenue</>
        )}
        {hasSales ? "" : " (no sales in this period yet)"}
      </p>

      <div ref={boxRef} className="relative mt-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full touch-pan-y select-none"
          role="img"
          aria-label={`${metric === "pl" ? "P/L" : "Revenue"}, ${RANGES.find((r) => r.value === range)!.label}: ${full.format(total)} in total`}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={GREEN} stopOpacity="0.35" />
              <stop offset="1" stopColor={GREEN} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Recessive grid and y-axis labels */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={W - right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#3a4a85" : "#22306a"} strokeWidth={1} strokeDasharray={t === 0 ? undefined : "3 4"} />
              <text x={left - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="#94a3b8">
                {compact.format(t)}
              </text>
            </g>
          ))}
          {xLabels.map((i, n) => (
            <text
              key={`${i}-${n}`}
              x={x(i)}
              y={H - 8}
              textAnchor={n === 0 ? "start" : n === xLabels.length - 1 ? "end" : "middle"}
              fontSize={11}
              fill="#94a3b8"
            >
              {data[i].label}
            </text>
          ))}

          <path d={area} fill="url(#trendFill)" />
          {/* Glow: a wide faint stroke under the line (cheaper than a blur filter). */}
          <path d={line} fill="none" stroke={GREEN} strokeOpacity={0.18} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
          <path d={line} fill="none" stroke={GREEN} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {pts.map((p, i) =>
            showDot(i) ? (
              <circle key={i} cx={p.x} cy={p.y} r={4} fill={GREEN} stroke={SURFACE} strokeWidth={2} />
            ) : null
          )}

          {hover !== null && (
            <g pointerEvents="none">
              <line x1={pts[hover].x} x2={pts[hover].x} y1={top} y2={top + plotH} stroke="#cbd5e1" strokeOpacity={0.5} strokeWidth={1} />
              <circle cx={pts[hover].x} cy={pts[hover].y} r={5} fill={GREEN} stroke={SURFACE} strokeWidth={2} />
            </g>
          )}
        </svg>

        {h && hover !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-[#25336b] bg-[#081028]/95 px-2.5 py-1.5 text-center shadow-lg"
            style={{ left: `${Math.min(85, Math.max(15, (pts[hover].x / W) * 100))}%` }}
          >
            <p className={`text-sm font-bold tabular-nums ${metric === "pl" && h.value < 0 ? "text-rose-400" : "text-white"}`}>
              {full.format(h.value)}
            </p>
            <p className="text-[11px] text-slate-400">{h.label}</p>
          </div>
        )}
      </div>

      {/* The same numbers as a table, for screen readers. */}
      <table className="sr-only">
        <caption>{metric === "pl" ? "P/L" : "Revenue"} by {range === "12m" ? "month" : "day"}</caption>
        <thead>
          <tr>
            <th scope="col">{range === "12m" ? "Month" : "Date"}</th>
            <th scope="col">{metric === "pl" ? "P/L" : "Revenue"}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <td>{d.label}</td>
              <td>{full.format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
