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
        triggerLabel={archived ? "Restore" : "Archive"}
        triggerClassName="mt-3 block w-full text-center text-sm font-medium text-slate-300 underline-offset-2 hover:underline"
        title={archived ? "Restore this product?" : "Archive this product?"}
        message={
          archived
            ? `"${cardName}" will show in your Sold list again.`
            : `"${cardName}" will be hidden from My Vault but still counts in Revenue, P/L and the Sales Trend. You can restore it from Archived any time.`
        }
        confirmLabel={archived ? "Restore" : "Archive"}
      />
    </form>
  );
}
