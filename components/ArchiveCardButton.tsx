"use client";

import { setCardArchivedAction } from "@/lib/actions";
import ConfirmSubmitButton from "./ConfirmSubmitButton";

// Sold products are archived instead of deleted, so sales history is kept.
export default function ArchiveCardButton({
  cardId,
  cardName,
  archived,
}: {
  cardId: string;
  cardName: string;
  archived: boolean;
}) {
  return (
    <form action={setCardArchivedAction.bind(null, cardId, !archived)}>
      <ConfirmSubmitButton
        triggerLabel={archived ? "Restore" : "Delete"}
        triggerClassName={
          archived
            ? "mt-3 block w-full text-center text-sm font-medium text-slate-300 underline-offset-2 hover:underline"
            : "mt-3 block w-full text-center text-sm font-medium text-rose-400 underline-offset-2 hover:underline"
        }
        title={archived ? "Restore this product?" : "Delete this product?"}
        message={
          archived
            ? `"${cardName}" will show in your Sold list again.`
            : `"${cardName}" will be removed from My Vault. Your Revenue, P/L, Sales Trend and CSV export keep this sale. You can restore it from Deleted any time.`
        }
        confirmLabel={archived ? "Restore" : "Delete"}
        danger={!archived}
      />
    </form>
  );
}
