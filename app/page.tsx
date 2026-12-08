import { requirePageUserId } from "@/lib/auth-helpers";
import { readAllCollections } from "@/lib/store";
import { getCollectionContext } from "@/lib/collections";
import { getMonthlySummary, getTotals } from "@/lib/calculations";
import { formatMoney } from "@/lib/format";
import DashboardHero from "@/components/DashboardHero";
import CurrencyEditor from "@/components/CurrencyEditor";
import InventoryWorthPill from "@/components/InventoryWorthPill";
import PaginatedSalesTable from "@/components/PaginatedSalesTable";
import CollectionSwitcher from "@/components/CollectionSwitcher";
import MonthlySummary from "@/components/MonthlySummary";

// Refreshing every card's eBay worth from the dashboard can take a while.
export const maxDuration = 60;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const userId = await requirePageUserId();
  const [allCollections, { collections, active }] = await Promise.all([
    readAllCollections(userId),
    getCollectionContext(userId),
  ]);
  const db = allCollections.find((c) => c.collection.id === active.id)!.db;
  const { investment, cards } = db;
  const { checkout } = await searchParams;
  const justSubscribed = checkout === "success";

  const totals = getTotals(db);
  const months = getMonthlySummary(cards);
  const currency = investment?.currency ?? "SGD";
  const soldCards = cards
    .filter((c) => c.status === "sold" && c.sale)
    .sort((a, b) => (a.sale!.saleDate < b.sale!.saleDate ? 1 : -1));

  return (
    <div className="space-y-6">
      <CollectionSwitcher collections={collections} activeId={active.id} />

      {justSubscribed && (
        <p className="notice-success text-center">
          Subscribed! If you don&apos;t see your receipt email, please check
          your spam/junk folder.
        </p>
      )}

      {allCollections.length > 1 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            All inventories
          </h2>
          <div className="surface overflow-hidden border-0">
            {allCollections.map(({ collection, db: collectionDb }) => {
              const t = getTotals(collectionDb);
              const cur = collectionDb.investment?.currency ?? "SGD";
              return (
                <div key={collection.id} className="space-y-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {collection.name}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs text-slate-500 dark:text-slate-400 sm:grid-cols-4">
                    <div>
                      <dt>Price paid</dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(t.totalCost, cur)}
                      </dd>
                    </div>
                    <div>
                      <dt>Sales</dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(t.totalSales, cur)}
                      </dd>
                    </div>
                    <div>
                      <dt>Profit</dt>
                      <dd
                        className={`mt-0.5 text-sm font-semibold tabular-nums ${
                          t.totalProfit >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {formatMoney(t.totalProfit, cur)}
                      </dd>
                    </div>
                    <div>
                      <dt>Items</dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                        {collectionDb.cards.length}
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {cards.length === 0 && (
        <p className="text-center text-sm text-slate-900 dark:text-white">
          Welcome to Vaulted Intl! Record your first purchase to get started.
        </p>
      )}

      <DashboardHero
        name={active.name}
        totals={totals}
        currency={currency}
        worthPill={
          <InventoryWorthPill
            collectionId={active.id}
            value={formatMoney(totals.inventoryEstimate, currency)}
            updatedAt={totals.inventoryEstimatedAt}
          />
        }
        currencyPill={<CurrencyEditor collectionId={active.id} currency={currency} />}
      />

      <MonthlySummary months={months} currency={currency} />

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Sales{allCollections.length > 1 ? ` — ${active.name}` : ""}
          </h2>
        </div>

        {soldCards.length === 0 ? (
          <p className="surface-dashed p-6">No sales yet.</p>
        ) : (
          <PaginatedSalesTable
            soldCards={soldCards}
            currency={currency}
            totalProfit={totals.totalProfit}
          />
        )}
      </div>

      <p className="pt-2 text-center text-xs text-slate-400 dark:text-slate-500">
        <a href="mailto:vaultedsup@gmail.com" className="hover:text-amber-700 dark:hover:text-amber-400">
          Contact Vaulted Intl Support
        </a>
      </p>
    </div>
  );
}
