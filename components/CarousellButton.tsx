"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setListedAction } from "@/lib/actions";

// Carousell runs a separate site per country; pick it from the inventory's
// currency, defaulting to Singapore.
const CAROUSELL_SITES: Record<string, string> = {
  SGD: "https://www.carousell.sg",
  MYR: "https://www.carousell.com.my",
  HKD: "https://www.carousell.com.hk",
};

// Copies a ready-made listing, marks the item as listed and opens
// Carousell's sell page, where the user pastes it and adds the photo.
export default function CarousellButton({
  cardId,
  listingText,
  listedAt,
  currency,
}: {
  cardId: string;
  currency: string;
  listingText: string;
  listedAt?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  async function copyText() {
    try {
      await navigator.clipboard.writeText(listingText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  function handleSell() {
    // Open the window first, while the tap still counts as a user action.
    window.open(`${CAROUSELL_SITES[currency] ?? CAROUSELL_SITES.SGD}/sell`, "_blank", "noopener");
    void copyText();
    startTransition(() => setListedAction(cardId, true));
  }

  const listedDate = listedAt
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(listedAt))
    : null;

  return (
    <div className="surface space-y-3 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Sell on Carousell</h2>
        {listedDate && (
          <span className="rounded bg-orange-500 px-1.5 py-px text-[10px] font-bold uppercase leading-4 tracking-wide text-white">
            Listed {listedDate}
          </span>
        )}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        We copy the title and description for you and open Carousell. Add your
        photo, paste the text, set your price and post.
      </p>
      <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">
        {listingText}
      </pre>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleSell}
          disabled={isPending}
          className="inline-flex items-center rounded-full bg-[#d2232a] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-60"
        >
          Sell on Carousell
        </button>
        <button type="button" onClick={copyText} className="link-muted text-sm">
          Copy text only
        </button>
        {listedDate && (
          <Link
            href={`/cards/${cardId}/sell?channel=Carousell`}
            className="inline-flex items-center rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-950 shadow-sm hover:brightness-110"
          >
            Sold on Carousell
          </Link>
        )}
        {listedDate && (
          <button
            type="button"
            disabled={isPending}
            onClick={() => startTransition(() => setListedAction(cardId, false))}
            className="link-muted text-sm"
          >
            Unmark listed
          </button>
        )}
      </div>
      {copied && (
        <p className="text-sm text-emerald-600 dark:text-emerald-400">
          Copied! Paste it into your Carousell listing.
        </p>
      )}
    </div>
  );
}
