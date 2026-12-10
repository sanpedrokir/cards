"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { sellCard } from "@/lib/actions";
import { initialFormState, type FormState } from "@/lib/form-state";
import {
  isNextControlFlowError,
  isStaleDeploymentError,
  MAX_UPLOAD_BYTES,
  reportActionError,
  withFreshSession,
} from "@/lib/call-action";
import type { ItemKind } from "@/lib/item-kinds";
import { formatMoney, formatDate, todayIso, SALE_CHANNELS } from "@/lib/format";
import type { Card } from "@/lib/types";
import SubmitButton from "./SubmitButton";
import CardImage from "./CardImage";
import ItemFields from "./ItemFields";

export default function SellPickerForm({
  cards,
  currency,
  collectionId,
  tradeKind,
}: {
  cards: Card[];
  currency: string;
  collectionId: string;
  // Which fields the traded-in item starts with (the scan can switch it).
  tradeKind: ItemKind;
}) {
  const { getToken } = useAuth();
  const [trade, setTrade] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [state, formAction] = useActionState(
    async (prev: FormState, formData: FormData): Promise<FormState> => {
      const image = formData.get("trade_image");
      if (image instanceof File && image.size > MAX_UPLOAD_BYTES) {
        return { error: "That photo is too large to upload. Please pick a smaller one." };
      }
      try {
        return await withFreshSession(getToken, () => sellCard(prev, formData), {
          retry: false,
        });
      } catch (err) {
        if (isNextControlFlowError(err)) throw err;
        if (isStaleDeploymentError(err)) {
          return {
            error: "Vaulted Intl was just updated. Please reload the page, then try again.",
          };
        }
        reportActionError(err, "sellCard");
        const detail = err instanceof Error ? err.message.slice(0, 60) : "unknown";
        return { error: `Couldn't save -- check your connection and try again. (save: ${detail})` };
      }
    },
    initialFormState
  );
  const [selectedCardId, setSelectedCardId] = useState("");
  const selectedCard = cards.find((c) => c.id === selectedCardId);

  return (
    <form action={formAction} noValidate className="space-y-5">
      <input type="hidden" name="collectionId" value={collectionId} />
      <input type="hidden" name="trade" value={trade ? "1" : ""} />
      <div>
        <label htmlFor="cardId" className="label-field">
          Product *
        </label>
        <select
          id="cardId"
          name="cardId"
          required
          value={selectedCardId}
          onChange={(e) => setSelectedCardId(e.target.value)}
          className="input-field"
        >
          <option value="" disabled>
            Select a product
          </option>
          {cards.map((card) => (
            <option key={card.id} value={card.id}>
              {card.name} · {formatMoney(card.purchasePrice, currency)}
            </option>
          ))}
        </select>

        {selectedCard?.imageUrl && (
          <div className="mt-2">
            <CardImage
              src={selectedCard.imageUrl}
              alt={selectedCard.name}
              className="h-20 w-16 rounded-lg border border-slate-200 dark:border-white/10"
            />
          </div>
        )}
      </div>


      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="salePrice" className="label-field">
            Sale Amount *
          </label>
          <input
            id="salePrice"
            name="salePrice"
            type="number"
            step="0.01"
            min="0"
            required
            className="input-field"
          />
        </div>
        <div>
          <span className="label-field">
            Sale Date
          </span>
          <div className="mt-1 flex h-[46px] w-full items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-base text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
            {formatDate(todayIso())}
          </div>
        </div>
      </div>

      {trade ? (
        <div className="space-y-4 rounded-xl border border-emerald-400/40 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold text-slate-900 dark:text-white">Product you received</p>
            <button
              type="button"
              onClick={() => setTrade(false)}
              className="text-sm text-slate-500 underline dark:text-slate-400"
            >
              Cancel trade
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Scan or enter the product you got in exchange. It&apos;s added to your vault like a new
            purchase.
          </p>
          <ItemFields
            prefix="trade_"
            initialKind={tradeKind}
            priceRequired
            detailsOpen={false}
            onScanningChange={setIsScanning}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setTrade(true)}
          className="flex w-full items-center gap-3 rounded-2xl border-2 border-emerald-400/70 bg-emerald-400/10 p-4 text-left shadow-[0_0_18px_rgba(46,240,138,0.18)] transition hover:bg-emerald-400/20 active:scale-[0.99]"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-2xl font-bold text-[#04121f]">
            ⇄
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold text-slate-900 dark:text-white">Trade Product</span>
            <span className="block text-sm text-slate-600 dark:text-slate-300">
              Swapped it for another product? Tap to add what you received.
            </span>
          </span>
          <span aria-hidden className="text-xl text-emerald-400">›</span>
        </button>
      )}

      <div>
        <label htmlFor="notes" className="label-field">
          Comment <span className="text-slate-400">(optional)</span>
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          className="input-field"
        />
      </div>

      <details className="group rounded-xl border border-slate-200 dark:border-white/10">
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
          More details (optional)
        </summary>
        <fieldset className="space-y-4 px-4 pb-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="buyer" className="label-field">
                Buyer
              </label>
              <input
                id="buyer"
                name="buyer"
                type="text"
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="channel" className="label-field">
                Marketplace / Channel
              </label>
              <select
                id="channel"
                name="channel"
                defaultValue=""
                className="input-field"
              >
                <option value="" disabled>
                  Select...
                </option>
                {SALE_CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fees" className="label-field">
              Other Fees <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="fees"
              name="fees"
              type="number"
              step="0.01"
              min="0"
              className="input-field"
            />
          </div>
        </fieldset>
      </details>

      {state?.error && (
        <p className="notice-error">
          {state.error}
          {state.upgrade && (
            <>
              {" "}
              <Link href="/pricing" className="font-semibold underline">
                Subscribe
              </Link>
            </>
          )}
        </p>
      )}

      <SubmitButton className="w-full" disabled={isScanning}>
        {isScanning ? "Scanning…" : trade ? "Confirm Trade" : "Confirm Sale"}
      </SubmitButton>
    </form>
  );
}
