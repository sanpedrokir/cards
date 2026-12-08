import type { MonthSummary } from "@/lib/types";
import { formatMoney, todayIso } from "@/lib/format";

const RECENT_MONTHS = 3;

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
        <Stat label="Sales" value={formatMoney(m.sales, currency)} />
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
          label={`Bought (${m.itemsBought})`}
          value={formatMoney(m.spent, currency)}
        />
      </dl>
    </div>
  );
}

export default function MonthlySummary({
  months,
  currency,
}: {
  months: MonthSummary[];
  currency: string;
}) {
  if (months.length === 0) return null;
  const recent = months.slice(0, RECENT_MONTHS);
  const earlier = months.slice(RECENT_MONTHS);

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Monthly summary</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Profit is sales minus what the sold items cost and their fees, by the month they sold.
        </p>
      </div>
      {recent.map((m) => (
        <MonthCard key={m.month} m={m} currency={currency} />
      ))}
      {earlier.length > 0 && (
        <details className="group space-y-3">
          <summary className="cursor-pointer select-none text-center text-sm font-medium text-amber-700 dark:text-amber-400">
            Show {earlier.length} earlier {earlier.length === 1 ? "month" : "months"}
          </summary>
          <div className="mt-3 space-y-3">
            {earlier.map((m) => (
              <MonthCard key={m.month} m={m} currency={currency} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
