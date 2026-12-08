"use client";

import { useState } from "react";
import type { MonthSummary } from "@/lib/types";
import { formatMoney, todayIso } from "@/lib/format";

function monthLabel(key: string): string {
  if (key === todayIso().slice(0, 7)) return "This month";
  const [y, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(
    new Date(y, m - 1, 1)
  );
}

function Stat({
  label,
  value,
  tone = "text-slate-900 dark:text-white",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div>
      <dt className="text-[11px] text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className={`text-sm font-semibold tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}

function MonthCard({ m, currency }: { m: MonthSummary; currency: string }) {
  const positive = m.profit >= 0;
  return (
    <div className="surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          {monthLabel(m.month)}
        </h3>
        <div className="text-right">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Profit</p>
          <p
            className={`text-lg font-bold tabular-nums ${
              positive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {positive ? "" : "−"}
            {formatMoney(Math.abs(m.profit), currency)}
          </p>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2">
        <Stat label="Revenue" value={formatMoney(m.sales, currency)} />
        <Stat label="Cost of items sold" value={formatMoney(m.costOfSold, currency)} />
        <Stat label="Fees" value={formatMoney(m.fees, currency)} />
        <Stat
          label={m.lossCount === 1 ? "Loss (1 item)" : `Losses (${m.lossCount} items)`}
          value={m.losses > 0 ? `−${formatMoney(m.losses, currency)}` : formatMoney(0, currency)}
          tone={
            m.losses > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"
          }
        />
        <Stat label="Items sold" value={String(m.itemsSold)} />
        <Stat
          label={`Total Spent (${m.itemsBought})`}
          value={formatMoney(m.spent, currency)}
        />
      </dl>
    </div>
  );
}

function emptyMonth(month: string): MonthSummary {
  return {
    month, sales: 0, costOfSold: 0, fees: 0, profit: 0, losses: 0,
    itemsSold: 0, lossCount: 0, spent: 0, itemsBought: 0,
  };
}

// Shows one month at a time: this month by default (starting from zero each
// new month), with a picker to look back at earlier months.
export default function MonthlySummary({
  months,
  currency,
}: {
  months: MonthSummary[];
  currency: string;
}) {
  const thisMonth = todayIso().slice(0, 7);
  const list = months.some((m) => m.month === thisMonth)
    ? months
    : [emptyMonth(thisMonth), ...months];
  const [selected, setSelected] = useState(thisMonth);
  const current = list.find((m) => m.month === selected) ?? list[0];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Monthly summary</h2>
        {list.length > 1 && (
          <select
            value={current.month}
            onChange={(e) => setSelected(e.target.value)}
            aria-label="Choose month"
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-medium text-slate-900 dark:border-white/15 dark:bg-slate-800 dark:text-white"
          >
            {list.map((m) => (
              <option key={m.month} value={m.month}>
                {monthLabel(m.month)}
              </option>
            ))}
          </select>
        )}
      </div>
      <MonthCard m={current} currency={currency} />
    </div>
  );
}
