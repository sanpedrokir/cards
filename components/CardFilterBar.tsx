"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useTransition } from "react";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "available", label: "Available" },
  { value: "sold", label: "Sold" },
] as const;

const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "cost_high", label: "Cost: high to low" },
  { value: "cost_low", label: "Cost: low to high" },
  { value: "profit_high", label: "Profit: high to low", soldOnly: true },
  { value: "profit_low", label: "Profit: low to high", soldOnly: true },
];

export default function CardFilterBar({
  defaultQuery,
  defaultStatus,
  defaultCategory,
  categories,
  defaultSort,
  defaultFrom,
  defaultTo,
  soldView,
}: {
  defaultQuery: string;
  defaultStatus: string;
  defaultCategory: string;
  // Categories used in this inventory; the category row is hidden when empty.
  categories: Array<{ id: string; name: string }>;
  defaultSort: string;
  defaultFrom: string;
  defaultTo: string;
  // Sold / Deleted lists: profit sorting and the sale-date range.
  soldView: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  function updateParams(next: {
    status?: string;
    cat?: string;
    q?: string;
    sort?: string;
    from?: string;
    to?: string;
  }) {
    const params = new URLSearchParams(searchParams.toString());
    for (const key of ["sort", "from", "to"] as const) {
      const value = next[key];
      if (value === undefined) continue;
      if (value === "" || (key === "sort" && value === "newest")) params.delete(key);
      else params.set(key, value);
    }
    // Leaving the sold lists drops the sale-date range and profit sorting.
    if (next.status !== undefined && next.status !== "sold" && next.status !== "archived") {
      params.delete("from");
      params.delete("to");
      if (params.get("sort")?.startsWith("profit")) params.delete("sort");
    }
    if (next.cat !== undefined) {
      if (next.cat === "all") params.delete("cat");
      else params.set("cat", next.cat);
    }
    if (next.status !== undefined) {
      if (next.status === "all") params.delete("status");
      else params.set("status", next.status);
    }
    if (next.q !== undefined) {
      if (next.q === "") params.delete("q");
      else params.set("q", next.q);
    }
    // Changing the filter/search invalidates whatever page you were on.
    params.delete("page");
    const query = params.toString();
    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname);
    });
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
        >
          <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth={1.8} />
          <path d="m16 16 4 4" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
        </svg>
        <input
          type="search"
          placeholder="Search by name or brand…"
          defaultValue={defaultQuery}
          onChange={(e) => updateParams({ q: e.target.value })}
          className="input-field mt-0 rounded-full py-3 pl-11"
        />
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {FILTERS.map((filter) => {
          const active = defaultStatus === filter.value;
          return (
            <button
              key={filter.value}
              type="button"
              onClick={() => updateParams({ status: filter.value })}
              className={active ? "pill-active" : "pill"}
            >
              {filter.label}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="flex items-center gap-2 text-sm text-slate-300">
          Sort
          <select
            key={defaultSort}
            defaultValue={defaultSort}
            onChange={(e) => updateParams({ sort: e.target.value })}
            className="rounded-full border border-[#25336b] bg-[#0d1838] px-3 py-1.5 text-sm text-white"
          >
            {SORTS.filter((s) => soldView || !s.soldOnly).map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {soldView && (
        <div className="flex flex-wrap items-end gap-2 text-sm text-slate-300">
          <label className="flex flex-col gap-1">
            Sold from
            <input
              type="date"
              key={`from-${defaultFrom}`}
              defaultValue={defaultFrom}
              max={defaultTo || undefined}
              onChange={(e) => updateParams({ from: e.target.value })}
              className="rounded-lg border border-[#25336b] bg-[#0d1838] px-2.5 py-1.5 text-white"
            />
          </label>
          <label className="flex flex-col gap-1">
            to
            <input
              type="date"
              key={`to-${defaultTo}`}
              defaultValue={defaultTo}
              min={defaultFrom || undefined}
              onChange={(e) => updateParams({ to: e.target.value })}
              className="rounded-lg border border-[#25336b] bg-[#0d1838] px-2.5 py-1.5 text-white"
            />
          </label>
          {(defaultFrom || defaultTo) && (
            <button type="button" onClick={() => updateParams({ from: "", to: "" })} className="link-muted pb-2">
              Clear dates
            </button>
          )}
        </div>
      )}
      {categories.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {[{ id: "all", name: "All categories" }, ...categories].map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => updateParams({ cat: option.id })}
              className={defaultCategory === option.id ? "pill-active" : "pill"}
            >
              {option.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
