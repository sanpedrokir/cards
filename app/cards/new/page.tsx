import Link from "next/link";
import { requirePageUserId } from "@/lib/auth-helpers";
import { countCardsInCollection, ensureCategory, getCategories } from "@/lib/store";
import { getCardLimit, withActiveCollection } from "@/lib/collections";
import CollectionSwitcher from "@/components/CollectionSwitcher";
import PurchaseForm from "@/components/PurchaseForm";

export default async function NewCardPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const userId = await requirePageUserId();
  // Sold cards still count towards the free cap (see insertCard).
  const [{ collections, active, data: cardCount }, cardLimit, categories] = await Promise.all([
    withActiveCollection(userId, (id) => countCardsInCollection(userId, id)),
    getCardLimit(userId),
    getCategories(userId),
  ]);
  const atCardLimit = cardLimit !== null && cardCount >= cardLimit;
  // Comics & collectibles inventories file items under "Collectibles", which
  // uses the collectible fields and scan prompt.
  const isCards = active.kind !== "other";
  const formCategories = isCards
    ? categories.filter((c) => c.style === "card").concat(categories.filter((c) => c.style !== "card"))
    : [await ensureCategory(userId, "Collectibles", "other")];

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
              Free accounts can add up to {cardLimit} items per inventory. Subscribe to add
              more to {active.name}.
            </p>
            <Link href="/pricing" className="btn-primary w-full">
              Subscribe
            </Link>
          </div>
        ) : (
          <PurchaseForm
            collectionId={active.id}
            categories={formCategories.map(({ id, name, style }) => ({ id, name, style }))}
            initialCategoryId={isCards ? category : undefined}
          />
        )}
      </div>
    </div>
  );
}
