import Link from "next/link";
import { requirePageUserId } from "@/lib/auth-helpers";
import { countCardsInCollection } from "@/lib/store";
import { getCardLimit, withActiveCollection } from "@/lib/collections";
import CollectionSwitcher from "@/components/CollectionSwitcher";
import PurchaseForm from "@/components/PurchaseForm";
import { toItemKind } from "@/lib/item-kinds";

export default async function NewCardPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const { kind } = await searchParams;
  const userId = await requirePageUserId();
  // Sold cards still count towards the free cap (see insertCard).
  const [{ collections, active, data: cardCount }, cardLimit] = await Promise.all([
    withActiveCollection(userId, (id) => countCardsInCollection(userId, id)),
    getCardLimit(userId),
  ]);
  const atCardLimit = cardLimit !== null && cardCount >= cardLimit;

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <CollectionSwitcher collections={collections} activeId={active.id} />
      <div className="flex items-center gap-2">
        <Link href="/cards" className="link-muted">
          ← Back
        </Link>
      </div>
      <h1 className="page-title">Add to Vault</h1>

      <div className="surface p-5">
        {atCardLimit ? (
          <div className="space-y-3 text-center">
            <p className="font-semibold text-slate-900 dark:text-white">Item limit reached</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Free accounts can add up to {cardLimit} items per collection. Subscribe to add
              more to {active.name}.
            </p>
            <Link href="/pricing" className="btn-primary w-full">
              Subscribe
            </Link>
          </div>
        ) : (
          <PurchaseForm collectionId={active.id} initialKind={toItemKind(kind)} />
        )}
      </div>
    </div>
  );
}
