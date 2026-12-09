"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { purchaseCard } from "@/lib/actions";
import { initialFormState, type FormState } from "@/lib/form-state";
import {
  isNextControlFlowError,
  isStaleDeploymentError,
  MAX_UPLOAD_BYTES,
  reportActionError,
  withFreshSession,
} from "@/lib/call-action";
import type { ItemCategory } from "@/lib/item-kinds";
import SubmitButton from "./SubmitButton";
import ItemFields from "./ItemFields";

export default function PurchaseForm({
  collectionId,
  categories,
  initialCategoryId,
  scan = true,
}: {
  collectionId: string;
  // false: the photo is just attached, nothing is read from it.
  scan?: boolean;
  // The user's own categories (always at least one).
  categories: ItemCategory[];
  initialCategoryId?: string;
}) {
  const { getToken } = useAuth();
  const category = categories.find((c) => c.id === initialCategoryId) ?? categories[0];
  const [isScanning, setIsScanning] = useState(false);
  const [state, formAction] = useActionState(
    async (prev: FormState, formData: FormData): Promise<FormState> => {
      const image = formData.get("image");
      if (image instanceof File && image.size > MAX_UPLOAD_BYTES) {
        return { error: "That photo is too large to upload. Please pick a smaller one." };
      }
      try {
        return await withFreshSession(getToken, () => purchaseCard(prev, formData), {
          retry: false,
        });
      } catch (err) {
        if (isNextControlFlowError(err)) throw err;
        if (isStaleDeploymentError(err)) {
          // Reloading would wipe what they typed, so let them choose when.
          return {
            error: "Vaulted Intl was just updated. Please reload the page, then add it again.",
          };
        }
        reportActionError(err, "purchaseCard");
        const detail = err instanceof Error ? err.message.slice(0, 60) : "unknown";
        return {
          error: `Couldn't save -- check your connection and tap Add again. (save: ${detail})`,
        };
      }
    },
    initialFormState
  );

  return (
    <form action={formAction} noValidate className="space-y-5">
      <input type="hidden" name="collectionId" value={collectionId} />
      <input type="hidden" name="categoryId" value={category?.id ?? ""} />
      <ItemFields
        initialKind={category?.style ?? "other"}
        scan={scan}
        onScanningChange={setIsScanning}
      />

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
        {isScanning ? "Scanning…" : "Add to Vault"}
      </SubmitButton>
    </form>
  );
}
