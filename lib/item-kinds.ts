// What kind of collectible a vault item is. Every item lives in the `cards`
// table (it predates other kinds); `kind` says how to label and scan it.
// The same few text columns are reused for every kind, each with its own
// label: `category` is the main grouping (game, author, brand), `series` the
// set/edition/model, `card_number` the catalogue number (ISBN, serial) and
// `grade` the grade for cards or the condition for everything else.
// Grading company and cert number only apply to cards.

export const ITEM_KINDS = ["card", "book", "bag", "other"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export function isItemKind(value: unknown): value is ItemKind {
  return typeof value === "string" && (ITEM_KINDS as readonly string[]).includes(value);
}

export function toItemKind(value: unknown): ItemKind {
  return isItemKind(value) ? value : "card";
}

interface FieldText {
  label: string;
}

export interface KindInfo {
  label: string; // "Card"
  plural: string; // "Cards"
  nameLabel: string;
  category: FieldText;
  series: FieldText;
  cardNumber: FieldText;
  grade: FieldText;
  graded: boolean; // shows grading company + cert number
}

export const KIND_INFO: Record<ItemKind, KindInfo> = {
  card: {
    label: "Card",
    plural: "Cards",
    nameLabel: "Product Name",
    category: { label: "Game / Sport" },
    series: { label: "Set / Series" },
    cardNumber: { label: "Card Number" },
    grade: { label: "Grade" },
    graded: true,
  },
  book: {
    label: "Book",
    plural: "Books",
    nameLabel: "Title",
    category: { label: "Author" },
    series: { label: "Edition / Year" },
    cardNumber: { label: "ISBN" },
    grade: { label: "Condition" },
    graded: false,
  },
  bag: {
    label: "Bag",
    plural: "Bags",
    nameLabel: "Bag Name",
    category: { label: "Brand" },
    series: { label: "Model" },
    cardNumber: { label: "Serial / Date Code" },
    grade: { label: "Condition" },
    graded: false,
  },
  other: {
    label: "Other",
    plural: "Other",
    nameLabel: "Product Name",
    category: { label: "Publisher / Brand" },
    series: { label: "Series / Line / Edition" },
    cardNumber: { label: "Issue / Model / Serial No." },
    grade: { label: "Condition / Grade" },
    graded: false,
  },
};

// Guesses which labels/scan prompt suit a user-named category.
export function styleForName(name: string): ItemKind {
  const n = name.toLowerCase();
  if (/\bcards?\b|tcg|pok[eé]mon|yu-?gi-?oh|one piece|magic|baseball|football|basketball/.test(n)) return "card";
  if (/books?|novels?|comics?|manga|magazines?/.test(n)) return "book";
  if (/bags?|handbags?|purses?|totes?|wallets?|clutch|backpacks?/.test(n)) return "bag";
  return "other";
}

export interface ItemCategory {
  id: string;
  name: string;
  style: ItemKind;
}

// "item" for anything that isn't a card, so other-kind wording reads naturally.
export function itemNoun(kind: ItemKind): string {
  return kind === "other" ? "item" : KIND_INFO[kind].label.toLowerCase();
}
