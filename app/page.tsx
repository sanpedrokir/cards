import { auth } from "@clerk/nextjs/server";
import { requirePageUserId } from "@/lib/auth-helpers";
import Landing from "@/components/Landing";
import { getCards, getInvestment } from "@/lib/store";
import { withActiveCollection } from "@/lib/collections";
import CollectionSwitcher from "@/components/CollectionSwitcher";
import NeonDashboard from "@/components/NeonDashboard";

export const maxDuration = 60;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  // Signed-out visitors see the public landing page instead of a sign-in box.
  if (!(await auth()).userId) return <Landing />;
  const userId = await requirePageUserId();
  // Only the selected inventory is shown, so only its data is loaded.
  const { collections, active, data: db } = await withActiveCollection(userId, async (id) => {
    const [investment, cards] = await Promise.all([getInvestment(userId, id), getCards(userId, id)]);
    return { investment, cards };
  });
  const { investment, cards } = db;
  const { checkout } = await searchParams;
  const justSubscribed = checkout === "success";

  return (
    <div className="space-y-5">
      {justSubscribed && (
        <p className="notice-success text-center">
          Subscribed! If you don&apos;t see your receipt email, please check
          your spam/junk folder.
        </p>
      )}

      <NeonDashboard
        cards={cards}
        currency={investment?.currency ?? "SGD"}
        collectionId={active.id}
        inventoryName={active.name}
        switcher={
          <>
            <CollectionSwitcher collections={collections} activeId={active.id} />
            {cards.length === 0 && (
              <p className="text-center text-sm text-white">
                Welcome to Vaulted Intl! Tap + to record your first product.
              </p>
            )}
          </>
        }
      />

      <p className="pt-2 text-center text-xs text-slate-500">
        <a href="mailto:vaultedsup@gmail.com" className="hover:text-amber-400">
          Contact Vaulted Intl Support
        </a>
      </p>
    </div>
  );
}
