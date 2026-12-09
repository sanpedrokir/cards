"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useAuth } from "@clerk/nextjs";
import { MAX_UPLOAD_BYTES, scanCardPhoto } from "@/lib/call-action";
import { formatDate, todayIso } from "@/lib/format";
import { MAX_PICKED_BYTES, shrinkPhoto } from "@/lib/shrink-image";
import { KIND_INFO, itemNoun, type ItemKind } from "@/lib/item-kinds";
import CardImage from "./CardImage";

// The photo (Upload/Scan), name, purchase price and details of a new item.
// Used by Add Item and by the trade-in part of the Sell page. Every input is
// named `${prefix}field` so it can sit inside another form (e.g. "trade_name").
export default function ItemFields({
  prefix = "",
  initialKind,
  scan = true,
  priceRequired = false,
  detailsOpen = true,
  onScanningChange,
}: {
  prefix?: string;
  initialKind: ItemKind;
  // false: the photo is just attached, nothing is read from it.
  scan?: boolean;
  priceRequired?: boolean;
  // Whether "More details" starts open (a scan opens it either way).
  detailsOpen?: boolean;
  onScanningChange?: (scanning: boolean) => void;
}) {
  const { getToken } = useAuth();
  const p = (field: string) => `${prefix}${field}`;
  // The scan can switch this when it sees a card or another kind of item.
  const [kind, setKind] = useState<ItemKind>(initialKind);
  const info = KIND_INFO[kind];
  const noun = itemNoun(kind);
  const [isScanning, startScan] = useTransition();
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  useEffect(() => {
    onScanningChange?.(isScanning);
  }, [isScanning, onScanningChange]);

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
  // Fields that hold a value from a *previous* scan (not typed by the user),
  // so a re-scan can clear stale values without touching typed input.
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

  function clearPhoto(message: string) {
    const input = imageInputRef.current;
    if (input) input.value = "";
    setFileName(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setScanError(message);
  }

  async function handleFileChange() {
    const input = imageInputRef.current;
    const picked = input?.files?.[0];
    setScanError(null);
    setScanNotice(null);

    if (picked && picked.size > MAX_PICKED_BYTES) {
      clearPhoto("That file is too large to be a photo. Please pick a smaller one.");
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
      // Shrinking didn't help (e.g. a HEIC the browser can't decode).
      clearPhoto(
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
    <>
      <input type="hidden" name={p("kind")} value={kind} />
      <input type="hidden" name={p("cropBox")} value={cropBox} />
      <fieldset className="min-w-0 space-y-4">
        <div>
          <span className="label-field">Photo</span>
          <div className="mt-1 flex items-center gap-3">
            <label
              htmlFor={p("image")}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-amber-600 px-4 py-2 text-sm font-semibold text-amber-950 shadow-sm shadow-amber-500/25 transition-all hover:brightness-105"
            >
              {scan ? "Upload/Scan" : "Add photo"}
            </label>
            <input
              ref={imageInputRef}
              id={p("image")}
              name={p("image")}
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
            <p className="mt-2 text-sm text-emerald-600 dark:text-emerald-400">{scanNotice}</p>
          )}
        </div>

        <div>
          <label htmlFor={p("name")} className="label-field">
            {info.nameLabel} *
          </label>
          <input
            ref={nameRef}
            id={p("name")}
            name={p("name")}
            type="text"
            placeholder={info.namePlaceholder}
            className="input-field"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor={p("purchasePrice")} className="label-field">
              Purchase Price{priceRequired ? " *" : ""}
            </label>
            <input
              id={p("purchasePrice")}
              name={p("purchasePrice")}
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              className="input-field"
            />
          </div>
          <div>
            <span className="label-field">Purchase Date</span>
            <div className="mt-1 flex h-[46px] w-full items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-base text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
              {formatDate(todayIso())}
            </div>
          </div>
        </div>
      </fieldset>

      <details ref={detailsRef} open={detailsOpen} className="group rounded-xl border border-slate-200 dark:border-white/10">
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
          More details (optional)
        </summary>
        <fieldset className="min-w-0 space-y-4 px-4 pb-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor={p("category")} className="label-field">
                {info.category.label}
              </label>
              <input
                ref={categoryRef}
                id={p("category")}
                name={p("category")}
                type="text"
                placeholder={info.category.placeholder}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor={p("series")} className="label-field">
                {info.series.label}
              </label>
              <input
                ref={seriesRef}
                id={p("series")}
                name={p("series")}
                type="text"
                placeholder={info.series.placeholder}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label htmlFor={p("cardNumber")} className="label-field">
              {info.cardNumber.label}
            </label>
            <input
              ref={cardNumberRef}
              id={p("cardNumber")}
              name={p("cardNumber")}
              type="text"
              placeholder={info.cardNumber.placeholder}
              className="input-field"
            />
          </div>

          <div className={info.graded ? "grid grid-cols-2 gap-4" : ""}>
            <div>
              <label htmlFor={p("grade")} className="label-field">
                {info.grade.label}
              </label>
              <input
                ref={gradeRef}
                id={p("grade")}
                name={p("grade")}
                type="text"
                placeholder={info.grade.placeholder}
                className="input-field"
              />
            </div>
            <div className={info.graded ? "" : "hidden"}>
              <label htmlFor={p("gradingCompany")} className="label-field">
                Grading Company
              </label>
              <input
                ref={gradingCompanyRef}
                id={p("gradingCompany")}
                name={p("gradingCompany")}
                type="text"
                placeholder="e.g. PSA, BGS"
                className="input-field"
              />
            </div>
          </div>

          <div className={info.graded ? "" : "hidden"}>
            <label htmlFor={p("certNumber")} className="label-field">
              Cert / Serial # (PSA)
            </label>
            <input
              ref={certNumberRef}
              id={p("certNumber")}
              name={p("certNumber")}
              type="text"
              placeholder="Only for graded slabs"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor={p("notes")} className="label-field">
              Notes
            </label>
            <textarea id={p("notes")} name={p("notes")} rows={3} className="input-field" />
          </div>
        </fieldset>
      </details>
    </>
  );
}
