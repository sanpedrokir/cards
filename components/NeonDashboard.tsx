"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useUser } from "@clerk/nextjs";
import { cardProfit } from "@/lib/calculations";
import { formatMoney, todayIso } from "@/lib/format";
import { setInvestmentAmountAction } from "@/lib/actions";
import type { Card } from "@/lib/types";
import CurrencyEditor from "./CurrencyEditor";
import EditableAmount from "./EditableAmount";
import SalesTrend from "./SalesTrend";

// ---------- periods ----------

type Period = "all" | string; // "YYYY-MM"

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function periodLabel(p: Period): string {
  if (p === "all") return "All time";
  const [y, m] = p.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return `1 ${MONTH_SHORT[m - 1]} – ${last} ${MONTH_SHORT[m - 1]} ${y}`;
}

function previousMonth(p: string): string {
  const [y, m] = p.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

function statsFor(cards: Card[], p: Period) {
  const inPeriod = (d?: string) => !!d && (p === "all" || d.startsWith(p));
  const sold = cards.filter((c) => c.sale && inPeriod(c.sale.saleDate));
  const bought = cards.filter((c) => inPeriod(c.purchaseDate));
  return {
    revenue: sold.reduce((s, c) => s + c.sale!.salePrice, 0),
    costOfSold: sold.reduce((s, c) => s + c.purchasePrice, 0),
    pl: sold.reduce((s, c) => s + cardProfit(c), 0),
    soldCount: sold.length,
    spent: bought.reduce((s, c) => s + c.purchasePrice, 0),
    boughtCount: bought.length,
  };
}

// % change from the previous month, or null when there's nothing to compare.
function change(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

// ---------- greeting (the visitor's own clock) ----------

const noopSubscribe = () => () => {};
function greetingNow(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good Morning," : h < 18 ? "Good Afternoon," : "Good Evening,";
}

// ---------- small pieces ----------

function ChangeBadge({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null || !Number.isFinite(value)) return null;
  const up = value >= 0;
  // For costs, going up is bad (red), like the design's Expenses.
  const good = invert ? !up : up;
  return (
    <span
      className={`inline-flex items-center gap-1 text-sm font-bold tabular-nums ${
        good ? "text-emerald-400" : "text-rose-400"
      }`}
    >
      {up ? "↑" : "↓"} {up ? "+" : "−"}
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}

function IconChip({ tone, children }: { tone: "green" | "rose" | "teal"; children: React.ReactNode }) {
  const tones = {
    green: "bg-emerald-400/15 text-emerald-400",
    rose: "bg-rose-500/20 text-rose-400",
    teal: "bg-teal-400/15 text-teal-300",
  };
  return (
    <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone]}`}>
      {children}
    </span>
  );
}

const icon = "h-6 w-6";
const CartIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className={icon}>
    <path d="M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="9.5" cy="19.5" r="1.5" fill="currentColor" />
    <circle cx="17" cy="19.5" r="1.5" fill="currentColor" />
  </svg>
);
const LayersIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className={icon}>
    <path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const CoinsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className={icon}>
    <ellipse cx="12" cy="6" rx="7" ry="3" stroke="currentColor" strokeWidth={1.9} />
    <path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" stroke="currentColor" strokeWidth={1.9} />
  </svg>
);
const BoxIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className={icon}>
    <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3ZM4 7.5 12 12l8-4.5M12 12v9M8 5.3l8 4.5" stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" />
  </svg>
);
const TagIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className={icon}>
    <path d="M3.5 12.5V5a1.5 1.5 0 0 1 1.5-1.5h7.5l8 8a1.5 1.5 0 0 1 0 2.1l-6.4 6.4a1.5 1.5 0 0 1-2.1 0l-8.5-7.5Z" stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" />
    <circle cx="8" cy="8" r="1.4" fill="currentColor" />
  </svg>
);

function StatCard({
  label,
  value,
  chip,
  footer,
}: {
  label: string;
  value: React.ReactNode;
  chip: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="surface min-w-0 p-3 sm:p-4">
      {chip}
      <p className="mt-2 text-[12px] leading-tight text-slate-300 sm:text-[13px]">{label}</p>
      <div className="text-[14px] font-bold leading-tight tracking-tight tabular-nums text-white [overflow-wrap:normal] sm:text-xl">
        {value}
      </div>
      {footer && <div className="mt-1">{footer}</div>}
    </div>
  );
}

// The official Vaulted "V" (public/hero-v.webp, cut from the app icon) in the
// profit card. Its black background is blended away ("screen") and the edges
// feathered, so only the glowing 3D ribbon shows; a neon wave runs under it.
function NeonV() {
  return (
    <div className="relative h-full w-full">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/hero-v.webp"
        alt=""
        aria-hidden="true"
        className="absolute right-0 top-0 h-full w-auto max-w-full object-contain mix-blend-screen"
        style={{
          maskImage: "radial-gradient(ellipse 58% 62% at 50% 48%, #000 60%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 58% 62% at 50% 48%, #000 60%, transparent 100%)",
        }}
      />
      <svg viewBox="0 0 200 40" preserveAspectRatio="none" className="absolute -left-6 bottom-1 h-8 w-[115%]" aria-hidden="true">
        <defs>
          <linearGradient id="vWave" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#2ef08a" stopOpacity="0" />
            <stop offset="0.45" stopColor="#2ef08a" />
            <stop offset="1" stopColor="#8b5cf6" stopOpacity="0.7" />
          </linearGradient>
        </defs>
        <path d="M0 32c40-2 70-22 104-17s56 16 96 1" stroke="url(#vWave)" strokeWidth="2.5" fill="none" style={{ filter: "drop-shadow(0 0 4px rgba(46,240,138,0.8))" }} />
      </svg>
    </div>
  );
}

function Donut({ inStock, sold }: { inStock: number; sold: number }) {
  const total = inStock + sold;
  const r = 42;
  const c = 2 * Math.PI * r;
  const stockLen = total ? (inStock / total) * c : 0;
  return (
    <div className="relative h-28 w-28 shrink-0 sm:h-32 sm:w-32">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} stroke="#16234d" strokeWidth="9" fill="none" />
        {total > 0 && (
          <>
            <circle
              cx="50" cy="50" r={r} fill="none" stroke="#8b5cf6" strokeWidth="9"
              strokeDasharray={`${c} ${c}`}
            />
            <circle
              cx="50" cy="50" r={r} fill="none" stroke="#2ef08a" strokeWidth="9" strokeLinecap="round"
              strokeDasharray={`${stockLen} ${c}`}
              style={{ filter: "drop-shadow(0 0 4px rgba(46,240,138,0.7))" }}
            />
          </>
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold tabular-nums text-white">{total.toLocaleString()}</span>
        <span className="text-xs text-slate-300">{total === 1 ? "Item" : "Items"}</span>
      </div>
    </div>
  );
}

// ---------- the dashboard ----------

export default function NeonDashboard({
  cards,
  currency,
  collectionId,
  inventoryName,
  investmentAmount,
  switcher,
}: {
  cards: Card[];
  currency: string;
  collectionId: string;
  inventoryName: string;
  investmentAmount: number;
  // The inventory switcher, shown under the period picker.
  switcher: React.ReactNode;
}) {
  const { user } = useUser();
  const greeting = useSyncExternalStore(noopSubscribe, greetingNow, () => "Hello,");
  const email = user?.primaryEmailAddress?.emailAddress;
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.username ||
    (email ? email.split("@")[0] : "");

  const thisMonth = todayIso().slice(0, 7);
  const periods = useMemo(() => {
    const months = new Set<string>([thisMonth]);
    for (const c of cards) {
      if (c.purchaseDate) months.add(c.purchaseDate.slice(0, 7));
      if (c.sale?.saleDate) months.add(c.sale.saleDate.slice(0, 7));
    }
    return ["all", ...[...months].sort().reverse()] as Period[];
  }, [cards, thisMonth]);
  const [period, setPeriod] = useState<Period>("all");

  const now = statsFor(cards, period);
  const prev = period === "all" ? null : statsFor(cards, previousMonth(period));
  const inStock = cards.filter((c) => c.status === "available").length;
  const soldAll = cards.length - inStock;
  const plPositive = now.pl >= 0;
  const money = (n: number) => formatMoney(n, currency);

  return (
    <div className="space-y-5">
      {/* Greeting */}
      <div className="flex items-start justify-between gap-3">
        <div className="border-l-[3px] border-emerald-400 pl-3">
          <p className="text-lg text-slate-200">{greeting}</p>
          <p className="truncate text-2xl font-bold text-white sm:text-3xl">{displayName}</p>
        </div>
        <Link
          href="/account"
          aria-label="Account"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#25336b] bg-[#0d1838] text-slate-200 sm:hidden"
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
            <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth={1.8} />
            <path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
          </svg>
        </Link>
      </div>

      {/* Period + currency */}
      <div className="flex items-center justify-between gap-3">
        <label className="relative inline-flex items-center">
          <span className="sr-only">Period</span>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="field-sizing-content appearance-none bg-transparent pr-7 text-base text-slate-200 focus:outline-none [&>option]:bg-slate-800 [&>option]:text-white"
          >
            {periods.map((p) => (
              <option key={p} value={p}>
                {p === thisMonth ? `${periodLabel(p)} (this month)` : periodLabel(p)}
              </option>
            ))}
          </select>
          <svg viewBox="0 0 24 24" fill="none" className="pointer-events-none absolute right-0 h-5 w-5 text-slate-300">
            <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </label>
        <CurrencyEditor collectionId={collectionId} currency={currency} compact />
      </div>

      {switcher}

      {/* Total P/L */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-400/80 via-sky-500/60 to-fuchsia-500/80 p-[1.5px] shadow-[0_0_30px_rgba(46,240,138,0.18)]">
        <div className="relative overflow-hidden rounded-[calc(1.5rem-1.5px)] bg-gradient-to-br from-[#0b1a3a] via-[#0a1433] to-[#0d0f35] p-5 sm:p-6">
          <div className="pointer-events-none absolute right-0 top-0 h-full w-[44%] sm:w-[38%]">
            <NeonV />
          </div>
          <div className="relative">
            <p className="relative text-xl font-bold text-white">Total P/L</p>
            <p
              className={`relative mt-1 text-[2.1rem] font-extrabold leading-tight tabular-nums tracking-tight sm:text-5xl ${
                plPositive
                  ? "text-emerald-400 [text-shadow:0_0_18px_rgba(46,240,138,0.45)]"
                  : "text-rose-400 [text-shadow:0_0_18px_rgba(251,113,133,0.4)]"
              }`}
            >
              {plPositive ? "" : "−"}
              {money(Math.abs(now.pl))}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-300">
              {prev && change(now.pl, prev.pl) !== null ? (
                <>
                  <span className="rounded-full bg-white/[0.06] px-3 py-1">
                    <ChangeBadge value={change(now.pl, prev.pl)} />
                  </span>
                  vs. previous month
                </>
              ) : (
                <span className="truncate">
                  {inventoryName} · {period === "all" ? "All time" : periodLabel(period)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Revenue / Cost of items sold / Investment */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <StatCard
          label="Revenue"
          value={money(now.revenue)}
          chip={<IconChip tone="green"><CartIcon /></IconChip>}
          footer={prev ? <ChangeBadge value={change(now.revenue, prev.revenue)} /> : null}
        />
        <StatCard
          label="Cost of items sold"
          value={money(now.costOfSold)}
          chip={<IconChip tone="rose"><LayersIcon /></IconChip>}
          footer={prev ? <ChangeBadge value={change(now.costOfSold, prev.costOfSold)} invert /> : null}
        />
        <StatCard
          label="Investment"
          value={
            <EditableAmount
              action={setInvestmentAmountAction}
              hiddenFields={{ collectionId }}
              amount={investmentAmount}
              currency={currency}
              ariaLabel="Edit investment"
              align="start"
            />
          }
          chip={<IconChip tone="teal"><CoinsIcon /></IconChip>}
          footer={
            investmentAmount === 0 ? (
              <span className="text-[11px] leading-tight text-slate-400">Tap the pencil to set</span>
            ) : null
          }
        />
      </div>

      {/* Inventory overview */}
      <Link href="/cards" className="surface block p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Inventory Overview</h2>
          <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-slate-300">
            <path d="m9 6 6 6-6 6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="mt-3 flex items-center gap-3 sm:gap-4">
          <Donut inStock={inStock} sold={soldAll} />
          <div className="min-w-0 flex-1 divide-y divide-[#22306a] border-l border-[#22306a] pl-3 sm:pl-4">
            <Row icon={<BoxIcon />} label="In Stock" value={inStock.toLocaleString()} />
            <Row
              icon={<TagIcon />}
              label={`Total Spent (${now.boughtCount})`}
              value={money(now.spent)}
            />
            <Row
              icon={<LayersIcon />}
              label={period === "all" ? "Sold (All time)" : "Sold (This Period)"}
              value={now.soldCount.toLocaleString()}
            />
          </div>
        </div>
      </Link>

      <SalesTrend cards={cards} currency={currency} />
    </div>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 py-2.5 sm:gap-3">
      <span className="text-emerald-400">{icon}</span>
      <span className="min-w-0 flex-1 text-[13px] leading-tight text-slate-200 sm:text-sm">{label}</span>
      <span className="shrink-0 text-[15px] font-bold tabular-nums text-white sm:text-base">{value}</span>
    </div>
  );
}
