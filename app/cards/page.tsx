import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePageUserId } from "@/lib/auth-helpers";
import {
  getInvestment,
  getCardsPage,
  getCategoriesInCollection,
  countArchived,
  CARD_SORTS,
  type CardSort,
} from "@/lib/store";
import { formatMoney } from "@/lib/format";
import { withActiveCollection } from "@/lib/collections";
import CollectionSwitcher from "@/components/CollectionSwitcher";
import SelectableCardGrid from "@/components/SelectableCardGrid";
import CardFilterBar from "@/components/CardFilterBar";
import ExportCsvButton from "@/components/ExportCsvButton";

const PAGE_SIZE = 12;

export const maxDuration = 60;

// 1 2 3 … 9 10 style page list: always first, last and the current page's neighbours.
function pageNumbers(current: number, total: number): Array<number | "…"> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const keep = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((n) => keep.add(n));
  if (current >= total - 2) [total - 3, total - 2, total - 1].forEach((n) => keep.add(n));
  const nums = [...keep].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: Array<number | "…"> = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
}

export default async function CardsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    cat?: string;
    q?: string;
    page?: string;
    sort?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const {
    status: statusParam = "all",
    cat: catParam,
    q = "",
    page: pageParam,
    sort: sortParam,
    from: fromParam,
    to: toParam,
  } = await searchParams;
  const status = ["available", "sold", "archived"].includes(statusParam) ? statusParam : "all";
  const soldView = status === "sold" || status === "archived";
  // Profit sorting and the sale-date range only make sense for sold products.
  const sort: CardSort =
    CARD_SORTS.includes(sortParam as CardSort) && (soldView || !sortParam!.startsWith("profit"))
      ? (sortParam as CardSort)
      : "newest";
  const isoDate = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const from = soldView ? isoDate(fromParam) : null;
  const to = soldView ? isoDate(toParam) : null;
  // Category ids are UUIDs; anything else means "all".
  const cat = catParam && /^[0-9a-f-]{36}$/i.test(catParam) ? catParam : "all";
  const userId = await requirePageUserId();
  const page = Math.max(1, Number(pageParam) || 1);
  const query = q.trim().toLowerCase();

  const {
    collections,
    active,
    data: [investment, { cards, totalCount, revenue, profit }, usedCategories, archivedCount],
  } = await withActiveCollection(userId, (id) =>
    Promise.all([
      getInvestment(userId, id),
      getCardsPage(userId, id, { status, categoryId: cat, query, page, pageSize: PAGE_SIZE, sort, from, to }),
      getCategoriesInCollection(userId, id),
      countArchived(userId, id),
    ])
  );
  const currency = investment?.currency ?? "SGD";
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  // A stale link to a page that no longer exists (e.g. after deleting cards)
  // would otherwise show an empty list with "Showing 25–24".
  if (page > pageCount && totalCount > 0) redirect(pageHref(pageCount));
  const firstShown = (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(totalCount, firstShown + cards.length - 1);

  function pageHref(p: number) {
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (cat !== "all") params.set("cat", cat);
    if (q) params.set("q", q);
    if (sort !== "newest") params.set("sort", sort);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `/cards?${qs}` : "/cards";
  }

  return (
    <div className="space-y-5">
      <CollectionSwitcher collections={collections} activeId={active.id} />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h1 className="page-title whitespace-nowrap">My Vault</h1>
        <div className="flex items-start gap-2 whitespace-nowrap">
          <ExportCsvButton />
          <Link href="/cards/new" prefetch={true} className="btn-primary-sm">
            <span className="text-base leading-none">+</span> Add Product
          </Link>
        </div>
      </div>

      <CardFilterBar
        defaultQuery={q}
        defaultStatus={status}
        defaultCategory={cat}
        defaultSort={sort}
        defaultFrom={from ?? ""}
        defaultTo={to ?? ""}
        soldView={soldView}
        // Only offer a category filter once the inventory uses more than one.
        categories={usedCategories.length > 1 || cat !== "all" ? usedCategories : []}
      />

      {status === "archived" && (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-white">Deleted sold products ({archivedCount})</h2>
          <Link href="/cards?status=sold" className="link-muted">
            ← Back to Sold
          </Link>
        </div>
      )}
      {status === "sold" && archivedCount > 0 && (
        <p className="text-right text-sm">
          <Link href="/cards?status=archived" className="link-muted">
            Deleted ({archivedCount}) →
          </Link>
        </p>
      )}

      {soldView && (from || to) && totalCount > 0 && (
        <div className="surface grid grid-cols-3 gap-2 p-3 text-center">
          <div>
            <p className="text-xs text-slate-400">Sold</p>
            <p className="font-bold tabular-nums text-white">{totalCount.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Revenue</p>
            <p className="font-bold tabular-nums text-white">{formatMoney(revenue, currency)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">P/L</p>
            <p className={`font-bold tabular-nums ${profit >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
              {profit < 0 ? "−" : ""}
              {formatMoney(Math.abs(profit), currency)}
            </p>
          </div>
        </div>
      )}

      {cards.length === 0 ? (
        <p className="surface-dashed p-8">Nothing found.</p>
      ) : (
        <>
          <SelectableCardGrid
            // A new filter or page starts a fresh selection.
            key={`${status}|${cat}|${query}|${page}|${sort}|${from}|${to}`}
            cards={cards}
            currency={currency}
            totalCount={totalCount}
            mode={status === "sold" ? "archive" : status === "archived" ? "restore" : null}
            collectionId={active.id}
            categoryId={cat}
            query={query}
            from={from}
            to={to}
          />

          <nav aria-label="Pagination" className="space-y-2 pt-2">
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              Showing {firstShown}–{lastShown} of {totalCount}{" "}
              {totalCount === 1 ? "product" : "products"}
            </p>
            {pageCount > 1 && (
              <div className="flex items-center justify-center gap-1">
                {page > 1 ? (
                  <Link href={pageHref(page - 1)} prefetch={false} className="pager-btn" aria-label="Previous page">
                    ←
                  </Link>
                ) : (
                  <span className="pager-btn pager-btn-off" aria-hidden="true">←</span>
                )}
                {pageNumbers(page, pageCount).map((n, i) =>
                  n === "…" ? (
                    <span key={`gap-${i}`} className="px-1 text-sm text-slate-500">…</span>
                  ) : n === page ? (
                    <span key={n} aria-current="page" className="pager-btn pager-btn-active">
                      {n}
                    </span>
                  ) : (
                    <Link key={n} href={pageHref(n)} prefetch={false} className="pager-btn">
                      {n}
                    </Link>
                  )
                )}
                {page < pageCount ? (
                  <Link href={pageHref(page + 1)} prefetch={false} className="pager-btn" aria-label="Next page">
                    →
                  </Link>
                ) : (
                  <span className="pager-btn pager-btn-off" aria-hidden="true">→</span>
                )}
              </div>
            )}
          </nav>
        </>
      )}
    </div>
  );
}
