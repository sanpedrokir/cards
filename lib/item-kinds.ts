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
  placeholder: string;
}

export interface KindInfo {
  label: string; // "Card"
  plural: string; // "Cards"
  nameLabel: string;
  namePlaceholder: string;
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
    namePlaceholder: "Scan a photo or type the product name",
    category: { label: "Game / Sport", placeholder: "e.g. One Piece" },
    series: { label: "Set / Series", placeholder: "e.g. Romance Dawn" },
    cardNumber: { label: "Card Number", placeholder: "4/102" },
    grade: { label: "Grade", placeholder: "0 if ungraded" },
    graded: true,
  },
  book: {
    label: "Book",
    plural: "Books",
    nameLabel: "Title",
    namePlaceholder: "Scan the cover or type the title",
    category: { label: "Author", placeholder: "e.g. J.K. Rowling" },
    series: { label: "Edition / Year", placeholder: "e.g. First edition, 1997" },
    cardNumber: { label: "ISBN", placeholder: "e.g. 9780747532699" },
    grade: { label: "Condition", placeholder: "e.g. Like new" },
    graded: false,
  },
  bag: {
    label: "Bag",
    plural: "Bags",
    nameLabel: "Bag Name",
    namePlaceholder: "Scan a photo or type the bag name",
    category: { label: "Brand", placeholder: "e.g. Louis Vuitton" },
    series: { label: "Model", placeholder: "e.g. Speedy 30" },
    cardNumber: { label: "Serial / Date Code", placeholder: "e.g. SD1234" },
    grade: { label: "Condition", placeholder: "e.g. Excellent" },
    graded: false,
  },
  other: {
    label: "Other",
    plural: "Other",
    nameLabel: "Product Name",
    namePlaceholder: "Scan a photo or type the product name",
    category: { label: "Publisher / Brand", placeholder: "e.g. Marvel" },
    series: { label: "Series / Edition", placeholder: "e.g. 1st print" },
    cardNumber: { label: "Issue / Serial No.", placeholder: "Optional" },
    grade: { label: "Condition / Grade", placeholder: "e.g. CGC 9.8" },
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
