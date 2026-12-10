import "server-only";
import { randomUUID } from "node:crypto";
import { cache } from "react";
import { sql, pool } from "./db";
import { styleForName, toItemKind, type ItemCategory } from "./item-kinds";
import type { Card, Collection, CollectionData, Database, Investment, Sale } from "./types";

export const DEFAULT_COLLECTION_NAME = "My Collection";

function toNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

function toOptionalNumber(value: unknown): number | undefined {
  return value === null || value === undefined ? undefined : toNumber(value);
}

// "" for a blank date (purchase/sale dates may be left blank by imports).
function toIsoDate(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function toIsoTimestamp(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapInvestment(row: any): Investment {
  return {
    amount: toNumber(row.amount),
    currency: row.currency,
    date: toIsoDate(row.investment_date),
    notes: row.notes ?? undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapCard(row: any): Card {
  const card: Card = {
    id: row.id,
    kind: toItemKind(row.kind),
    categoryId: row.category_id ?? undefined,
    categoryName: row.category_name ?? undefined,
    name: row.name,
    purchasePrice: toNumber(row.purchase_price),
    estimatedValue: toOptionalNumber(row.estimated_value),
    estimatedAt: row.estimated_at ? toIsoTimestamp(row.estimated_at) : undefined,
    purchaseDate: toIsoDate(row.purchase_date),
    category: row.category ?? undefined,
    series: row.series ?? undefined,
    cardNumber: row.card_number ?? undefined,
    grade: row.grade ?? undefined,
    gradingCompany: row.grading_company ?? undefined,
    certNumber: row.cert_number ?? undefined,
    quantity: row.quantity ?? undefined,
    notes: row.notes ?? undefined,
    imageUrl: row.image_url ?? undefined,
    thumbUrl: row.thumb_url ?? undefined,
    status: row.status,
    createdAt: toIsoTimestamp(row.created_at),
    collectionId: row.collection_id ?? undefined,
    archivedAt: row.archived_at ? toIsoTimestamp(row.archived_at) : undefined,
  };

  if (row.status === "sold" && row.sale_price !== null) {
    const sale: Sale = {
      salePrice: toNumber(row.sale_price),
      saleDate: toIsoDate(row.sale_date),
      buyer: row.buyer ?? undefined,
      channel: row.channel ?? undefined,
      fees: toOptionalNumber(row.fees),
      notes: row.sale_notes ?? undefined,
    };
    card.sale = sale;
  }

  return card;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapCollection(row: any): Collection {
  return {
    id: row.id,
    name: row.name,
    createdAt: toIsoTimestamp(row.created_at),
    iconUrl: row.icon_url ?? undefined,
    kind: row.kind === "other" ? "other" : "card",
    shareToken: row.share_token ?? undefined,
  };
}

// Sets (or, with null, clears) a collection's picture. Returns the previous
// picture URL so the caller can delete the old file.
export async function setCollectionIcon(
  userId: string,
  collectionId: string,
  iconUrl: string | null
): Promise<{ ok: false } | { ok: true; previous?: string }> {
  const rows = await sql`
    SELECT icon_url FROM collections WHERE id = ${collectionId} AND user_id = ${userId}
  `;
  if (rows.length === 0) return { ok: false };
  await sql`
    UPDATE collections SET icon_url = ${iconUrl}
    WHERE id = ${collectionId} AND user_id = ${userId}
  `;
  return { ok: true, previous: rows[0].icon_url ?? undefined };
}

// Every user always has at least one collection. A user's first visit after
// collections shipped (or a brand-new user) creates "My Collection" and
// adopts any cards / budget they already had from before collections
// existed, in one transaction. The advisory lock stops two simultaneous
// first requests (e.g. two tabs) from each creating their own default.
// cache(): the several helpers that each need the user's collections during
// one request share a single query instead of repeating it.
export const ensureCollections = cache(async function ensureCollections(
  userId: string
): Promise<Collection[]> {
  const rows = await sql`
    SELECT * FROM collections WHERE user_id = ${userId} ORDER BY created_at, id
  `;
  if (rows.length > 0) return rows.map(mapCollection);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [userId]);

    const existing = await client.query(
      "SELECT * FROM collections WHERE user_id = $1 ORDER BY created_at, id",
      [userId]
    );
    if (existing.rows.length > 0) {
      await client.query("COMMIT");
      return existing.rows.map(mapCollection);
    }

    const id = randomUUID();
    const created = await client.query(
      "INSERT INTO collections (id, user_id, name) VALUES ($1, $2, $3) RETURNING *",
      [id, userId, DEFAULT_COLLECTION_NAME]
    );
    await client.query(
      "UPDATE cards SET collection_id = $1 WHERE user_id = $2 AND collection_id IS NULL",
      [id, userId]
    );
    await client.query(
      "UPDATE investment SET collection_id = $1 WHERE user_id = $2 AND collection_id IS NULL",
      [id, userId]
    );
    await client.query("COMMIT");
    return created.rows.map(mapCollection);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
});

// Free plan: 1 inventory and 50 items in total (across all inventories, so
// older free accounts that still have 2 inventories get 50 overall).
export const FREE_COLLECTION_LIMIT = 1;
export const FREE_ITEM_LIMIT = 50;

export type CreateCollectionResult =
  | { ok: true; id: string }
  | { ok: false; reason: "limit-reached" };

// `maxCollections` is null for unlimited. The count and the insert happen
// under the same per-user lock as ensureCollections/deleteCollection, so two
// simultaneous requests can't both slip past the limit.
export async function createCollection(
  userId: string,
  name: string,
  maxCollections: number | null,
  kind: "card" | "other" = "card"
): Promise<CreateCollectionResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [userId]);

    if (maxCollections !== null) {
      const count = await client.query(
        "SELECT COUNT(*)::int AS n FROM collections WHERE user_id = $1",
        [userId]
      );
      if (count.rows[0].n >= maxCollections) {
        await client.query("ROLLBACK");
        return { ok: false, reason: "limit-reached" };
      }
    }

    const id = randomUUID();
    await client.query(
      "INSERT INTO collections (id, user_id, name, kind) VALUES ($1, $2, $3, $4)",
      [id, userId, name, kind]
    );
    await client.query("COMMIT");
    return { ok: true, id };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function renameCollection(
  userId: string,
  collectionId: string,
  name: string
): Promise<boolean> {
  const rows = await sql`
    UPDATE collections SET name = ${name}
    WHERE id = ${collectionId} AND user_id = ${userId}
    RETURNING id
  `;
  return rows.length > 0;
}

export type DeleteCollectionResult =
  | { ok: true; imageUrls: string[] }
  | { ok: false; reason: "not-found" | "last-collection" };

// Deletes the collection together with every card and the budget in it.
// A user must always keep at least one collection.
export async function deleteCollection(
  userId: string,
  collectionId: string
): Promise<DeleteCollectionResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [userId]);

    const owned = await client.query(
      "SELECT id FROM collections WHERE user_id = $1",
      [userId]
    );
    if (!owned.rows.some((r) => r.id === collectionId)) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "not-found" };
    }
    if (owned.rows.length <= 1) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "last-collection" };
    }

    const icon = await client.query(
      "SELECT icon_url FROM collections WHERE user_id = $1 AND id = $2",
      [userId, collectionId]
    );
    const images = await client.query(
      "SELECT image_url, thumb_url FROM cards WHERE user_id = $1 AND collection_id = $2 AND (image_url IS NOT NULL OR thumb_url IS NOT NULL)",
      [userId, collectionId]
    );
    await client.query("DELETE FROM cards WHERE user_id = $1 AND collection_id = $2", [
      userId,
      collectionId,
    ]);
    await client.query("DELETE FROM investment WHERE user_id = $1 AND collection_id = $2", [
      userId,
      collectionId,
    ]);
    await client.query("DELETE FROM collections WHERE user_id = $1 AND id = $2", [
      userId,
      collectionId,
    ]);
    await client.query("COMMIT");
    return {
      ok: true,
      imageUrls: [
        ...images.rows.flatMap((r) => [r.image_url, r.thumb_url]),
        icon.rows[0]?.icon_url,
      ].filter((u): u is string => typeof u === "string"),
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Permanently removes everything stored for a user (cards, budgets,
// collections, subscription record) in one transaction, and returns the image
// URLs so the caller can clean up the blobs. Safe to run again if a later
// step of account deletion failed.
export async function deleteAllUserData(userId: string): Promise<string[]> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [userId]);

    const images = await client.query(
      "SELECT image_url, thumb_url FROM cards WHERE user_id = $1 AND (image_url IS NOT NULL OR thumb_url IS NOT NULL)",
      [userId]
    );
    const icons = await client.query(
      "SELECT icon_url FROM collections WHERE user_id = $1 AND icon_url IS NOT NULL",
      [userId]
    );
    await client.query("DELETE FROM cards WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM investment WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM collections WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM item_categories WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM subscriptions WHERE user_id = $1", [userId]);
    await client.query("COMMIT");

    return [
      ...images.rows.flatMap((r) => [r.image_url, r.thumb_url]),
      ...icons.rows.map((r) => r.icon_url),
    ].filter((u): u is string => typeof u === "string");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function getInvestment(
  userId: string,
  collectionId: string
): Promise<Investment | null> {
  const rows = await sql`
    SELECT * FROM investment WHERE user_id = ${userId} AND collection_id = ${collectionId}
  `;
  return rows.length ? mapInvestment(rows[0]) : null;
}

export async function getCards(userId: string, collectionId: string): Promise<Card[]> {
  const rows = await sql`
    SELECT * FROM cards
    WHERE user_id = ${userId} AND collection_id = ${collectionId}
    ORDER BY created_at DESC
  `;
  return rows.map(mapCard);
}

// Every collection the user owns, each with its own budget and cards, for
// the dashboard's per-collection totals. Two queries total regardless of how
// many collections there are.
export async function readAllCollections(userId: string): Promise<CollectionData[]> {
  // All three reads go out together (one round trip, not two in a row).
  const [collectionRows, cardRows, investmentRows] = await Promise.all([
    sql`SELECT * FROM collections WHERE user_id = ${userId} ORDER BY created_at, id`,
    sql`SELECT * FROM cards WHERE user_id = ${userId} ORDER BY created_at DESC`,
    sql`SELECT * FROM investment WHERE user_id = ${userId}`,
  ]);

  // First visit ever (or since collections shipped): create + adopt the
  // default collection, then read again so the adopted rows are included.
  if (collectionRows.length === 0) {
    await ensureCollections(userId);
    return readAllCollections(userId);
  }
  const collections = collectionRows.map(mapCollection);

  return collections.map((collection) => {
    const investmentRow = investmentRows.find((r) => r.collection_id === collection.id);
    return {
      collection,
      db: {
        investment: investmentRow ? mapInvestment(investmentRow) : null,
        cards: cardRows.filter((r) => r.collection_id === collection.id).map(mapCard),
      },
    };
  });
}

// Collections page: names, pictures and card counts only, without pulling
// every card row (and its columns) just to count them.
export async function readCollectionSummaries(
  userId: string
): Promise<{ collection: Collection; cardCount: number }[]> {
  const [collectionRows, countRows] = await Promise.all([
    sql`SELECT * FROM collections WHERE user_id = ${userId} ORDER BY created_at, id`,
    sql`SELECT collection_id, COUNT(*)::int AS n FROM cards WHERE user_id = ${userId} GROUP BY collection_id`,
  ]);
  if (collectionRows.length === 0) {
    await ensureCollections(userId);
    return readCollectionSummaries(userId);
  }
  return collectionRows.map((row) => ({
    collection: mapCollection(row),
    cardCount: countRows.find((r) => r.collection_id === row.id)?.n ?? 0,
  }));
}

export const CARD_SORTS = ["newest", "oldest", "cost_high", "cost_low", "profit_high", "profit_low"] as const;
export type CardSort = (typeof CARD_SORTS)[number];

export interface CardsPageOptions {
  status: string;
  categoryId: string; // "all" or an item_categories id
  query: string;
  page: number;
  pageSize: number;
  sort: CardSort;
  // Sale-date range (YYYY-MM-DD, inclusive); null = open-ended.
  from: string | null;
  to: string | null;
}

export interface CardsPageResult {
  cards: Card[];
  totalCount: number;
  // Totals over every matching product (all pages), for the sold views.
  revenue: number;
  profit: number;
}

export async function getCardsPage(
  userId: string,
  collectionId: string,
  { status, categoryId, query, page, pageSize, sort, from, to }: CardsPageOptions
): Promise<CardsPageResult> {
  const offset = (Math.max(1, page) - 1) * pageSize;
  // Escape LIKE wildcards so searching "100%" or "a_b" matches literally.
  const likeQuery = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  // Sold lists date by the sale; the others by when the product was added.
  const bySale = status === "sold" || status === "archived";

  const [rows, countRows] = await Promise.all([
    sql`
      SELECT * FROM cards
      WHERE user_id = ${userId} AND collection_id = ${collectionId}
        AND (CASE WHEN ${status} = 'archived' THEN archived_at IS NOT NULL
             ELSE archived_at IS NULL AND (${status} = 'all' OR status = ${status}) END)
        AND (${categoryId} = 'all' OR category_id::text = ${categoryId})
        AND (${query} = '' OR name ILIKE ${likeQuery} OR category ILIKE ${likeQuery})
        AND (${from}::date IS NULL OR sale_date >= ${from}::date)
        AND (${to}::date IS NULL OR sale_date <= ${to}::date)
      ORDER BY
        CASE WHEN ${sort} = 'cost_high' THEN purchase_price END DESC NULLS LAST,
        CASE WHEN ${sort} = 'cost_low' THEN purchase_price END ASC NULLS LAST,
        CASE WHEN ${sort} = 'profit_high' THEN sale_price - purchase_price - COALESCE(fees, 0) END DESC NULLS LAST,
        CASE WHEN ${sort} = 'profit_low' THEN sale_price - purchase_price - COALESCE(fees, 0) END ASC NULLS LAST,
        CASE WHEN ${sort} = 'oldest' AND ${bySale} THEN sale_date END ASC NULLS LAST,
        CASE WHEN ${sort} = 'oldest' THEN created_at END ASC,
        CASE WHEN ${bySale} THEN sale_date END DESC NULLS LAST,
        created_at DESC
      LIMIT ${pageSize} OFFSET ${offset}
    `,
    sql`
      SELECT COUNT(*) AS total,
             COALESCE(SUM(sale_price), 0) AS revenue,
             COALESCE(SUM(sale_price - purchase_price - COALESCE(fees, 0)), 0) AS profit
      FROM cards
      WHERE user_id = ${userId} AND collection_id = ${collectionId}
        AND (CASE WHEN ${status} = 'archived' THEN archived_at IS NOT NULL
             ELSE archived_at IS NULL AND (${status} = 'all' OR status = ${status}) END)
        AND (${categoryId} = 'all' OR category_id::text = ${categoryId})
        AND (${query} = '' OR name ILIKE ${likeQuery} OR category ILIKE ${likeQuery})
        AND (${from}::date IS NULL OR sale_date >= ${from}::date)
        AND (${to}::date IS NULL OR sale_date <= ${to}::date)
    `,
  ]);

  return {
    cards: rows.map(mapCard),
    totalCount: toNumber(countRows[0].total),
    revenue: toNumber(countRows[0].revenue),
    profit: toNumber(countRows[0].profit),
  };
}

// Turns an inventory's public share link on (token) or off (null).
export async function setShareToken(
  userId: string,
  collectionId: string,
  token: string | null
): Promise<boolean> {
  const rows = await sql`
    UPDATE collections SET share_token = ${token}
    WHERE id = ${collectionId} AND user_id = ${userId}
    RETURNING id
  `;
  return rows.length > 0;
}

export interface SharedCollection {
  name: string;
  iconUrl?: string;
  products: { name: string; photoUrl?: string }[];
}

// The public share page: only the inventory's name and picture plus the
// names and photos of products still in stock. Never prices or anything else.
export async function getSharedCollection(token: string): Promise<SharedCollection | null> {
  const owners = await sql`
    SELECT id, name, icon_url FROM collections WHERE share_token = ${token}
  `;
  if (!owners.length) return null;
  const c = owners[0];
  const rows = await sql`
    SELECT name, thumb_url, image_url FROM cards
    WHERE collection_id = ${c.id} AND status = 'available' AND archived_at IS NULL
    ORDER BY created_at DESC
    LIMIT 500
  `;
  return {
    name: c.name,
    iconUrl: c.icon_url ?? undefined,
    products: rows.map((r) => ({ name: r.name, photoUrl: r.thumb_url ?? r.image_url ?? undefined })),
  };
}

export type BulkOp = "archive" | "restore";

// What a bulk action applies to: picked ids, or everything matching the
// list's current category/search filter (ids null).
export interface BulkTarget {
  ids: string[] | null;
  categoryId: string; // "all" or a category id
  query: string;
  from: string | null;
  to: string | null;
}

// The only bulk change My Vault allows: archive sold products (shown to the
// user as "Delete": hidden from lists, still counted everywhere else) or
// restore them. Nothing is ever removed from the database here.
export async function bulkCardsOp(
  userId: string,
  collectionId: string,
  op: BulkOp,
  target: BulkTarget
): Promise<{ count: number }> {
  const ids = target.ids;
  const { categoryId, query, from, to } = target;
  const likeQuery = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const archive = op === "archive";
  const rows = await sql`
    UPDATE cards SET archived_at = CASE WHEN ${archive} THEN now() ELSE NULL END
    WHERE user_id = ${userId} AND collection_id = ${collectionId}
      AND status = 'sold'
      AND (CASE WHEN ${archive} THEN archived_at IS NULL ELSE archived_at IS NOT NULL END)
      AND (${ids}::uuid[] IS NULL OR id = ANY(${ids}::uuid[]))
      AND (${categoryId} = 'all' OR category_id::text = ${categoryId})
      AND (${query} = '' OR name ILIKE ${likeQuery} OR category ILIKE ${likeQuery})
      AND (${from}::date IS NULL OR sale_date >= ${from}::date)
      AND (${to}::date IS NULL OR sale_date <= ${to}::date)
    RETURNING id
  `;
  return { count: rows.length };
}

// Archives or restores one sold product (product page).
export async function setCardArchived(userId: string, id: string, archived: boolean): Promise<boolean> {
  const rows = await sql`
    UPDATE cards SET archived_at = CASE WHEN ${archived} THEN now() ELSE NULL END
    WHERE id = ${id} AND user_id = ${userId} AND status = 'sold'
    RETURNING id
  `;
  return rows.length > 0;
}

export async function countArchived(userId: string, collectionId: string): Promise<number> {
  const rows = await sql`
    SELECT COUNT(*)::int AS n FROM cards
    WHERE user_id = ${userId} AND collection_id = ${collectionId} AND archived_at IS NOT NULL
  `;
  return rows[0].n;
}

// Categories used by items in a collection, for the list's category filter.
export async function getCategoriesInCollection(
  userId: string,
  collectionId: string
): Promise<Array<{ id: string; name: string }>> {
  const rows = await sql`
    SELECT ic.id, ic.name FROM item_categories ic
    WHERE ic.user_id = ${userId}
      AND EXISTS (
        SELECT 1 FROM cards c
        WHERE c.category_id = ic.id AND c.user_id = ${userId} AND c.collection_id = ${collectionId}
      )
    ORDER BY lower(ic.name)
  `;
  return rows.map((r) => ({ id: r.id, name: r.name }));
}

export const MAX_CATEGORIES = 30;
export const MAX_CATEGORY_NAME_LENGTH = 30;
const DEFAULT_CATEGORY_NAME = "Cards";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapCategory(row: any): ItemCategory & { itemCount: number } {
  return {
    id: row.id,
    name: row.name,
    style: toItemKind(row.style),
    itemCount: toNumber(row.item_count ?? 0),
  };
}

// The user's categories with how many items use each. Someone with none yet
// (a new account) gets a starter "Cards" category so the add form always has
// something to pick; they can rename or replace it.
export async function getCategories(
  userId: string
): Promise<Array<ItemCategory & { itemCount: number }>> {
  const list = () => sql`
    SELECT ic.id, ic.name, ic.style,
      (SELECT COUNT(*) FROM cards c WHERE c.category_id = ic.id AND c.user_id = ${userId}) AS item_count
    FROM item_categories ic
    WHERE ic.user_id = ${userId}
    ORDER BY ic.created_at, lower(ic.name)
  `;
  let rows = await list();
  if (rows.length === 0) {
    await sql`
      INSERT INTO item_categories (id, user_id, name, style)
      VALUES (${randomUUID()}, ${userId}, ${DEFAULT_CATEGORY_NAME}, 'card')
      ON CONFLICT DO NOTHING
    `;
    rows = await list();
  }
  return rows.map(mapCategory);
}

// Finds the user's category with this name, creating it if needed.
export async function ensureCategory(
  userId: string,
  name: string,
  style: ItemCategory["style"]
): Promise<ItemCategory> {
  // One round trip: the no-op update makes RETURNING give back the existing row.
  const rows = await sql`
    INSERT INTO item_categories (id, user_id, name, style)
    VALUES (${randomUUID()}, ${userId}, ${name}, ${style})
    ON CONFLICT (user_id, lower(name)) DO UPDATE SET name = item_categories.name
    RETURNING id, name, style
  `;
  return mapCategory(rows[0]);
}

export async function getCategory(userId: string, id: string): Promise<ItemCategory | null> {
  const rows = await sql`
    SELECT id, name, style FROM item_categories WHERE id = ${id}::uuid AND user_id = ${userId}
  `;
  return rows.length ? mapCategory(rows[0]) : null;
}

export type CategoryWriteResult = "ok" | "duplicate" | "limit-reached" | "not-found";

export async function createCategory(
  userId: string,
  name: string
): Promise<{ status: CategoryWriteResult; category?: ItemCategory }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`categories:${userId}`]);
    const count = await client.query(
      "SELECT COUNT(*)::int AS n FROM item_categories WHERE user_id = $1",
      [userId]
    );
    if (count.rows[0].n >= MAX_CATEGORIES) {
      await client.query("ROLLBACK");
      return { status: "limit-reached" };
    }
    const style = styleForName(name);
    const inserted = await client.query(
      `INSERT INTO item_categories (id, user_id, name, style) VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING RETURNING id`,
      [randomUUID(), userId, name, style]
    );
    await client.query("COMMIT");
    return inserted.rows.length
      ? { status: "ok", category: { id: inserted.rows[0].id, name, style } }
      : { status: "duplicate" };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Renaming re-guesses the style for items added from now on; items already
// in the category keep the labels they were added with.
export async function renameCategory(
  userId: string,
  id: string,
  name: string
): Promise<CategoryWriteResult> {
  try {
    const rows = await sql`
      UPDATE item_categories SET name = ${name}, style = ${styleForName(name)}
      WHERE id = ${id}::uuid AND user_id = ${userId}
      RETURNING id
    `;
    return rows.length ? "ok" : "not-found";
  } catch (err) {
    // unique (user_id, lower(name))
    if ((err as { code?: string }).code === "23505") return "duplicate";
    throw err;
  }
}

// Only an unused category can be deleted, so no item is ever left without one.
export async function deleteCategory(
  userId: string,
  id: string
): Promise<"ok" | "in-use" | "not-found"> {
  const used = await sql`
    SELECT 1 FROM cards WHERE category_id = ${id}::uuid AND user_id = ${userId} LIMIT 1
  `;
  if (used.length) return "in-use";
  const rows = await sql`
    DELETE FROM item_categories WHERE id = ${id}::uuid AND user_id = ${userId} RETURNING id
  `;
  return rows.length ? "ok" : "not-found";
}

// A product plus its inventory's currency, in one query (product page).
export async function getCardWithCurrency(
  userId: string,
  id: string
): Promise<{ card: Card; currency: string } | null> {
  const rows = await sql`
    SELECT c.*, ic.name AS category_name, i.currency AS inventory_currency
    FROM cards c
    LEFT JOIN item_categories ic ON ic.id = c.category_id
    LEFT JOIN investment i ON i.collection_id = c.collection_id
    WHERE c.id = ${id} AND c.user_id = ${userId}
  `;
  if (!rows.length) return null;
  return { card: mapCard(rows[0]), currency: rows[0].inventory_currency ?? "SGD" };
}

export async function getCardById(userId: string, id: string): Promise<Card | null> {
  const rows = await sql`
    SELECT c.*, ic.name AS category_name
    FROM cards c LEFT JOIN item_categories ic ON ic.id = c.category_id
    WHERE c.id = ${id} AND c.user_id = ${userId}
  `;
  return rows.length ? mapCard(rows[0]) : null;
}

export async function readDb(userId: string, collectionId: string): Promise<Database> {
  const [investment, cards] = await Promise.all([
    getInvestment(userId, collectionId),
    getCards(userId, collectionId),
  ]);
  return { investment, cards };
}

export async function upsertInvestment(
  userId: string,
  collectionId: string,
  data: Investment
): Promise<void> {
  await sql`
    INSERT INTO investment (user_id, collection_id, amount, currency, investment_date, notes)
    VALUES (${userId}, ${collectionId}, ${data.amount}, ${data.currency}, ${data.date}, ${data.notes ?? null})
    ON CONFLICT (collection_id) DO UPDATE SET
      src_amount = CASE WHEN investment.amount = EXCLUDED.amount AND investment.currency = EXCLUDED.currency THEN investment.src_amount ELSE NULL END,
      src_currency = CASE WHEN investment.amount = EXCLUDED.amount AND investment.currency = EXCLUDED.currency THEN investment.src_currency ELSE NULL END,
      amount = EXCLUDED.amount,
      currency = EXCLUDED.currency,
      investment_date = EXCLUDED.investment_date,
      notes = EXCLUDED.notes
  `;
}

export type PurchaseResult = "ok" | "card-limit-reached";

export async function insertCard(
  userId: string,
  collectionId: string,
  card: Card,
  maxCards: number | null = null
): Promise<PurchaseResult> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // `maxCards` is null for unlimited. Sold cards still count, so selling
    // and re-adding can't be used to get around the cap. The count runs under
    // a per-user lock so two simultaneous adds can't both slip past it.
    if (maxCards !== null) {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        `cards:${userId}`,
      ]);
      const count = await client.query(
        "SELECT COUNT(*)::int AS n FROM cards WHERE user_id = $1",
        [userId]
      );
      if (count.rows[0].n >= maxCards) {
        await client.query("ROLLBACK");
        return "card-limit-reached";
      }
    }

    await client.query(
      `INSERT INTO cards (
        id, user_id, collection_id, name, purchase_price, purchase_date, category, series, card_number,
        grade, grading_company, cert_number, quantity, notes, image_url, status, created_at, thumb_url,
        estimated_value, estimated_at, kind, category_id
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
      [
        card.id, userId, collectionId, card.name, card.purchasePrice, card.purchaseDate,
        card.category ?? null, card.series ?? null, card.cardNumber ?? null,
        card.grade ?? null, card.gradingCompany ?? null, card.certNumber ?? null,
        card.quantity ?? null, card.notes ?? null, card.imageUrl ?? null,
        card.status, card.createdAt, card.thumbUrl ?? null, card.estimatedValue ?? null,
        card.estimatedAt ?? null, card.kind, card.categoryId ?? null,
      ]
    );
    await client.query("COMMIT");
    return "ok";
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// One product from an admin spreadsheet import (already validated).
export interface ImportRow {
  name: string;
  cost: number;
  purchaseDate: string | null;
  sold: boolean;
  revenue: number | null;
  saleDate: string | null;
  fees: number | null;
  category: string | null;
  series: string | null;
  cardNumber: string | null;
  grade: string | null;
  gradingCompany: string | null;
  certNumber: string | null;
  notes: string | null;
}

// Saves a whole import in one transaction, tagged with batchId for undo.
export async function importCards(
  userId: string,
  collectionId: string,
  batchId: string,
  rows: ImportRow[]
): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const owns = await client.query("SELECT 1 FROM collections WHERE id = $1 AND user_id = $2", [
      collectionId,
      userId,
    ]);
    if (!owns.rowCount) throw new Error("Inventory not found for this user.");
    // One query for the whole sheet. created_at steps back a millisecond per
    // row so the sheet's order is kept in "Newest".
    const base = Date.now();
    const payload = rows.map((r, i) => ({
      id: randomUUID(),
      name: r.name,
      cost: r.cost,
      pdate: r.purchaseDate,
      category: r.category,
      series: r.series,
      num: r.cardNumber,
      grade: r.grade,
      gco: r.gradingCompany,
      cert: r.certNumber,
      notes: r.notes,
      status: r.sold ? "sold" : "available",
      price: r.sold ? r.revenue : null,
      sdate: r.sold ? r.saleDate : null,
      fees: r.sold ? r.fees : null,
      created: new Date(base - i).toISOString(),
    }));
    await client.query(
      `INSERT INTO cards (
        id, user_id, collection_id, name, purchase_price, purchase_date, category, series, card_number,
        grade, grading_company, cert_number, notes, status, sale_price, sale_date, fees, created_at,
        kind, import_batch
      )
      SELECT x.id, $1, $2, x.name, x.cost, x.pdate, x.category, x.series, x.num,
             x.grade, x.gco, x.cert, x.notes, x.status, x.price, x.sdate, x.fees, x.created,
             'card', $3
      FROM jsonb_to_recordset($4::jsonb) AS x(
        id uuid, name text, cost numeric, pdate date, category text, series text, num text,
        grade text, gco text, cert text, notes text, status text, price numeric, sdate date,
        fees numeric, created timestamptz
      )`,
      [userId, collectionId, batchId, JSON.stringify(payload)]
    );
    await client.query("COMMIT");
    return rows.length;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export interface ImportBatch {
  batchId: string;
  userId: string;
  collectionId: string;
  collectionName: string;
  count: number;
  importedAt: string;
}

export async function listImportBatches(limit = 20): Promise<ImportBatch[]> {
  const rows = await sql`
    SELECT c.import_batch, c.user_id, c.collection_id, col.name AS collection_name,
           COUNT(*)::int AS n, MAX(c.created_at) AS imported_at
    FROM cards c JOIN collections col ON col.id = c.collection_id
    WHERE c.import_batch IS NOT NULL
    GROUP BY c.import_batch, c.user_id, c.collection_id, col.name
    ORDER BY MAX(c.created_at) DESC
    LIMIT ${limit}
  `;
  return rows.map((r) => ({
    batchId: r.import_batch,
    userId: r.user_id,
    collectionId: r.collection_id,
    collectionName: r.collection_name,
    count: r.n,
    importedAt: toIsoTimestamp(r.imported_at),
  }));
}

// Undo: removes every product of one import.
export async function deleteImportBatch(batchId: string): Promise<number> {
  const rows = await sql`DELETE FROM cards WHERE import_batch = ${batchId} RETURNING id`;
  return rows.length;
}

// Fills in or fixes a product's purchase date, or (sold only) its sale date.
export async function updateCardDate(
  userId: string,
  cardId: string,
  field: "purchase" | "sale",
  date: string
): Promise<UpdatePriceResult> {
  const rows =
    field === "purchase"
      ? await sql`UPDATE cards SET purchase_date = ${date}::date WHERE id = ${cardId} AND user_id = ${userId} RETURNING id`
      : await sql`UPDATE cards SET sale_date = ${date}::date WHERE id = ${cardId} AND user_id = ${userId} AND status = 'sold' RETURNING id`;
  return rows.length > 0 ? "ok" : "not-found";
}

export type UpdatePriceResult = "ok" | "not-found";

// Fixes a purchase price entered wrongly (sold items too, so their profit
// follows). Clears the saved originals used for currency switching.
export async function updateCardPurchasePrice(
  userId: string,
  cardId: string,
  newPrice: number
): Promise<UpdatePriceResult> {
  const rows = await sql`
    UPDATE cards SET purchase_price = ${newPrice},
      src_currency = NULL, src_purchase_price = NULL, src_sale_price = NULL, src_fees = NULL
    WHERE id = ${cardId} AND user_id = ${userId}
    RETURNING id
  `;
  return rows.length > 0 ? "ok" : "not-found";
}

// Fixes the sale price of a sold item entered wrongly.
export async function updateCardSalePrice(
  userId: string,
  cardId: string,
  newPrice: number
): Promise<UpdatePriceResult> {
  const rows = await sql`
    UPDATE cards SET sale_price = ${newPrice},
      src_currency = NULL, src_purchase_price = NULL, src_sale_price = NULL, src_fees = NULL
    WHERE id = ${cardId} AND user_id = ${userId} AND status = 'sold'
    RETURNING id
  `;
  return rows.length > 0 ? "ok" : "not-found";
}

// The oldest eBay check among a collection's unsold cards (undefined if none was checked).
export async function getInventoryEstimatedAt(
  userId: string,
  collectionId: string
): Promise<string | undefined> {
  const rows = await sql`
    SELECT MIN(estimated_at) AS at FROM cards
    WHERE user_id = ${userId} AND collection_id = ${collectionId} AND status = 'available'
  `;
  return rows[0].at ? toIsoTimestamp(rows[0].at) : undefined;
}

// Estimated worth can be set (or cleared with null) on any card.
export async function updateCardEstimatedValue(
  userId: string,
  cardId: string,
  value: number | null
): Promise<boolean> {
  const rows = await sql`
    UPDATE cards SET estimated_value = ${value}, estimated_at = now()
    WHERE id = ${cardId} AND user_id = ${userId}
    RETURNING id
  `;
  return rows.length > 0;
}

// Converts every stored amount in one collection (its budget and every
// card's purchase/sale price and fees) to a new currency, in one transaction so
// the currency label and the amounts it labels never go out of sync.
//
// Each row keeps its amounts as first entered (src_*) and is always converted
// from those, so switching SGD -> EUR -> SGD gives back the exact SGD amounts
// instead of drifting a cent each time. `ratesTo` is getExchangeRates(toCurrency).
//
// Returns false (changing nothing) if the collection is no longer in
// `fromCurrency`, e.g. a double-click or second tab already converted it.
export async function convertCurrency(
  userId: string,
  collectionId: string,
  fromCurrency: string,
  toCurrency: string,
  ratesTo: Record<string, number>
): Promise<boolean> {
  const client = await pool.connect();
  const factor = (c: string) => {
    const r = ratesTo[c];
    if (typeof r !== "number" || !(r > 0)) throw new Error(`No exchange rate for ${c}.`);
    return 1 / r;
  };

  try {
    await client.query("BEGIN");
    // Remember the originals on rows that don't have them yet.
    const marked = await client.query(
      `UPDATE investment SET
        src_amount = CASE WHEN src_currency IS NULL THEN amount ELSE src_amount END,
        src_currency = COALESCE(src_currency, currency)
      WHERE user_id = $1 AND collection_id = $2 AND currency = $3`,
      [userId, collectionId, fromCurrency]
    );
    if (marked.rowCount === 0) {
      await client.query("ROLLBACK");
      return false;
    }
    await client.query(
      `UPDATE cards SET
        src_purchase_price = CASE WHEN src_currency IS NULL THEN purchase_price ELSE src_purchase_price END,
        src_sale_price = CASE WHEN src_currency IS NULL THEN sale_price ELSE src_sale_price END,
        src_fees = CASE WHEN src_currency IS NULL THEN fees ELSE src_fees END,
        estimated_value = CASE WHEN estimated_value IS NOT NULL THEN ROUND(estimated_value * $1, 2) ELSE NULL END,
        src_currency = COALESCE(src_currency, $2)
      WHERE user_id = $3 AND collection_id = $4`,
      [factor(fromCurrency), fromCurrency, userId, collectionId]
    );

    const sources = await client.query(
      `SELECT src_currency FROM cards WHERE user_id = $1 AND collection_id = $2 AND src_currency IS NOT NULL
       UNION SELECT src_currency FROM investment WHERE user_id = $1 AND collection_id = $2 AND src_currency IS NOT NULL`,
      [userId, collectionId]
    );
    for (const { src_currency: c } of sources.rows as { src_currency: string }[]) {
      if (c === toCurrency) {
        // Back in the original currency: restore the exact amounts.
        await client.query(
          `UPDATE cards SET purchase_price = src_purchase_price, sale_price = src_sale_price, fees = src_fees,
            src_currency = NULL, src_purchase_price = NULL, src_sale_price = NULL, src_fees = NULL
          WHERE user_id = $1 AND collection_id = $2 AND src_currency = $3`,
          [userId, collectionId, c]
        );
        await client.query(
          `UPDATE investment SET amount = src_amount, src_currency = NULL, src_amount = NULL
          WHERE user_id = $1 AND collection_id = $2 AND src_currency = $3`,
          [userId, collectionId, c]
        );
      } else {
        const f = factor(c);
        await client.query(
          `UPDATE cards SET
            purchase_price = ROUND(src_purchase_price * $1, 2),
            sale_price = CASE WHEN src_sale_price IS NOT NULL THEN ROUND(src_sale_price * $1, 2) ELSE NULL END,
            fees = CASE WHEN src_fees IS NOT NULL THEN ROUND(src_fees * $1, 2) ELSE NULL END
          WHERE user_id = $2 AND collection_id = $3 AND src_currency = $4`,
          [f, userId, collectionId, c]
        );
        await client.query(
          `UPDATE investment SET amount = ROUND(src_amount * $1, 2)
          WHERE user_id = $2 AND collection_id = $3 AND src_currency = $4`,
          [f, userId, collectionId, c]
        );
      }
    }
    await client.query(
      "UPDATE investment SET currency = $1 WHERE user_id = $2 AND collection_id = $3",
      [toCurrency, userId, collectionId]
    );
    await client.query("COMMIT");
    return true;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteCard(userId: string, id: string): Promise<void> {
  await sql`DELETE FROM cards WHERE id = ${id} AND user_id = ${userId}`;
}

// Returns false if the card was already sold (or isn't this user's), so a
// double-submit can't overwrite the first sale's price and date.
export async function markCardSold(userId: string, id: string, sale: Sale): Promise<boolean> {
  const rows = await sql`
    UPDATE cards SET
      status = 'sold',
      sale_price = ${sale.salePrice},
      sale_date = ${sale.saleDate},
      buyer = ${sale.buyer ?? null},
      channel = ${sale.channel ?? null},
      fees = ${sale.fees ?? null},
      sale_notes = ${sale.notes ?? null},
      src_currency = NULL, src_purchase_price = NULL, src_sale_price = NULL, src_fees = NULL
    WHERE id = ${id} AND user_id = ${userId} AND status <> 'sold'
    RETURNING id
  `;
  return rows.length > 0;
}

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trialing", "past_due"]);

export interface SubscriptionRecord {
  userId: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string | null;
  status: string;
  currentPeriodEnd: string | null;
  createdAt: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapSubscription(row: any): SubscriptionRecord {
  return {
    userId: row.user_id,
    stripeCustomerId: row.stripe_customer_id,
    stripeSubscriptionId: row.stripe_subscription_id,
    status: row.status,
    currentPeriodEnd: row.current_period_end ? toIsoTimestamp(row.current_period_end) : null,
    createdAt: toIsoTimestamp(row.created_at),
  };
}

export async function getSubscription(userId: string): Promise<SubscriptionRecord | null> {
  const rows = await sql`SELECT * FROM subscriptions WHERE user_id = ${userId}`;
  return rows.length ? mapSubscription(rows[0]) : null;
}

export interface AccountDeletion {
  userId: string;
  email?: string;
  cardCount: number;
  hadSubscription: boolean;
  deletedAt: string;
}

export async function countUserCards(userId: string): Promise<number> {
  const rows = await sql`SELECT COUNT(*)::int AS n FROM cards WHERE user_id = ${userId}`;
  return rows[0].n;
}

export async function recordAccountDeletion(
  userId: string,
  email: string | undefined,
  cardCount: number,
  hadSubscription: boolean
): Promise<void> {
  await sql`
    INSERT INTO account_deletions (user_id, email, card_count, had_subscription)
    VALUES (${userId}, ${email ?? null}, ${cardCount}, ${hadSubscription})
    ON CONFLICT (user_id) DO NOTHING
  `;
}

export async function getAccountDeletions(): Promise<AccountDeletion[]> {
  const rows = await sql`SELECT * FROM account_deletions ORDER BY deleted_at DESC`;
  return rows.map((r) => ({
    userId: r.user_id,
    email: r.email ?? undefined,
    cardCount: r.card_count,
    hadSubscription: r.had_subscription,
    deletedAt: toIsoTimestamp(r.deleted_at),
  }));
}

export async function getAllSubscriptions(): Promise<SubscriptionRecord[]> {
  const rows = await sql`SELECT * FROM subscriptions ORDER BY created_at DESC`;
  return rows.map(mapSubscription);
}

export async function hasActiveSubscription(userId: string): Promise<boolean> {
  const rows = await sql`SELECT status FROM subscriptions WHERE user_id = ${userId}`;
  return rows.length > 0 && ACTIVE_SUBSCRIPTION_STATUSES.has(rows[0].status);
}

export async function upsertSubscriptionCustomer(
  userId: string,
  stripeCustomerId: string
): Promise<void> {
  await sql`
    INSERT INTO subscriptions (user_id, stripe_customer_id, status)
    VALUES (${userId}, ${stripeCustomerId}, 'incomplete')
    ON CONFLICT (user_id) DO UPDATE SET stripe_customer_id = EXCLUDED.stripe_customer_id
  `;
}

export async function getUserIdByStripeCustomerId(
  stripeCustomerId: string
): Promise<string | null> {
  const rows = await sql`
    SELECT user_id FROM subscriptions WHERE stripe_customer_id = ${stripeCustomerId}
  `;
  return rows.length ? rows[0].user_id : null;
}

let gateCache: { value: boolean; expiresAt: number } | null = null;
const GATE_CACHE_TTL_MS = 30_000;

export async function isSubscriptionGateEnabled(): Promise<boolean> {
  if (gateCache && gateCache.expiresAt > Date.now()) {
    return gateCache.value;
  }
  const rows = await sql`SELECT subscription_required FROM app_settings WHERE id = 1`;
  const value = rows.length ? Boolean(rows[0].subscription_required) : false;
  gateCache = { value, expiresAt: Date.now() + GATE_CACHE_TTL_MS };
  return value;
}

export async function setSubscriptionGateEnabled(enabled: boolean): Promise<void> {
  await sql`
    INSERT INTO app_settings (id, subscription_required)
    VALUES (1, ${enabled})
    ON CONFLICT (id) DO UPDATE SET subscription_required = EXCLUDED.subscription_required
  `;
  gateCache = { value: enabled, expiresAt: Date.now() + GATE_CACHE_TTL_MS };
}

export async function upsertSubscriptionFromStripe(
  userId: string,
  stripeCustomerId: string,
  data: {
    stripeSubscriptionId: string | null;
    status: string;
    currentPeriodEnd: string | null;
    eventCreatedAt: string;
  }
): Promise<void> {
  await sql`
    INSERT INTO subscriptions (
      user_id, stripe_customer_id, stripe_subscription_id, status, current_period_end, last_event_at
    ) VALUES (
      ${userId}, ${stripeCustomerId}, ${data.stripeSubscriptionId}, ${data.status},
      ${data.currentPeriodEnd}, ${data.eventCreatedAt}
    )
    ON CONFLICT (user_id) DO UPDATE SET
      stripe_customer_id = EXCLUDED.stripe_customer_id,
      stripe_subscription_id = EXCLUDED.stripe_subscription_id,
      status = EXCLUDED.status,
      current_period_end = EXCLUDED.current_period_end,
      last_event_at = EXCLUDED.last_event_at,
      updated_at = now()
    WHERE subscriptions.last_event_at IS NULL
       OR EXCLUDED.last_event_at >= subscriptions.last_event_at
  `;
}
