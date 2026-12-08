import { requirePageUserId } from "@/lib/auth-helpers";
import { getCollectionContext, getCollectionLimit } from "@/lib/collections";
import { getCategories, readCollectionSummaries } from "@/lib/store";
import CollectionManager from "@/components/CollectionManager";
import CategoryManager from "@/components/CategoryManager";

export default async function CollectionsPage() {
  const userId = await requirePageUserId();
  const [all, { active }, limit, categories] = await Promise.all([
    readCollectionSummaries(userId),
    getCollectionContext(userId),
    getCollectionLimit(userId),
    getCategories(userId),
  ]);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div>
        <h1 className="page-title">Inventories</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Each inventory keeps its own items, sales, profit and budget. Switch
          between them from any page.
        </p>
      </div>

      <CollectionManager
        collections={all.map(({ collection, cardCount }) => ({
          id: collection.id,
          name: collection.name,
          cardCount,
          iconUrl: collection.iconUrl,
        }))}
        activeId={active.id}
        limit={limit}
      />

      <CategoryManager
        categories={categories.map(({ id, name, itemCount }) => ({ id, name, itemCount }))}
      />
    </div>
  );
}
