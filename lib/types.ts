import type { ItemKind } from "./item-kinds";

export type CardStatus = "available" | "sold";

export interface Sale {
  salePrice: number;
  saleDate: string;
  buyer?: string;
  channel?: string;
  fees?: number;
  notes?: string;
}

export interface Card {
  id: string;
  // card, book, bag or other (lib/item-kinds.ts): which labels to show
  kind: ItemKind;
  // The user's own category (item_categories), e.g. "Handbags"
  categoryId?: string;
  categoryName?: string;
  name: string;
  purchasePrice: number;
  estimatedValue?: number;
  // When estimatedValue was last checked against eBay (ISO timestamp).
  estimatedAt?: string;
  purchaseDate: string;
  category?: string;
  series?: string;
  cardNumber?: string;
  grade?: string;
  gradingCompany?: string;
  certNumber?: string;
  quantity?: number;
  notes?: string;
  imageUrl?: string;
  thumbUrl?: string;
  status: CardStatus;
  sale?: Sale;
  createdAt: string;
  collectionId?: string;
  // Set when a sold product was archived (hidden from My Vault lists).
  archivedAt?: string;
}

export interface Collection {
  id: string;
  name: string;
  createdAt: string;
  iconUrl?: string;
  // "card": scanning and grading fields. "other": comics and collectibles.
  kind: "card" | "other";
  // Set while the inventory has a public share link (/s/<token>).
  shareToken?: string;
}

export interface CollectionData {
  collection: Collection;
  db: Database;
}

export interface Investment {
  amount: number;
  currency: string;
  date: string;
  notes?: string;
}

export interface Database {
  investment: Investment | null;
  cards: Card[];
}

export interface Totals {
  totalCost: number;
  // Purchase price of sold items only.
  costOfSold: number;
  // Sum of the estimated worth entered on unsold cards (cards without one count as 0).
  inventoryEstimate: number;
  // Oldest eBay check among unsold cards, or undefined if none has been checked.
  inventoryEstimatedAt?: string;
  totalSales: number;
  totalProfit: number;
  // Sum of what was lost on items sold below cost (after fees), as a positive
  // number. Already included in totalProfit; shown separately so losses aren't hidden.
  totalLosses: number;
  lossCount: number;
}

// One calendar month of activity (YYYY-MM), by sale date for sales and by
// purchase date for spending.
export interface MonthSummary {
  month: string;
  sales: number; // revenue from items sold this month
  costOfSold: number; // what those items cost to buy
  fees: number;
  profit: number; // sales - costOfSold - fees (net of losses)
  losses: number; // positive sum lost on items sold below cost
  itemsSold: number;
  lossCount: number;
  spent: number; // purchases made this month
  itemsBought: number;
}
