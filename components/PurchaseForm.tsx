"use client";

import Link from "next/link";
import { useActionState, useRef, useState, useTransition } from "react";
import { useAuth } from "@clerk/nextjs";
import {
  purchaseCard,
} from "@/lib/actions";
import { initialFormState, type FormState } from "@/lib/form-state";
import {
  isNextControlFlowError,
  isStaleDeploymentError,
  MAX_UPLOAD_BYTES,
  reportActionError,
  scanCardPhoto,
  withFreshSession,
} from "@/lib/call-action";
import { formatMoney, formatDate, todayIso } from "@/lib/format";
import { MAX_PICKED_BYTES, shrinkPhoto } from "@/lib/shrink-image";
import { KIND_INFO, itemNoun, type ItemCategory, type ItemKind } from "@/lib/item-kinds";
import SubmitButton from "./SubmitButton";
import CardImage from "./CardImage";

export default function PurchaseForm({
  collectionId,
  categories: initialCategories,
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
  const categories = initialCategories;
  const category = categories.find((c) => c.id === initialCategoryId) ?? categories[0];
  // The category's style picks the field labels and scan prompt.
  // The scan can switch this when it sees a card or another kind of item.
  const [kind, setKind] = useState<ItemKind>(category?.style ?? "other");
  const info = KIND_INFO[kind];
  const noun = itemNoun(kind);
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
  const [isScanning, startScan] = useTransition();
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLInputElement>(null);
  const seriesRef = useRef<HTMLInputElement>(null);
  const cardNumberRef = useRef<HTMLInputElement>(null);
  const gradeRef = useRef<HTMLInputElement>(null);
  const gradingCompanyRef = useRef<HTMLInputElement>(null);
  const certNumberRef = useRef<HTMLInputElement>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  // The card's position found by the scan, sent with the save so the server
  // can crop without asking the AI again.
  const [cropBox, setCropBox] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  // Tracks which fields currently hold a value from a *previous* scan (as
  // opposed to something the user typed themselves), so a re-scan can clear
  // stale auto-filled values without ever touching user-typed input.
  const autoFilledRef = useRef<Set<string>>(new Set());

  const fieldRefs = {
    name: nameRef,
    category: categoryRef,
    series: seriesRef,
    cardNumber: cardNumberRef,
    grade: gradeRef,
    gradingCompany: gradingCompanyRef,
    certNumber: certNumberRef,
  } as const;

  async function handleFileChange() {
    const input = imageInputRef.current;
    const picked = input?.files?.[0];
    setScanError(null);
    setScanNotice(null);

    if (picked && picked.size > MAX_PICKED_BYTES) {
      if (input) input.value = "";
      setFileName(null);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setScanError("That file is too large to be a photo. Please pick a smaller one.");
      return;
    }

    // Shrink big camera photos on the phone, then swap the shrunk copy into
    // the input so the form submit uploads it too, not just the scan.
    const file = picked ? await shrinkPhoto(picked) : undefined;
    if (input && picked && file && file !== picked) {
      try {
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
      } catch {
        // Browser won't let us replace the file; the original is submitted.
      }
    }

    if (file && file.size > MAX_UPLOAD_BYTES) {
      // Shrinking didn't help (e.g. a HEIC the browser can't decode); this
      // would be rejected by the host before reaching our code.
      if (input) input.value = "";
      setFileName(null);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setScanError(
        "That photo is too large to upload. Please take it again or pick a JPEG photo (on iPhone, set Camera Format to \"Most Compatible\")."
      );
      return;
    }

    setCropBox("");
    setFileName(file?.name ?? null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
    if (!file) return;

    // Clear only fields that came from a previous scan -- never clobber
    // something the user typed in by hand.
    for (const key of autoFilledRef.current) {
      const ref = fieldRefs[key as keyof typeof fieldRefs];
      if (ref?.current) ref.current.value = "";
    }
    autoFilledRef.current.clear();
    if (!scan) return;

    startScan(async () => {
      // "auto": the scan decides whether it's a card or another item.
      const result = await scanCardPhoto(getToken, file, "auto");

      if (result.error) {
        setScanError(result.code ? `${result.error} (scan ${result.code})` : result.error);
        return;
      }

      if (result.kind) setKind(result.kind);
      setCropBox(result.cropBox ?? "");
      for (const key of Object.keys(fieldRefs) as (keyof typeof fieldRefs)[]) {
        const value = result[key];
        const ref = fieldRefs[key];
        if (value && ref.current) {
          ref.current.value = value;
          autoFilledRef.current.add(key);
        }
      }

      if (detailsRef.current) detailsRef.current.open = true;
      setScanNotice("Verify details before saving!");
    });
  }

  return (
    <form action={formAction} noValidate className="space-y-5">
      <input type="hidden" name="collectionId" value={collectionId} />
      <input type="hidden" name="categoryId" value={category?.id ?? ""} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="cropBox" value={cropBox} />
      <fieldset className="min-w-0 space-y-4">
        <div>
          <span className="label-field">
            Photo
          </span>
          <div className="mt-1 flex items-center gap-3">
            <label
              htmlFor="image"
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-amber-600 px-4 py-2 text-sm font-semibold text-amber-950 shadow-sm shadow-amber-500/25 transition-all hover:brightness-105"
            >
              {scan ? "Upload/Scan" : "Add photo"}
            </label>
            <input
              ref={imageInputRef}
              id="image"
              name="image"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="sr-only"
            />
            <span className="min-w-0 truncate text-sm text-slate-500 dark:text-slate-400">
              {fileName ?? "No file chosen"}
            </span>
          </div>
          {previewUrl && (
            <div className="mt-2">
              <CardImage
                src={previewUrl}
                alt={`Selected ${noun} photo`}
                className="h-24 w-20 rounded-xl"
              />
            </div>
          )}
          {scan && (
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              Take a photo with your camera, or upload one from a scanner app --
              we&apos;ll automatically fill in the fields below.
            </p>
          )}
          {isScanning && (
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Scanning…</p>
          )}
          {scanError && (
            <p className="mt-2 text-sm text-rose-600 dark:text-rose-400">{scanError}</p>
          )}
          {scanNotice && !scanError && (
            <p className="mt-2 text-sm text-emerald-600 dark:text-emerald-400">
              {scanNotice}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="name" className="label-field">
            {info.nameLabel} *
          </label>
          <input
            ref={nameRef}
            id="name"
            name="name"
            type="text"
            required
            placeholder={info.namePlaceholder}
            className="input-field"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="purchasePrice" className="label-field">
              Purchase Price
            </label>
            <input
              id="purchasePrice"
              name="purchasePrice"
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              className="input-field"
            />
          </div>
          <div>
            <span className="label-field">
              Purchase Date
            </span>
            <div className="mt-1 flex h-[46px] w-full items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-base text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
              {formatDate(todayIso())}
            </div>
          </div>
        </div>

      </fieldset>

      <details ref={detailsRef} open className="group rounded-xl border border-slate-200 dark:border-white/10">
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
          More details (optional)
        </summary>
        <fieldset className="min-w-0 space-y-4 px-4 pb-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="category" className="label-field">
                {info.category.label}
              </label>
              <input
                ref={categoryRef}
                id="category"
                name="category"
                type="text"
                placeholder={info.category.placeholder}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="series" className="label-field">
                {info.series.label}
              </label>
              <input
                ref={seriesRef}
                id="series"
                name="series"
                type="text"
                placeholder={info.series.placeholder}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cardNumber" className="label-field">
              {info.cardNumber.label}
            </label>
            <input
              ref={cardNumberRef}
              id="cardNumber"
              name="cardNumber"
              type="text"
              placeholder={info.cardNumber.placeholder}
              className="input-field"
            />
          </div>

          <div className={info.graded ? "grid grid-cols-2 gap-4" : ""}>
            <div>
              <label htmlFor="grade" className="label-field">
                {info.grade.label}
              </label>
              <input
                ref={gradeRef}
                id="grade"
                name="grade"
                type="text"
                placeholder={info.grade.placeholder}
                className="input-field"
              />
            </div>
            {(
            <div className={info.graded ? "" : "hidden"}>
              <label htmlFor="gradingCompany" className="label-field">
                Grading Company
              </label>
              <input
                ref={gradingCompanyRef}
                id="gradingCompany"
                name="gradingCompany"
                type="text"
                placeholder="e.g. PSA, BGS"
                className="input-field"
              />
            </div>
            )}
          </div>

          {(
          <div className={info.graded ? "" : "hidden"}>
            <label htmlFor="certNumber" className="label-field">
              Cert / Serial # (PSA)
            </label>
            <input
              ref={certNumberRef}
              id="certNumber"
              name="certNumber"
              type="text"
              placeholder="Only for graded slabs"
              className="input-field"
            />
          </div>
          )}

          <div>
            <label htmlFor="notes" className="label-field">
              Notes
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={3}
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
        {isScanning ? "Scanning…" : "Add to Vault"}
      </SubmitButton>
    </form>
  );
}
