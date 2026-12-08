import { requirePageUserId } from "@/lib/auth-helpers";
import { getCards, getInvestment } from "@/lib/store";
import { withActiveCollection } from "@/lib/collections";
import { getMonthlySummary, getTotals } from "@/lib/calculations";
import { formatMoney } from "@/lib/format";
import DashboardHero from "@/components/DashboardHero";
import CurrencyEditor from "@/components/CurrencyEditor";
import PaginatedSalesTable from "@/components/PaginatedSalesTable";
import CollectionSwitcher from "@/components/CollectionSwitcher";
import MonthlySummary from "@/components/MonthlySummary";

export const maxDuration = 60;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const userId = await requirePageUserId();
  // Only the selected inventory is shown, so only its data is loaded.
  const { collections, active, data: db } = await withActiveCollection(userId, async (id) => {
    const [investment, cards] = await Promise.all([getInvestment(userId, id), getCards(userId, id)]);
    return { investment, cards };
  });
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

      {cards.length === 0 && (
        <p className="text-center text-sm text-slate-900 dark:text-white">
          Welcome to Vaulted Intl! Record your first purchase to get started.
        </p>
      )}

      <DashboardHero
        name={active.name}
        totals={totals}
        currency={currency}
        currencyPill={<CurrencyEditor collectionId={active.id} currency={currency} />}
      />

      <MonthlySummary months={months} currency={currency} />

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Sales{collections.length > 1 ? ` — ${active.name}` : ""}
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
