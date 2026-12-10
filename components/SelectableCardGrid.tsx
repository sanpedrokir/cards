"use client";

import { useState, useTransition } from "react";
import type { Card } from "@/lib/types";
import { bulkCardsAction } from "@/lib/actions";
import CardTile from "./CardTile";

type Mode = "archive" | "restore";

const COPY: Record<Mode, { button: string; done: string; title: (n: string) => string; message: string }> = {
  // Deleting sold products only tidies My Vault: the sales stay in the
  // dashboard, the Sales Trend and the CSV export.
  archive: {
    button: "Delete",
    done: "deleted",
    title: (n) => `Delete ${n}?`,
    message:
      "They will be removed from My Vault. Your Revenue, P/L, Sales Trend and CSV export keep these sales. You can restore them from Deleted any time.",
  },
  restore: {
    button: "Restore",
    done: "restored",
    title: (n) => `Restore ${n}?`,
    message: "They will show in your Sold list again.",
  },
};

const plural = (n: number) => `${n.toLocaleString()} ${n === 1 ? "product" : "products"}`;

// The My Vault grid. With a `mode` (Sold: delete, which archives;
// Deleted list: restore) it offers Select: tick products, or "Select all" for
// every product matching the current filter (all pages), then confirm.
export default function SelectableCardGrid({
  cards,
  currency,
  totalCount,
  mode,
  collectionId,
  categoryId,
  query,
  from,
  to,
}: {
  cards: Card[];
  currency: string;
  totalCount: number;
  mode: Mode | null;
  collectionId: string;
  categoryId: string;
  query: string;
  // Sale-date range of the list, so "Select all" means the same products.
  from: string | null;
  to: string | null;
}) {
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [all, setAll] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const count = all ? totalCount : picked.size;
  const copy = mode ? COPY[mode] : null;

  function reset() {
    setSelecting(false);
    setPicked(new Set());
    setAll(false);
    setConfirming(false);
  }

  function toggle(id: string) {
    if (all) return;
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function run() {
    if (!mode || !copy) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await bulkCardsAction({
          op: mode,
          collectionId,
          ids: [...picked],
          all,
          categoryId,
          query,
          from,
          to,
        });
        if (result.error) {
          setError(result.error);
          setConfirming(false);
          return;
        }
        reset();
        setNotice(`${plural(result.count ?? 0)} ${copy.done}.`);
      } catch {
        setError("Couldn't finish. Please check your connection and try again.");
        setConfirming(false);
      }
    });
  }

  return (
    <div className="space-y-3">
      {notice && !selecting && <p className="notice-success">{notice}</p>}
      {error && <p className="notice-error">{error}</p>}

      {mode && copy && cards.length > 0 && (
        <div className="flex min-h-9 flex-wrap items-center gap-2">
          {!selecting ? (
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setError(null);
                setSelecting(true);
              }}
              className="pill"
            >
              Select
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setAll(!all);
                  setPicked(new Set());
                }}
                className={all ? "pill-active" : "pill"}
              >
                {all ? "Clear" : `Select all ${totalCount.toLocaleString()}`}
              </button>
              <span className="text-sm text-slate-300">{count.toLocaleString()} selected</span>
              <div className="ml-auto flex items-center gap-2">
                <button type="button" onClick={reset} className="pill">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={count === 0}
                  onClick={() => setConfirming(true)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-40 ${
                    mode === "archive"
                      ? "bg-rose-500 text-white hover:bg-rose-600"
                      : "bg-emerald-400 text-emerald-950 hover:bg-emerald-300"
                  }`}
                >
                  {copy.button}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 sm:gap-x-3 md:grid-cols-5 lg:grid-cols-6">
        {cards.map((card) => {
          const checked = all || picked.has(card.id);
          return (
            <div key={card.id} className="relative min-w-0">
              <CardTile card={card} currency={currency} />
              {selecting && (
                <button
                  type="button"
                  onClick={() => toggle(card.id)}
                  aria-pressed={checked}
                  aria-label={`${checked ? "Unselect" : "Select"} ${card.name}`}
                  className={`absolute inset-0 z-10 rounded-lg transition-colors ${
                    checked ? "bg-emerald-400/15 ring-2 ring-emerald-400" : "bg-black/10"
                  }`}
                >
                  <span
                    className={`absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                      checked ? "border-emerald-400 bg-emerald-400 text-emerald-950" : "border-white/80 bg-black/40"
                    }`}
                  >
                    {checked && (
                      <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
                        <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {confirming && copy && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !isPending && setConfirming(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-[#12212b]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {copy.title(plural(count))}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{copy.message}</p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirming(false)}
                className="btn-secondary flex-1 px-4 py-2"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={run}
                className={`flex-1 ${mode === "archive" ? "btn-danger" : "btn-primary"}`}
              >
                {isPending ? "Please wait…" : copy.button}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
