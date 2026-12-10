"use server";

import { randomUUID, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { put, del } from "@vercel/blob";
import { cookies } from "next/headers";
import { clerkClient, currentUser } from "@clerk/nextjs/server";
import { requireAdminUserId, requirePageUserId, requireSignedInUserId } from "./auth-helpers";
import {
  ACTIVE_COLLECTION_COOKIE,
  getCollectionContext,
  getCardLimit,
  getCollectionLimit,
  resolveCollectionId,
} from "./collections";
import { getStripe, getAppUrl } from "./stripe";
import { getExchangeRates } from "./exchange-rates";
import { cropToCard, cropToKnownBox } from "./card-crop";
import { toItemKind, type ItemKind, itemNoun, KIND_INFO } from "./item-kinds";
import {
  convertCurrency,
  createCollection,
  getCategory,
  ensureCategory,
  deleteAllUserData,
  deleteCard,
  bulkCardsOp,
  setCardArchived,
  setShareToken,
  type BulkOp,
  deleteCollection,
  FREE_COLLECTION_LIMIT,
  FREE_ITEM_LIMIT,
  getCardById,
  getInvestment,
  getSubscription,
  countUserCards,
  recordAccountDeletion,
  insertCard,
  isSubscriptionGateEnabled,
  markCardSold,
  renameCollection,
  setCollectionIcon,
  setSubscriptionGateEnabled,
  updateCardPurchasePrice,
  updateCardSalePrice,
  upsertInvestment,
  upsertSubscriptionCustomer,
  importCards,
  listImportBatches,
  deleteImportBatch,
  updateCardDate,
  readCollectionSummaries,
} from "./store";
import { parseGrid, MAX_IMPORT_ROWS } from "./import-parse";
import { CURRENCIES, todayIso } from "./format";
import type { Card, Sale } from "./types";
import type { FormState } from "./form-state";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

const MAX_COLLECTION_NAME_LENGTH = 40;

function revalidateInvestmentPaths() {
  revalidatePath("/");
  revalidatePath("/cards/new");
  revalidatePath("/sales");
}

function revalidateCardPaths(cardId?: string) {
  revalidatePath("/");
  revalidatePath("/cards");
  revalidatePath("/cards/new");
  revalidatePath("/sales");
  if (cardId) revalidatePath(`/cards/${cardId}`);
}

function numberField(formData: FormData, name: string): number | undefined {
  const raw = formData.get(name);
  if (raw === null || raw === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

// Dates come from <input type="date"> but a hand-built request could send
// anything, which Postgres would reject with a 500. Fall back to undefined.
function dateField(formData: FormData, name: string): string | undefined {
  const raw = textField(formData, name);
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  return Number.isNaN(Date.parse(raw)) ? undefined : raw;
}

function isCurrency(value: string): boolean {
  return (CURRENCIES as readonly string[]).includes(value);
}

// Keeps free-text fields to a sane size.
const MAX_TEXT_LENGTH = 500;
// High enough for currencies like IDR and KRW; the columns hold up to ~1e12.
const MAX_AMOUNT = 10_000_000_000;

function textField(formData: FormData, name: string): string | undefined {
  const raw = formData.get(name);
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

async function encodeImage(
  file: File | null,
  kind: ItemKind = "card",
  // From the photo scan: the card's box as JSON, or "none" when the scan
  // found no box. Missing (no scan ran): ask the crop model.
  cropBox?: string
): Promise<{ url?: string; thumbUrl?: string; error?: string }> {
  if (!file || file.size === 0) return {};
  if (!file.type.startsWith("image/")) {
    return { error: "Please upload a valid image file." };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: "Image is too large. Please use a file under 3MB." };
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    // Cards are only ever displayed as small thumbnails (CardTile, card
    // detail) except when someone taps through to view the photo full-size
    // before selling -- 800px is comfortably sharp for that on a phone
    // screen, while keeping stored rows (and every page that lists cards)
    // noticeably lighter than a near-original-resolution photo would be.
    // Apply the phone's rotation first, then crop to the card (best-effort,
    // see lib/card-crop.ts), then shrink.
    const oriented = await sharp(buffer).rotate().toBuffer();
    // The crop model looks for a card or slab, so only cards are cropped.
    const cropped =
      kind !== "card" || cropBox === "none"
        ? oriented
        : cropBox
          ? await cropToKnownBox(oriented, cropBox)
          : await cropToCard(oriented);

    // Two sizes: a ~640px photo for the detail page / zoom, and a ~360px
    // thumbnail (roughly 15-25KB) for the card grid, which shows each card
    // only ~110-170px wide. Lists load the thumbnail, so they stay light.
    const [compressed, thumbnail] = await Promise.all([
      sharp(cropped)
        .resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true })
        .flatten({ background: { r: 255, g: 255, b: 255 } })
        .jpeg({ quality: 72 })
        .toBuffer(),
      sharp(cropped)
        .resize({ width: 360, height: 360, fit: "inside", withoutEnlargement: true })
        .flatten({ background: { r: 255, g: 255, b: 255 } })
        .jpeg({ quality: 70 })
        .toBuffer(),
    ]);

    const name = randomUUID();
    const [blob, thumbBlob] = await Promise.all([
      put(`card-photos/${name}.jpg`, compressed, { access: "public", contentType: "image/jpeg" }),
      put(`card-photos/${name}-thumb.jpg`, thumbnail, { access: "public", contentType: "image/jpeg" }),
    ]);

    return { url: blob.url, thumbUrl: thumbBlob.url };
  } catch {
    return { error: "Couldn't process that image. Please try a different photo." };
  }
}

const SUPPORTED_SCAN_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

export interface CardScanResult {
  name?: string;
  category?: string;
  series?: string;
  cardNumber?: string;
  grade?: string;
  gradingCompany?: string;
  certNumber?: string;
  // With kind "auto": what the scan decided the item is.
  kind?: ItemKind;
  // Cards: where the card is in the photo (JSON fractions), so saving can
  // crop without a second AI call. "none" if not found.
  cropBox?: string;
  error?: string;
}

const OTHER_KIND_PROMPTS: Record<Exclude<ItemKind, "card">, string> = {
  book: `Look at this photo of a book (cover, spine or title page).

Extract these fields and reply with ONLY a JSON object, no markdown fences, no extra text:
{
  "name": the book's title as printed, e.g. "Harry Potter and the Philosopher's Stone",
  "category": the author's name, or null if not shown,
  "series": the edition, printing or publication year if shown, e.g. "First edition, 1997", or null,
  "cardNumber": the ISBN if clearly legible, digits only, or null. Never guess or invent digits
}

If you cannot identify the book at all, reply with {"error": "Could not identify the book in this photo."}`,
  bag: `Look at this photo of a handbag or bag.

Extract these fields and reply with ONLY a JSON object, no markdown fences, no extra text:
{
  "name": short listing-style name, e.g. "Louis Vuitton Speedy 30 Monogram" (brand, model and material/colour when visible),
  "category": the brand, e.g. "Louis Vuitton", "Hermès", "Chanel", or null if unsure,
  "series": the model name, e.g. "Speedy 30", or null if unsure,
  "cardNumber": a serial number or date code only if clearly legible in the photo, or null. Never guess or invent characters
}

Judge the brand from visible logos, hardware and patterns; do not guess a brand you cannot see evidence of.
If you cannot identify the item at all, reply with {"error": "Could not identify the bag in this photo."}`,
  other: `Look at this photo of a collectible item (for example a comic book, figurine, toy or other collectible).

Extract these fields and reply with ONLY a JSON object, no markdown fences, no extra text:
{
  "name": short listing-style name for the item, e.g. "Amazing Spider-Man #300", "Funko Pop! Batman #01" or "LEGO Star Wars Millennium Falcon 75192",
  "category": the publisher, brand or maker (e.g. "Marvel", "Funko", "Bandai"), or null if unsure,
  "series": the series, line or edition (e.g. "1st print", "Dragon Ball Z"), or null if unsure,
  "cardNumber": an issue, model or serial number only if clearly legible, or null. Never guess or invent characters
}

If you cannot identify the item at all, reply with {"error": "Could not identify the product in this photo."}`,
};

const AUTO_PROMPT = `Look at this photo of a collectible item. First decide what it is:
- "card": a trading card or sports card (raw, or in a grading slab such as PSA/BGS/CGC)
- "other": anything else, such as a comic book, figurine, toy, book or other collectible

Then reply with ONLY a JSON object, no markdown fences, no extra text.

If it is a card:
{
  "type": "card",
  "name": short listing-style card name, e.g. "2016 Pokemon XY Evolutions FA/M Charizard EX" (combine year, set, and character/player as shown; omit words you can't read),
  "category": the trading card game or sport, e.g. "Pokémon", "One Piece", "Magic: The Gathering", "Yu-Gi-Oh!", "Baseball", or null if unsure,
  "series": the set/series name if shown separately, or null,
  "cardNumber": the card's print number within its set, e.g. "101" or "4/102", or null if not visible,
  "grade": the numeric grade if professionally graded (e.g. "10"), or "0" if raw,
  "gradingCompany": e.g. "PSA", "BGS", "CGC" if graded, or null,
  "certNumber": the certification number on a graded slab's label, or null. Never guess or invent digits,
  "box": the tight bounding box around the card (or the whole slab including its label) as fractions of the image from 0 to 1, e.g. {"left": 0.12, "top": 0.05, "right": 0.88, "bottom": 0.95}, or null if unsure
}

Otherwise:
{
  "type": "other",
  "name": short listing-style name, e.g. "Amazing Spider-Man #300", "Funko Pop! Batman #01" or "LEGO Star Wars Millennium Falcon 75192",
  "category": the publisher, brand or maker (e.g. "Marvel", "Funko", "Bandai"), or null if unsure,
  "series": the series, line or edition, or null if unsure,
  "cardNumber": an issue, model or serial number only if clearly legible, or null. Never guess or invent characters
}

If you cannot identify the item at all, reply with {"error": "Could not identify the product in this photo."}`;

export async function analyzeCardPhoto(
  formData: FormData
): Promise<CardScanResult> {
  const file = formData.get("image");
  const auto = formData.get("kind") === "auto";
  let kind = toItemKind(formData.get("kind"));

  if (!(file instanceof File) || file.size === 0) {
    return { error: `Select a photo of the ${itemNoun(kind)} first.` };
  }
  if (!SUPPORTED_SCAN_TYPES.has(file.type)) {
    return {
      error:
        "Unsupported photo format for scanning. Please use a JPEG, PNG, GIF, or WEBP photo (on iPhone, switch Camera Format to \"Most Compatible\" for JPEG output).",
    };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: "Image is too large. Please use a photo under 3MB." };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return { error: "Card scanning isn't configured yet." };
  }

  const rawBuffer = Buffer.from(await file.arrayBuffer());

  let base64: string;
  try {
    // Downscale before sending for analysis: a full-resolution phone photo
    // (several MB) takes much longer to upload to Claude and for the model
    // to process than a smaller image, with no benefit for reading printed
    // text. This only affects the copy sent for scanning, not the photo
    // saved with the card (see encodeImage below).
    const scanBuffer = await sharp(rawBuffer)
      .rotate()
      .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
    base64 = scanBuffer.toString("base64");
  } catch {
    return { error: "Couldn't read that photo. Please try a different one." };
  }

  try {
    // Defaults are a 10-minute timeout and 2 silent retries -- fine for a
    // background job, bad for a form field someone is staring at. If the API
    // is rate-limited or slow, fail fast with a clear message instead of
    // leaving "Scanning..." stuck for a long time while the SDK quietly
    // retries with backoff.
    const client = new Anthropic({ apiKey, timeout: 20_000, maxRetries: 1 });
    const response = await client.messages.create({
      model: "claude-haiku-5-5",
      // Haiku 5.5 thinks by default and thinking counts toward max_tokens, so
      // leave headroom above the ~150-token JSON answer. Low effort keeps the
      // scan fast; it can skip thinking entirely on easy photos.
      max_tokens: 1500,
      output_config: { effort: "low" },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: "image/jpeg", data: base64 },
            },
            {
              type: "text",
              text: auto ? AUTO_PROMPT : kind !== "card" ? OTHER_KIND_PROMPTS[kind] : `Look at this photo of a collectible/trading card (it may be a raw card or a graded slab, e.g. PSA/BGS/CGC).

Extract these fields and reply with ONLY a JSON object, no markdown fences, no extra text:
{
  "name": short listing-style card name, e.g. "2016 Pokemon XY Evolutions FA/M Charizard EX" (combine year, set, and character/player as shown; omit words you can't read),
  "category": the trading card game or sport, e.g. "Pokémon", "One Piece", "Magic: The Gathering", "Yu-Gi-Oh!", "Dragon Ball", "Baseball", or null if unsure. Judge it from the card's own artwork, logo and layout,
  "series": the set/series name if shown separately, e.g. "Evolutions", or null,
  "cardNumber": the card's print number within its set, e.g. "101" or "4/102", or null if not visible,
  "grade": the numeric grade if the card is professionally graded (e.g. "10"), or "0" if the card is ungraded/raw,
  "gradingCompany": the grading company name if graded, e.g. "PSA", "BGS", "CGC", or null if ungraded,
  "certNumber": the certification number printed on the label of a graded slab (a long number, distinct from the card's print number), or null if the card is not in a grading slab or the number is not clearly legible. Never guess or invent digits
}

Only report grade, gradingCompany and certNumber when you can actually see a grading slab label. A raw card has grade "0" and null for gradingCompany and certNumber.

If you cannot identify the card at all, reply with {"error": "Could not identify the card in this photo."}`,
            },
          ],
        },
      ],
    });

    const textBlock = response.content.find((b) => b.type === "text");
    const raw = textBlock && "text" in textBlock ? textBlock.text.trim() : "";
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    const parsed = JSON.parse(cleaned);

    if (parsed.error) {
      return { error: String(parsed.error) };
    }
    if (auto) kind = parsed.type === "card" ? "card" : "other";

    if (kind !== "card") {
      return {
        kind,
        name: parsed.name ?? undefined,
        category: parsed.category ?? undefined,
        series: parsed.series ?? undefined,
        cardNumber: parsed.cardNumber ?? undefined,
      };
    }

    const grade =
      parsed.grade !== undefined && parsed.grade !== null ? String(parsed.grade) : undefined;
    // A raw card has no slab, so never carry a company or cert number for one.
    const graded = !!parsed.gradingCompany && !!grade && Number(grade) > 0;
    return {
      kind,
      cropBox:
        parsed.box && typeof parsed.box === "object" ? JSON.stringify(parsed.box) : "none",
      name: parsed.name ?? undefined,
      category: parsed.category ?? undefined,
      series: parsed.series ?? undefined,
      cardNumber: parsed.cardNumber ?? undefined,
      grade,
      gradingCompany: graded ? parsed.gradingCompany : undefined,
      certNumber: graded ? parsed.certNumber ?? undefined : undefined,
    };
  } catch (err) {
    if (err instanceof Anthropic.APIError && err.status === 429) {
      return {
        error: "Scanning is busy right now (too many people scanning at once). Please try again in a moment, or enter the details manually.",
      };
    }
    return { error: "Couldn't read that photo. Please enter the details manually." };
  }
}

export async function changeCurrencyAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const userId = await requirePageUserId();
  const toCurrency = textField(formData, "currency");

  if (!toCurrency || !isCurrency(toCurrency)) {
    return { error: "Select a currency." };
  }

  const collectionId = await resolveCollectionId(userId, formData.get("collectionId"));
  // The collection's currency lives on its investment row; collections that
  // never had one are in SGD, so create an empty row to hold the new currency.
  let investment = await getInvestment(userId, collectionId);
  if (!investment) {
    investment = { amount: 0, currency: "SGD", date: todayIso() };
    await upsertInvestment(userId, collectionId, investment);
  }
  if (investment.currency === toCurrency) {
    return { error: `You're already using ${toCurrency}.` };
  }

  let rates: Record<string, number>;
  try {
    rates = await getExchangeRates(toCurrency);
  } catch {
    return {
      error: "Couldn't fetch today's exchange rate. Please try again in a moment.",
    };
  }

  const converted = await convertCurrency(
    userId,
    collectionId,
    investment.currency,
    toCurrency,
    rates
  );
  if (!converted) {
    return { error: "This inventory was just converted. Refresh to see the new currency." };
  }

  revalidateInvestmentPaths();
  revalidateCardPaths();
  return {};
}

type NewItemResult =
  | { error: string; upgrade?: boolean }
  | { id: string; imageUrl?: string; thumbUrl?: string };

// Reads a new item from the form (fields named `${prefix}name` etc.), uploads
// its photo and adds it to the form's inventory. Add Item uses no prefix; the
// trade-in on the Sell page uses "trade_".
async function addItemFromForm(
  userId: string,
  formData: FormData,
  prefix = "",
  priceRequired = false
): Promise<NewItemResult> {
  const f = (field: string) => `${prefix}${field}`;
  const short = (field: string) => textField(formData, f(field))?.slice(0, MAX_TEXT_LENGTH);
  const scannedKind = formData.get(f("kind"));
  const isKind = scannedKind === "card" || scannedKind === "other";
  // The user's own category decides which fields apply (its style).
  const categoryId = textField(formData, f("categoryId"));
  let itemCategory = categoryId
    ? await getCategory(userId, categoryId).catch(() => null)
    : null;
  if (!itemCategory && !isKind) {
    return { error: "Pick a category first." };
  }
  // The scan may have found a different kind of item than the inventory's
  // usual one (e.g. a comic in a card inventory): file it to match.
  if (isKind && scannedKind !== itemCategory?.style) {
    itemCategory = await ensureCategory(
      userId,
      scannedKind === "card" ? "Cards" : "Collectibles",
      scannedKind
    );
  }
  if (!itemCategory) {
    return { error: "Pick a category first." };
  }
  const kind = itemCategory.style;
  const graded = KIND_INFO[kind].graded;
  const name = short("name");
  const rawPrice = numberField(formData, f("purchasePrice"));
  // Optional on Add Item: no price entered is treated as costing nothing.
  const purchasePrice = rawPrice ?? 0;
  const purchaseDate = dateField(formData, f("purchaseDate")) ?? todayIso();
  const category = short("category");
  const series = short("series");
  const cardNumber = short("cardNumber");
  const grade = short("grade");
  // Grading company and cert number only exist for cards.
  const gradingCompany = graded ? short("gradingCompany") : undefined;
  const certNumber = graded ? short("certNumber") : undefined;
  const rawQuantity = numberField(formData, f("quantity"));
  const quantity =
    rawQuantity !== undefined && Number.isInteger(rawQuantity) && rawQuantity >= 1 && rawQuantity <= 100_000
      ? rawQuantity
      : undefined;
  const notes = short("notes");
  const imageFile = formData.get(f("image"));

  if (!name) {
    return { error: `${KIND_INFO[kind].nameLabel} is required.` };
  }
  if (priceRequired && rawPrice === undefined) {
    return { error: "Please enter the purchase price of the traded product." };
  }
  if (purchasePrice < 0 || purchasePrice > MAX_AMOUNT) {
    return { error: "Enter a valid purchase price." };
  }

  const rawCropBox = formData.get(f("cropBox"));
  const [{ url: imageUrl, thumbUrl, error: imageError }, collectionId, cardLimit] =
    await Promise.all([
      encodeImage(
        imageFile instanceof File ? imageFile : null,
        kind,
        typeof rawCropBox === "string" && rawCropBox ? rawCropBox.slice(0, 200) : undefined
      ),
      resolveCollectionId(userId, formData.get("collectionId")),
      getCardLimit(userId),
    ]);
  if (imageError) {
    return { error: imageError };
  }

  const id = randomUUID();
  const card: Card = {
    id,
    kind,
    categoryId: itemCategory.id,
    name,
    purchasePrice,
    purchaseDate,
    category,
    series,
    cardNumber,
    grade,
    gradingCompany,
    certNumber,
    quantity,
    notes,
    imageUrl,
    thumbUrl,
    status: "available",
    createdAt: new Date().toISOString(),
  };
  const result = await insertCard(userId, collectionId, card, cardLimit);
  if (result !== "ok") {
    // The photo was already uploaded; don't leave it orphaned in storage.
    await deleteBlobs(imageUrl, thumbUrl);
  }
  if (result === "card-limit-reached") {
    return {
      error: `Free accounts can add up to ${FREE_ITEM_LIMIT} products. Subscribe to add more.`,
      upgrade: true,
    };
  }
  return { id, imageUrl, thumbUrl };
}

async function deleteBlobs(...urls: (string | undefined)[]) {
  await Promise.all(urls.map((url) => (url ? del(url).catch(() => {}) : undefined)));
}

// The inventory's budget ("Investment" on the dashboard), set with a pencil.
export async function purchaseCard(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const userId = await requirePageUserId();
  const result = await addItemFromForm(userId, formData);
  if ("error" in result) return result;

  revalidateCardPaths();
  redirect(`/cards/${result.id}`);
}

export async function updateCardPurchasePriceAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const userId = await requirePageUserId();
  const cardId = textField(formData, "cardId");
  const amount = numberField(formData, "amount");

  if (!cardId) {
    return { error: "Missing card reference." };
  }
  if (amount === undefined || amount < 0 || amount > MAX_AMOUNT) {
    return { error: "Enter a valid purchase price." };
  }

  const result = await updateCardPurchasePrice(userId, cardId, amount);
  if (result === "not-found") {
    return { error: "Product not found." };
  }

  revalidateCardPaths(cardId);
  return {};
}

export async function updateCardSalePriceAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const userId = await requirePageUserId();
  const cardId = textField(formData, "cardId");
  const amount = numberField(formData, "amount");

  if (!cardId) {
    return { error: "Missing card reference." };
  }
  if (amount === undefined || amount < 0 || amount > MAX_AMOUNT) {
    return { error: "Enter a valid sale price." };
  }

  if ((await updateCardSalePrice(userId, cardId, amount)) === "not-found") {
    return { error: "Product not found." };
  }

  revalidateCardPaths(cardId);
  return {};
}

// Product page pencils for Purchase Date / Sale Date (also fills blank
// dates left by a spreadsheet import).
export async function updateCardDateAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const userId = await requirePageUserId();
  const cardId = textField(formData, "cardId");
  const field = textField(formData, "field");
  const date = textField(formData, "date");
  if (!cardId || (field !== "purchase" && field !== "sale")) return { error: "Missing product reference." };
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return { error: "Pick a date." };
  }
  if (date > todayIso()) return { error: "The date can't be in the future." };
  if ((await updateCardDate(userId, cardId, field, date)) === "not-found") {
    return { error: "Product not found." };
  }
  revalidateCardPaths(cardId);
  return {};
}

// ---------- admin: spreadsheet import into a user's inventory ----------

export interface AdminImportUser {
  userId: string;
  email: string;
  collections: { id: string; name: string; count: number }[];
}

export async function adminFindUserAction(email: string): Promise<{ user?: AdminImportUser; error?: string }> {
  await requireAdminUserId();
  const wanted = String(email ?? "").trim().toLowerCase();
  if (!wanted.includes("@")) return { error: "Enter the user's email address." };
  const clerk = await clerkClient();
  const { data } = await clerk.users.getUserList({ emailAddress: [wanted], limit: 1 });
  const user = data[0];
  if (!user) return { error: "No account with that email." };
  const summaries = await readCollectionSummaries(user.id);
  if (!summaries.length) return { error: "This user has no inventory yet. Ask them to open the app once." };
  return {
    user: {
      userId: user.id,
      email: user.primaryEmailAddress?.emailAddress ?? wanted,
      collections: summaries.map(({ collection, cardCount }) => ({
        id: collection.id,
        name: collection.name,
        count: cardCount,
      })),
    },
  };
}

export async function adminImportAction(input: {
  userId: string;
  collectionId: string;
  grid: string[][];
}): Promise<{ count?: number; skipped?: number; error?: string }> {
  await requireAdminUserId();
  if (!Array.isArray(input.grid) || input.grid.length > MAX_IMPORT_ROWS + 50) {
    return { error: `At most ${MAX_IMPORT_ROWS} rows per import.` };
  }
  const grid = input.grid.map((r) => (Array.isArray(r) ? r.slice(0, 60).map((c) => String(c ?? "").slice(0, 2000)) : []));
  const { rows, problems, missingColumns } = parseGrid(grid);
  if (missingColumns.length) return { error: `Missing column: ${missingColumns.join(", ")}.` };
  if (!rows.length) return { error: "No products to import." };
  const summaries = await readCollectionSummaries(String(input.userId));
  if (!summaries.some((s) => s.collection.id === input.collectionId)) {
    return { error: "That inventory doesn't belong to this user." };
  }
  const count = await importCards(String(input.userId), input.collectionId, randomUUID(), rows);
  revalidatePath("/admin/import");
  return { count, skipped: problems.length };
}

export async function adminUndoImportAction(batchId: string): Promise<{ count?: number; error?: string }> {
  await requireAdminUserId();
  if (!UUID_RE.test(String(batchId))) return { error: "Unknown import." };
  const count = await deleteImportBatch(batchId);
  revalidatePath("/admin/import");
  return { count };
}

export async function adminListImports() {
  await requireAdminUserId();
  return listImportBatches();
}

export async function deleteCardAction(cardId: string): Promise<void> {
  const userId = await requirePageUserId();
  const card = await getCardById(userId, cardId);
  // Sold products are archived, never deleted, so sales history stays intact.
  if (!card || card.status === "sold") return;

  await deleteCard(userId, cardId);

  // Best-effort: don't fail the delete if blob cleanup has trouble (and
  // older cards may still have a legacy data: URI, which isn't a blob at all).
  for (const url of [card.imageUrl, card.thumbUrl]) {
    if (url?.startsWith("https://")) {
      await del(url).catch(() => {});
    }
  }

  revalidateCardPaths();
  redirect("/cards");
}

// Archive (or restore) one sold product from its page.
export async function setCardArchivedAction(cardId: string, archived: boolean): Promise<void> {
  const userId = await requirePageUserId();
  await setCardArchived(userId, cardId, archived);
  revalidateCardPaths(cardId);
  redirect(archived ? "/cards?status=sold" : `/cards/${cardId}`);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// My Vault's Select mode on the Sold tab: "delete" (archive) sold products,
// or restore them from the Deleted list, either the ticked ones or every product matching
// the list's current category/search filter ("all").
export async function bulkCardsAction(input: {
  op: BulkOp;
  collectionId: string;
  ids: string[];
  all: boolean;
  categoryId: string;
  query: string;
  from?: string | null;
  to?: string | null;
}): Promise<{ count?: number; error?: string }> {
  const userId = await requirePageUserId();
  if (input.op !== "archive" && input.op !== "restore") {
    return { error: "Unknown action." };
  }
  const ids = input.all ? null : (input.ids ?? []).filter((id) => UUID_RE.test(id)).slice(0, 5000);
  if (ids && ids.length === 0) return { error: "Select at least one product." };
  const categoryId =
    typeof input.categoryId === "string" && UUID_RE.test(input.categoryId) ? input.categoryId : "all";
  const query = typeof input.query === "string" ? input.query.trim().toLowerCase().slice(0, 100) : "";
  const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const collectionId = await resolveCollectionId(userId, input.collectionId);

  const { count } = await bulkCardsOp(userId, collectionId, input.op, {
    ids,
    categoryId,
    query,
    from: isoDate(input.from),
    to: isoDate(input.to),
  });
  revalidateCardPaths();
  return { count };
}

// Creates (or returns the existing) public share link token for an inventory.
export async function shareCollectionAction(collectionId: string): Promise<{ token?: string; error?: string }> {
  const userId = await requirePageUserId();
  const { collections } = await getCollectionContext(userId);
  const collection = collections.find((c) => c.id === collectionId);
  if (!collection) return { error: "Inventory not found." };
  if (collection.shareToken) return { token: collection.shareToken };
  const token = randomBytes(12).toString("base64url");
  await setShareToken(userId, collectionId, token);
  revalidatePath("/collections");
  return { token };
}

export async function stopSharingCollectionAction(collectionId: string): Promise<void> {
  const userId = await requirePageUserId();
  await setShareToken(userId, collectionId, null);
  revalidatePath("/collections");
}

async function rememberActiveCollection(collectionId: string): Promise<void> {
  const store = await cookies();
  store.set(ACTIVE_COLLECTION_COOKIE, collectionId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
}

function revalidateCollectionPaths() {
  revalidateInvestmentPaths();
  revalidateCardPaths();
  revalidatePath("/collections");
}

export async function setActiveCollectionAction(collectionId: string): Promise<void> {
  const userId = await requirePageUserId();
  const { collections } = await getCollectionContext(userId);
  if (!collections.some((c) => c.id === collectionId)) return;

  await rememberActiveCollection(collectionId);
  revalidateCollectionPaths();
}

function collectionNameError(
  name: string | undefined,
  existingNames: string[]
): string | null {
  if (!name) return "Enter an inventory name.";
  if (name.length > MAX_COLLECTION_NAME_LENGTH) {
    return `Inventory names can be up to ${MAX_COLLECTION_NAME_LENGTH} characters.`;
  }
  if (existingNames.some((n) => n.toLowerCase() === name.toLowerCase())) {
    return "You already have an inventory with that name.";
  }
  return null;
}

export async function createCollectionAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const userId = await requirePageUserId();
  const name = textField(formData, "name");
  const { collections } = await getCollectionContext(userId);

  const error = collectionNameError(name, collections.map((c) => c.name));
  if (error || !name) return { error: error ?? "Enter an inventory name." };

  // Every new inventory takes any product; the scan decides the fields per photo.
  const kind = formData.get("kind") === "other" ? "other" : "card";
  const result = await createCollection(userId, name, await getCollectionLimit(userId), kind);
  if (!result.ok) {
    return {
      error: `Free accounts can have ${FREE_COLLECTION_LIMIT} inventory. Subscribe for unlimited inventories.`,
    };
  }
  await rememberActiveCollection(result.id);

  revalidateCollectionPaths();
  redirect("/");
}

export async function renameCollectionAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const userId = await requirePageUserId();
  const collectionId = textField(formData, "collectionId");
  const name = textField(formData, "name");
  const { collections } = await getCollectionContext(userId);

  if (!collectionId || !collections.some((c) => c.id === collectionId)) {
    return { error: "Inventory not found." };
  }

  const error = collectionNameError(
    name,
    collections.filter((c) => c.id !== collectionId).map((c) => c.name)
  );
  if (error || !name) return { error: error ?? "Enter an inventory name." };

  await renameCollection(userId, collectionId, name);

  revalidateCollectionPaths();
  return {};
}

const MAX_ICON_BYTES = 3 * 1024 * 1024;

export async function setCollectionIconAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const userId = await requirePageUserId();
  const collectionId = textField(formData, "collectionId");
  const file = formData.get("icon");
  const { collections } = await getCollectionContext(userId);

  if (!collectionId || !collections.some((c) => c.id === collectionId)) {
    return { error: "Inventory not found." };
  }
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a picture first." };
  }
  if (!file.type.startsWith("image/")) {
    return { error: "Please choose an image file." };
  }
  if (file.size > MAX_ICON_BYTES) {
    return { error: "That picture is too large. Please use one under 3MB." };
  }

  let url: string;
  try {
    // Small centred square: it's only ever shown as a ~56px circle.
    const icon = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize(192, 192, { fit: "cover", position: "centre" })
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .jpeg({ quality: 82 })
      .toBuffer();
    const blob = await put(`collection-icons/${randomUUID()}.jpg`, icon, {
      access: "public",
      contentType: "image/jpeg",
    });
    url = blob.url;
  } catch {
    return { error: "Couldn't process that picture. Please try a different one." };
  }

  const result = await setCollectionIcon(userId, collectionId, url);
  if (!result.ok) {
    await del(url).catch(() => {});
    return { error: "Inventory not found." };
  }
  if (result.previous?.startsWith("https://")) {
    await del(result.previous).catch(() => {});
  }

  revalidateCollectionPaths();
  return {};
}

export async function removeCollectionIconAction(collectionId: string): Promise<void> {
  const userId = await requirePageUserId();
  const result = await setCollectionIcon(userId, collectionId, null);
  if (!result.ok) return;
  if (result.previous?.startsWith("https://")) {
    await del(result.previous).catch(() => {});
  }
  revalidateCollectionPaths();
}

// Deletes the collection along with every card and the budget inside it.
export async function deleteCollectionAction(collectionId: string): Promise<void> {
  const userId = await requirePageUserId();
  const result = await deleteCollection(userId, collectionId);
  if (!result.ok) return;

  // Best-effort, like deleteCardAction: don't fail the delete over blob cleanup.
  await Promise.all(
    result.imageUrls
      .filter((url) => url.startsWith("https://"))
      .map((url) => del(url).catch(() => {}))
  );

  // If the deleted collection was the active one, the cookie now points at a
  // collection that no longer exists; getCollectionContext falls back to the
  // user's first collection, so there's nothing to clear here.
  revalidateCollectionPaths();
  redirect("/collections");
}

export async function startCheckout(): Promise<void> {
  const userId = await requireSignedInUserId();
  const user = await currentUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress;

  const priceId = process.env.STRIPE_PRICE_ID;
  if (!priceId) {
    throw new Error("Billing isn't configured yet.");
  }

  const stripe = getStripe();
  const appUrl = getAppUrl();

  let customerId = (await getSubscription(userId))?.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email,
      metadata: { userId },
    });
    customerId = customer.id;
    await upsertSubscriptionCustomer(userId, customerId);
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${appUrl}/?checkout=success`,
    cancel_url: `${appUrl}/pricing`,
    client_reference_id: userId,
    metadata: { userId },
    subscription_data: { metadata: { userId } },
  });

  if (!session.url) {
    throw new Error("Could not start checkout.");
  }

  redirect(session.url);
}

export async function openBillingPortal(): Promise<void> {
  const userId = await requireSignedInUserId();
  const subscription = await getSubscription(userId);

  if (!subscription) {
    redirect("/pricing");
  }

  const stripe = getStripe();
  const appUrl = getAppUrl();

  const portalSession = await stripe.billingPortal.sessions.create({
    customer: subscription.stripeCustomerId,
    return_url: `${appUrl}/`,
  });

  redirect(portalSession.url);
}

// Permanently deletes the signed-in user's account and everything in it
// (App Store rule 5.1.1(v) requires this to be possible from inside the app).
// Order matters: end billing first so a failure can never leave someone being
// charged for an account that's gone, then data, then the sign-in account.
// Every step is safe to repeat, so if one fails the user can just try again.
export async function deleteAccountAction(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  // Not requirePageUserId: someone without a subscription must still be able
  // to delete their account, and that helper redirects them to /pricing.
  const userId = await requireSignedInUserId();

  // The dialog makes the user type this; checked here too so it can't be skipped.
  if (formData.get("confirmation") !== "DELETE") {
    return { error: "Type DELETE to confirm." };
  }

  try {
    const subscription = await getSubscription(userId);
    // Gathered up front: this is all that's left once the data is wiped.
    const user = await currentUser();
    const email =
      user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress;
    const cardCount = await countUserCards(userId);
    if (subscription?.stripeCustomerId) {
      // Deleting the Stripe customer also cancels any active subscription
      // immediately. Past charges and invoices stay in Stripe's records.
      await getStripe()
        .customers.del(subscription.stripeCustomerId)
        .catch((err: { code?: string }) => {
          if (err?.code !== "resource_missing") throw err;
        });
    }

    const imageUrls = await deleteAllUserData(userId);

    // Best-effort, like deleteCardAction: don't fail over blob cleanup.
    await Promise.all(
      imageUrls
        .filter((url) => url.startsWith("https://"))
        .map((url) => del(url).catch(() => {}))
    );

    const clerk = await clerkClient();
    await clerk.users.deleteUser(userId).catch((err: { status?: number }) => {
      if (err?.status !== 404) throw err;
    });

    // Best-effort: a logging hiccup must not report a finished deletion as failed.
    await recordAccountDeletion(userId, email, cardCount, Boolean(subscription)).catch((err) =>
      console.error("Couldn't log account deletion:", err)
    );
  } catch (err) {
    console.error("Account deletion failed:", err);
    return {
      error:
        "We couldn't finish deleting your account. Please try again, or email vaultedsup@gmail.com and we'll do it for you.",
    };
  }

  // The form signs this device out and goes to /sign-in: the browser still
  // holds the deleted user's session, so a server redirect would bounce back.
  return { done: true };
}

export async function toggleSubscriptionGate(): Promise<void> {
  await requireAdminUserId();
  const enabled = await isSubscriptionGateEnabled();
  await setSubscriptionGateEnabled(!enabled);
  revalidatePath("/admin");
}

export async function sellCard(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const userId = await requirePageUserId();
  const cardId = textField(formData, "cardId");
  const salePrice = numberField(formData, "salePrice");
  const saleDate = dateField(formData, "saleDate") ?? todayIso();
  const buyer = textField(formData, "buyer")?.slice(0, MAX_TEXT_LENGTH);
  const channel = textField(formData, "channel")?.slice(0, MAX_TEXT_LENGTH);
  const fees = numberField(formData, "fees");
  const notes = textField(formData, "notes")?.slice(0, MAX_TEXT_LENGTH);

  if (!cardId) {
    return { error: "Please select a product to sell." };
  }
  if (salePrice === undefined || salePrice < 0 || salePrice > MAX_AMOUNT) {
    return { error: "Please enter the sale amount." };
  }
  if (fees !== undefined && (fees < 0 || fees > MAX_AMOUNT)) {
    return { error: "Enter valid fees (zero or more)." };
  }

  const card = await getCardById(userId, cardId);
  if (!card) {
    return { error: "Product not found." };
  }
  if (card.status === "sold") {
    return { error: "This card has already been sold." };
  }

  // Trade: the item received in exchange goes into the vault like a purchase.
  // It's added first so a full free plan stops the trade before anything sells.
  let tradedIn: { id: string; imageUrl?: string; thumbUrl?: string } | undefined;
  if (formData.get("trade") === "1") {
    const added = await addItemFromForm(userId, formData, "trade_", true);
    if ("error" in added) return added;
    tradedIn = added;
  }

  const sale: Sale = {
    salePrice,
    saleDate,
    buyer,
    channel,
    fees,
    notes: tradedIn
      ? [notes, `Traded for ${textField(formData, "trade_name")}`].filter(Boolean).join(" · ").slice(0, MAX_TEXT_LENGTH)
      : notes,
  };
  if (!(await markCardSold(userId, cardId, sale))) {
    if (tradedIn) {
      await deleteCard(userId, tradedIn.id);
      await deleteBlobs(tradedIn.imageUrl, tradedIn.thumbUrl);
    }
    return { error: "This card has already been sold." };
  }

  revalidateCardPaths(cardId);
  if (tradedIn) redirect(`/cards/${tradedIn.id}?traded=1`);
  redirect(`/cards/${cardId}?sold=1`);
}

// Form version of the undo, for the confirm dialog on /admin/import.
export async function adminUndoImportFormAction(batchId: string): Promise<void> {
  await adminUndoImportAction(batchId);
}
