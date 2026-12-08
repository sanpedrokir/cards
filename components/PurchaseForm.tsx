"use client";

import Link from "next/link";
import { useActionState, useRef, useState, useTransition } from "react";
import { useAuth } from "@clerk/nextjs";
import {
  purchaseCard,
  addCategoryAction,
  checkEbayPriceForQuery,
  type EbayPriceEstimate,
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
import { KIND_INFO, itemNoun, type ItemCategory } from "@/lib/item-kinds";
import SubmitButton from "./SubmitButton";
import CardImage from "./CardImage";

export default function PurchaseForm({
  collectionId,
  categories: initialCategories,
  initialCategoryId,
}: {
  collectionId: string;
  // The user's own categories (always at least one).
  categories: ItemCategory[];
  initialCategoryId?: string;
}) {
  const { getToken } = useAuth();
  const [categories, setCategories] = useState(initialCategories);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [isAddingCategory, startAddCategory] = useTransition();
  const [categoryId, setCategoryId] = useState(
    categories.some((c) => c.id === initialCategoryId) ? initialCategoryId! : categories[0]?.id
  );
  const category = categories.find((c) => c.id === categoryId) ?? categories[0];

  function handleAddCategory() {
    const name = newCategoryName.trim();
    if (!name) return;
    startAddCategory(async () => {
      const result = await addCategoryAction(name);
      if (result.error || !result.category) {
        setCategoryError(result.error ?? "Couldn't add that category.");
        return;
      }
      const added = result.category;
      setCategories((prev) => [...prev, added]);
      setCategoryId(added.id);
      setNewCategoryName("");
      setCategoryError(null);
      setAddingCategory(false);
      setEbayResult(null);
    });
  }
  // The category's style picks the field labels and scan prompt.
  const kind = category?.style ?? "other";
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
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  // Tracks which fields currently hold a value from a *previous* scan (as
  // opposed to something the user typed themselves), so a re-scan can clear
  // stale auto-filled values without ever touching user-typed input.
  const autoFilledRef = useRef<Set<string>>(new Set());

  const [ebayResult, setEbayResult] = useState<EbayPriceEstimate | null>(null);
  const [isCheckingEbay, startEbayCheck] = useTransition();

  function handleCheckEbay() {
    const name = nameRef.current?.value ?? "";
    startEbayCheck(async () => {
      const result = await checkEbayPriceForQuery(
        name,
        gradingCompanyRef.current?.value,
        gradeRef.current?.value,
        kind,
        categoryRef.current?.value
      );
      setEbayResult(result);
    });
  }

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

    startScan(async () => {
      const result = await scanCardPhoto(getToken, file, kind);

      if (result.error) {
        setScanError(result.code ? `${result.error} (scan ${result.code})` : result.error);
        return;
      }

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
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="collectionId" value={collectionId} />
      <input type="hidden" name="categoryId" value={category?.id ?? ""} />
      <fieldset className="min-w-0 space-y-4">
        <div>
          <span className="label-field">Category</span>
          <div role="radiogroup" aria-label="Category" className="mt-1 flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={c.id === category?.id}
                onClick={() => {
                  setCategoryId(c.id);
                  setEbayResult(null);
                }}
                className={c.id === category?.id ? "pill-active" : "pill"}
              >
                {c.name}
              </button>
            ))}
            {!addingCategory && (
              <button
                type="button"
                onClick={() => setAddingCategory(true)}
                className="pill border border-dashed border-slate-300 dark:border-white/20"
              >
                + New
              </button>
            )}
          </div>
          {addingCategory && (
            <div className="mt-2 flex items-center gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  // Enter adds the category instead of submitting the item.
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCategory();
                  }
                  if (e.key === "Escape") setAddingCategory(false);
                }}
                maxLength={30}
                autoFocus
                aria-label="New category name"
                placeholder="e.g. Handbags, Sneakers"
                className="input-field mt-0 py-2"
              />
              <button
                type="button"
                onClick={handleAddCategory}
                disabled={isAddingCategory}
                className="btn-primary-sm shrink-0"
              >
                {isAddingCategory ? "Adding…" : "Add"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingCategory(false);
                  setCategoryError(null);
                }}
                className="link-muted shrink-0"
              >
                Cancel
              </button>
            </div>
          )}
          {categoryError && (
            <p className="mt-1 text-sm text-rose-600 dark:text-rose-400">{categoryError}</p>
          )}
        </div>

        <div>
          <span className="label-field">
            Photo
          </span>
          <div className="mt-1 flex items-center gap-3">
            <label
              htmlFor="image"
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-amber-600 px-4 py-2 text-sm font-semibold text-amber-950 shadow-sm shadow-amber-500/25 transition-all hover:brightness-105"
            >
              Upload/Scan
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
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            Take a photo with your camera, or upload one from a scanner app --
            we&apos;ll automatically fill in the fields below.
          </p>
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

        <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                eBay Market Check
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                See if you&apos;re paying a fair price.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCheckEbay}
              disabled={isCheckingEbay}
              className="btn-chip"
            >
              {isCheckingEbay ? "Checking…" : "Check eBay Price"}
            </button>
          </div>

          {ebayResult?.error && (
            <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">{ebayResult.error}</p>
          )}

          {ebayResult && !ebayResult.error && (
            <div className="mt-3 space-y-3">
              {ebayResult.recommendedPrice !== undefined && (
                <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/40">
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    Typical market price
                  </p>
                  <p className="text-lg font-semibold text-emerald-800 dark:text-emerald-300">
                    {formatMoney(ebayResult.recommendedPrice, ebayResult.currency ?? "USD")}
                  </p>
                  <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-400/80">
                    Based on {ebayResult.listings.length} similar active eBay listing
                    {ebayResult.listings.length === 1 ? "" : "s"}. Guideline only.
                  </p>
                </div>
              )}

              <ul className="space-y-1.5 text-sm">
                {ebayResult.listings.map((listing, i) => (
                  <li key={i}>
                    <a
                      href={listing.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-white/5"
                    >
                      <span className="min-w-0 truncate text-slate-600 dark:text-slate-300">
                        {listing.title}
                      </span>
                      <span className="shrink-0 font-medium text-slate-900 dark:text-white">
                        {formatMoney(listing.price, listing.currency)}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
            {info.graded && (
            <div>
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

          {info.graded && (
          <div>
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

      <SubmitButton className="w-full">Add to {category?.name ?? "Vault"}</SubmitButton>
    </form>
  );
}
