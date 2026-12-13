"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { readSheet } from "read-excel-file/browser";
import { parseCsv, parseGrid, type ParseResult } from "@/lib/import-parse";
import { adminFindUserAction, adminImportAction, type AdminImportUser } from "@/lib/actions";

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  return String(v);
}

export default function AdminImport() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [user, setUser] = useState<AdminImportUser | null>(null);
  const [collectionId, setCollectionId] = useState("");
  const [fileName, setFileName] = useState("");
  const [grid, setGrid] = useState<string[][] | null>(null);
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function findUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(null);
    setUser(null);
    startTransition(async () => {
      const result = await adminFindUserAction(email);
      if (result.error || !result.user) return setError(result.error ?? "Not found.");
      setUser(result.user);
      setCollectionId(result.user.collections[0]?.id ?? "");
    });
  }

  async function pickFile(file: File | undefined) {
    setError(null);
    setDone(null);
    setGrid(null);
    setParsed(null);
    if (!file) return;
    setFileName(file.name);
    try {
      let rows: string[][];
      if (/\.csv$/i.test(file.name) || file.type === "text/csv") {
        rows = parseCsv(await file.text());
      } else if (/\.xlsx$/i.test(file.name)) {
        const sheet = await readSheet(file);
        rows = sheet.map((r) => r.map(cellText));
      } else {
        return setError("Pick an .xlsx or .csv file. (Old .xls files: open in Excel and save as .xlsx.)");
      }
      setGrid(rows);
      setParsed(parseGrid(rows));
    } catch {
      setError("Couldn't read that file. Is it a real Excel or CSV file?");
    }
  }

  function runImport() {
    if (!user || !grid) return;
    setConfirming(false);
    setError(null);
    startTransition(async () => {
      const result = await adminImportAction({ userId: user.userId, collectionId, grid });
      if (result.error) return setError(result.error);
      const inv = user.collections.find((c) => c.id === collectionId)?.name ?? "the inventory";
      setDone(
        `Imported ${result.count} products into ${user.email}'s "${inv}".` +
          (result.skipped ? ` ${result.skipped} rows with problems were skipped.` : "")
      );
      setGrid(null);
      setParsed(null);
      setFileName("");
      router.refresh();
    });
  }

  const inventory = user?.collections.find((c) => c.id === collectionId);
  const soldCount = parsed?.rows.filter((r) => r.sold).length ?? 0;

  return (
    <div className="surface space-y-5 p-5">
      {/* 1. User */}
      <form onSubmit={findUser} className="space-y-2">
        <label htmlFor="import-email" className="text-sm font-semibold text-white">
          1. User&apos;s email
        </label>
        <div className="flex gap-2">
          <input
            id="import-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="input-field mt-0 flex-1"
            required
          />
          <button type="submit" disabled={isPending} className="btn-primary-sm">
            Find
          </button>
        </div>
      </form>

      {user && (
        <>
          {/* 2. Inventory */}
          <div className="space-y-2">
            <label htmlFor="import-inv" className="text-sm font-semibold text-white">
              2. Inventory
            </label>
            <select
              id="import-inv"
              value={collectionId}
              onChange={(e) => setCollectionId(e.target.value)}
              className="input-field mt-0"
            >
              {user.collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.count} products)
                </option>
              ))}
            </select>
          </div>

          {/* 3. File */}
          <div className="space-y-2">
            <p className="text-sm font-semibold text-white">3. Spreadsheet</p>
            <label className="btn-secondary w-full cursor-pointer">
              {fileName || "Choose .xlsx or .csv file"}
              <input
                type="file"
                accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                onChange={(e) => {
                  void pickFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </>
      )}

      {parsed && (
        <div className="space-y-3">
          {parsed.missingColumns.length > 0 ? (
            <p className="notice-error">
              Missing column: {parsed.missingColumns.join(", ")}. Check the header row matches the template.
            </p>
          ) : (
            <>
              <p className="text-sm text-white">
                <span className="font-bold text-emerald-400">{parsed.rows.length} products ready</span> (
                {parsed.rows.length - soldCount} in stock, {soldCount} sold)
                {parsed.problems.length > 0 && (
                  <span className="text-rose-400"> · {parsed.problems.length} rows have problems and will be skipped</span>
                )}
              </p>
              {parsed.problems.length > 0 && (
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg bg-rose-500/10 p-3 text-xs text-rose-200">
                  {parsed.problems.slice(0, 100).map((p, i) => (
                    <li key={i}>
                      Row {p.line}: {p.message}
                    </li>
                  ))}
                </ul>
              )}
              {parsed.rows.length > 0 && (
                <div className="max-h-72 overflow-auto rounded-lg border border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#0d1838] text-slate-300">
                      <tr>
                        <th className="p-2">Product</th>
                        <th className="p-2">Cost</th>
                        <th className="p-2">Bought</th>
                        <th className="p-2">Revenue</th>
                        <th className="p-2">Sold</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-slate-200">
                      {parsed.rows.slice(0, 50).map((r, i) => (
                        <tr key={i}>
                          <td className="max-w-40 truncate p-2">{r.name}</td>
                          <td className="p-2 tabular-nums">{r.cost}</td>
                          <td className="p-2">{r.purchaseDate ?? "—"}</td>
                          <td className="p-2 tabular-nums">{r.revenue ?? ""}</td>
                          <td className="p-2">{r.sold ? (r.saleDate ?? "—") : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {parsed.rows.length > 50 && (
                    <p className="p-2 text-center text-xs text-slate-400">…and {parsed.rows.length - 50} more</p>
                  )}
                </div>
              )}
              {parsed.rows.length > 0 && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setConfirming(true)}
                  className="btn-primary w-full"
                >
                  {isPending ? "Importing…" : `Import ${parsed.rows.length} products`}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {error && <p className="notice-error">{error}</p>}
      {done && <p className="notice-success">{done}</p>}

      {confirming && user && parsed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setConfirming(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="surface w-full max-w-sm p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-white">Import {parsed.rows.length} products?</h2>
            <p className="mt-2 text-sm text-slate-300">
              They&apos;ll be added to <b>{user.email}</b>&apos;s &quot;{inventory?.name}&quot; inventory
              right away. You can remove the whole import later from this page.
            </p>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setConfirming(false)} className="btn-secondary flex-1">
                Cancel
              </button>
              <button type="button" onClick={runImport} className="btn-primary flex-1">
                Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
