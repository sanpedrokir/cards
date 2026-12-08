"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useTransition } from "react";
import { ITEM_KINDS, KIND_INFO } from "@/lib/item-kinds";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "available", label: "Available" },
  { value: "sold", label: "Sold" },
] as const;

export default function CardFilterBar({
  defaultQuery,
  defaultStatus,
  defaultKind,
  kinds,
}: {
  defaultQuery: string;
  defaultStatus: string;
  defaultKind: string;
  // Kinds present in the collection; the type row is hidden when empty.
  kinds: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  function updateParams(next: { status?: string; kind?: string; q?: string }) {
    const params = new URLSearchParams(searchParams.toString());
    if (next.kind !== undefined) {
      if (next.kind === "all") params.delete("kind");
      else params.set("kind", next.kind);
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
      {kinds.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {[{ value: "all", label: "All types" }, ...ITEM_KINDS.filter((k) => kinds.includes(k) || k === defaultKind).map((k) => ({ value: k, label: KIND_INFO[k].plural }))].map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => updateParams({ kind: option.value })}
              className={defaultKind === option.value ? "pill-active" : "pill"}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
