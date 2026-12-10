"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { cardProfit } from "@/lib/calculations";
import { demoCards } from "@/lib/demo-data";
import { formatMoney } from "@/lib/format";
import type { Card } from "@/lib/types";
import NeonDashboard from "./NeonDashboard";

// The public demo: the real dashboard and a vault of sample products, all in
// the browser. Anything that would save data asks the visitor to sign up.

const CURRENCY = "SGD";
type Tab = "home" | "vault";
type Filter = "all" | "available" | "sold";

const INVENTORIES = [
  { name: "Trading Cards", letter: "T", from: "from-cyan-400", to: "to-violet-600" },
  { name: "Figures", letter: "F", from: "from-pink-400", to: "to-purple-600" },
  { name: "Comics", letter: "C", from: "from-indigo-400", to: "to-indigo-700" },
];

function Switcher({ onLocked }: { onLocked: () => void }) {
  return (
    <div className="flex gap-4 overflow-x-auto pb-1">
      {INVENTORIES.map((inv, i) => (
        <button
          key={inv.name}
          type="button"
          onClick={i === 0 ? undefined : onLocked}
          className="flex w-20 shrink-0 flex-col items-center gap-1.5"
        >
          <span
            className={`flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br ${inv.from} ${inv.to} text-2xl font-bold text-white ${
              i === 0 ? "ring-[3px] ring-emerald-400 ring-offset-2 ring-offset-[#050a1d]" : "opacity-80"
            }`}
          >
            {inv.letter}
          </span>
          <span className={`text-xs ${i === 0 ? "font-bold text-white" : "text-slate-400"}`}>{inv.name}</span>
        </button>
      ))}
    </div>
  );
}

function SignUpDialog({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-4 sm:items-center"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-signup-title"
        className="surface w-full max-w-sm p-6 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="demo-signup-title" className="text-lg font-bold text-white">
          Sign up free to save your own products
        </h2>
        <p className="mt-2 text-sm text-slate-300">
          This is a demo with sample products. Create a free account to add, sell and track your own
          collection.
        </p>
        <Link href="/sign-up" className="btn-primary mt-5 w-full">
          Start free
        </Link>
        <button type="button" onClick={onClose} className="mt-3 text-sm text-slate-400 hover:text-white">
          Keep exploring
        </button>
      </div>
    </div>
  );
}

function ProductSheet({ card, onClose, onLocked }: { card: Card; onClose: () => void; onLocked: () => void }) {
  const money = (n: number) => formatMoney(n, CURRENCY);
  const profit = card.sale ? cardProfit(card) : null;
  const rows: [string, string][] = [
    ["Brand / Game", card.category ?? ""],
    ["Set / Series / Model", card.series ?? ""],
    ["Number / Serial", card.cardNumber ?? ""],
    ["Grade / Condition", `${card.gradingCompany ?? ""} ${card.grade ?? ""}`.trim()],
    ["Purchase Price", money(card.purchasePrice)],
    ["Purchase Date", card.purchaseDate],
  ];
  if (card.sale) {
    rows.push(["Sold For", money(card.sale.salePrice)], ["Sale Date", card.sale.saleDate]);
    if (card.sale.fees) rows.push(["Other Fees", money(card.sale.fees)]);
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={card.name}
        className="surface max-h-[90vh] w-full max-w-md overflow-y-auto p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.imageUrl} alt="" className="w-28 shrink-0 rounded-lg" />
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-white">{card.name}</h2>
            <span
              className={`mt-2 inline-block rounded px-2 py-0.5 text-xs font-bold uppercase ${
                card.status === "sold" ? "bg-slate-600 text-white" : "bg-emerald-400 text-[#04122b]"
              }`}
            >
              {card.status === "sold" ? "Sold" : "In stock"}
            </span>
            {profit !== null && (
              <p className={`mt-3 text-lg font-bold tabular-nums ${profit >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                P/L {profit >= 0 ? "+" : "−"}
                {money(Math.abs(profit))}
              </p>
            )}
          </div>
        </div>
        <dl className="mt-4 divide-y divide-white/10 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-2">
              <dt className="text-slate-400">{k}</dt>
              <dd className="text-right font-medium text-white">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex gap-2">
          {card.status === "available" && (
            <button type="button" onClick={onLocked} className="btn-primary flex-1">
              Sell
            </button>
          )}
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function Vault({ cards, onOpen, onLocked }: { cards: Card[]; onOpen: (c: Card) => void; onLocked: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = cards.filter((c) => filter === "all" || c.status === filter);
  return (
    <div className="space-y-4">
      <Switcher onLocked={onLocked} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">My Vault</h1>
        <button type="button" onClick={onLocked} className="btn-primary-sm">
          + Add Product
        </button>
      </div>
      <div className="flex gap-2">
        {(["all", "available", "sold"] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={filter === f ? "pill-active" : "pill"}
          >
            {f === "all" ? "All" : f === "available" ? "Available" : "Sold"}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 sm:gap-x-3">
        {shown.map((c) => (
          <button key={c.id} type="button" onClick={() => onOpen(c)} className="min-w-0 text-left">
            <div className="surface-raised p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.imageUrl} alt="" className="aspect-[3/4] w-full rounded-md object-contain" />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 px-0.5">
              <span
                className={`shrink-0 whitespace-nowrap rounded px-1.5 py-px text-[10px] font-bold uppercase leading-4 ${
                  c.status === "sold" ? "bg-slate-600 text-white" : "bg-emerald-400 text-[#04122b]"
                }`}
              >
                {c.status === "sold" ? "Sold" : "In stock"}
              </span>
              <span className="truncate text-[11px] text-slate-400">{c.cardNumber}</span>
            </div>
            <p className="mt-0.5 line-clamp-2 px-0.5 text-[13px] font-bold leading-tight text-white">{c.name}</p>
            {c.sale && (
              <p className="px-0.5 text-[12px] tabular-nums text-emerald-400">
                Sold for {formatMoney(c.sale.salePrice, CURRENCY)}
              </p>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function DemoApp() {
  const cards = useMemo(() => demoCards(), []);
  const [tab, setTab] = useState<Tab>("home");
  const [open, setOpen] = useState<Card | null>(null);
  const [gate, setGate] = useState(false);
  const locked = () => {
    setOpen(null);
    setGate(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-400/10 px-4 py-3">
        <p className="text-sm text-emerald-100">
          <span className="font-bold text-white">Demo</span> with sample products. Tap around, nothing is
          saved.
        </p>
        <Link href="/sign-up" className="btn-primary-sm">
          Start free
        </Link>
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={() => setTab("home")} className={tab === "home" ? "pill-active" : "pill"}>
          Dashboard
        </button>
        <button type="button" onClick={() => setTab("vault")} className={tab === "vault" ? "pill-active" : "pill"}>
          My Vault
        </button>
        <button type="button" onClick={locked} className="pill">
          Sell
        </button>
      </div>

      {tab === "home" ? (
        <NeonDashboard
          cards={cards}
          currency={CURRENCY}
          collectionId="demo"
          inventoryName="Trading Cards"
          switcher={<Switcher onLocked={locked} />}
          demo
        />
      ) : (
        <Vault cards={cards} onOpen={setOpen} onLocked={locked} />
      )}

      {open && <ProductSheet card={open} onClose={() => setOpen(null)} onLocked={locked} />}
      {gate && <SignUpDialog onClose={() => setGate(false)} />}
    </div>
  );
}
