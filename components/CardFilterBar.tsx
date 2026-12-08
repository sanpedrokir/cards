"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useTransition } from "react";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "available", label: "Available" },
  { value: "sold", label: "Sold" },
] as const;

export default function CardFilterBar({
  defaultQuery,
  defaultStatus,
  defaultCategory,
  categories,
}: {
  defaultQuery: string;
  defaultStatus: string;
  defaultCategory: string;
  // Categories used in this inventory; the category row is hidden when empty.
  categories: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  function updateParams(next: { status?: string; cat?: string; q?: string }) {
    const params = new URLSearchParams(searchParams.toString());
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
