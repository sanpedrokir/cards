// Turns a spreadsheet (a grid of cell texts, first row = headers) into
// products for the admin import. Pure: runs in the browser for the preview
// and again on the server before saving.

export interface ParsedRow {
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

export interface ParseResult {
  rows: ParsedRow[];
  problems: { line: number; message: string }[];
  missingColumns: string[];
}

export const MAX_IMPORT_ROWS = 5000;
const MAX_AMOUNT = 1_000_000_000;

type Field = keyof Omit<ParsedRow, "sold"> | "status";

// Header text (lower case, spaces/punctuation squeezed) -> field.
const HEADERS: Record<string, Field> = {
  "product name": "name", name: "name", product: "name", "card name": "name", item: "name", "item name": "name",
  status: "status",
  "purchase date": "purchaseDate", "date bought": "purchaseDate", "buy date": "purchaseDate", "bought on": "purchaseDate",
  cost: "cost", "purchase price": "cost", "buy price": "cost", "cost price": "cost", "bought for": "cost",
  "sale date": "saleDate", "sold date": "saleDate", "date sold": "saleDate", "sold on": "saleDate",
  revenue: "revenue", "sale price": "revenue", "sold for": "revenue", "selling price": "revenue", "sold price": "revenue",
  "other fees": "fees", fees: "fees", fee: "fees",
  "brand / game": "category", brand: "category", game: "category", "brand game": "category",
  "set / series / model": "series", set: "series", series: "series", model: "series",
  "number / serial": "cardNumber", number: "cardNumber", "card number": "cardNumber", serial: "cardNumber",
  "grade / condition": "grade", grade: "grade", condition: "grade",
  "grading company": "gradingCompany", grader: "gradingCompany",
  cert: "certNumber", "cert number": "certNumber", "cert / serial #": "certNumber", certificate: "certNumber",
  notes: "notes", note: "notes",
};

function headerKey(h: string): string {
  return h.replace(/^﻿/, "").trim().toLowerCase().replace(/\s+/g, " ");
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  if (y < 1950 || y > 2100) return null;
  return date.toISOString().slice(0, 10);
}

// 2026-12-09, 9/12/2026 (day first), 09 Dec 2026, Dec 9 2026, or an Excel day number.
export function parseDate(text: string): string | null | "invalid" {
  const t = text.trim();
  if (!t) return null;
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]) ?? "invalid";
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) return iso(+m[3], +m[2], +m[1]) ?? "invalid";
  m = t.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})$/);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()]) return iso(+m[3], MONTHS[m[2].slice(0, 3).toLowerCase()], +m[1]) ?? "invalid";
  m = t.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{2,4})$/);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) return iso(+m[3], MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2]) ?? "invalid";
  if (/^\d{5}(\.\d+)?$/.test(t)) {
    // Excel serial day (1 = 1900-01-01, with Excel's 1900 leap-year quirk).
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(t)) * 86400000);
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) ?? "invalid";
  }
  return "invalid";
}

// "SGD 1,234.50", "$80", "1 200" -> number; blank -> null.
export function parseAmount(text: string): number | null | "invalid" {
  const t = text.trim();
  if (!t || t === "-" || t === "–") return null;
  const cleaned = t.replace(/[A-Za-z$€£¥\s,]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return "invalid";
  const n = Number(cleaned);
  if (n < 0 || n > MAX_AMOUNT) return "invalid";
  return Math.round(n * 100) / 100;
}

function clip(text: string, max: number): string | null {
  const t = text.trim();
  return t ? t.slice(0, max) : null;
}

export function parseGrid(grid: string[][]): ParseResult {
  const problems: ParseResult["problems"] = [];
  const rows: ParsedRow[] = [];
  const headerIndex = grid.findIndex((r) => r.some((c) => c.trim() !== ""));
  if (headerIndex < 0) return { rows, problems, missingColumns: ["Product Name", "Cost"] };

  const columns = new Map<Field, number>();
  grid[headerIndex].forEach((h, i) => {
    const field = HEADERS[headerKey(h)];
    if (field && !columns.has(field)) columns.set(field, i);
  });
  const missingColumns = [
    ...(columns.has("name") ? [] : ["Product Name"]),
    ...(columns.has("cost") ? [] : ["Cost"]),
  ];
  if (missingColumns.length) return { rows, problems, missingColumns };

  const cell = (r: string[], f: Field) => {
    const i = columns.get(f);
    return i === undefined ? "" : String(r[i] ?? "");
  };

  for (let li = headerIndex + 1; li < grid.length; li++) {
    const r = grid[li];
    if (!r.some((c) => String(c ?? "").trim() !== "")) continue;
    const line = li + 1;
    if (rows.length + problems.length >= MAX_IMPORT_ROWS) {
      problems.push({ line, message: `Only ${MAX_IMPORT_ROWS} rows can be imported at once.` });
      break;
    }
    const name = clip(cell(r, "name"), 200);
    if (!name) {
      problems.push({ line, message: "No product name." });
      continue;
    }
    const cost = parseAmount(cell(r, "cost"));
    if (cost === null || cost === "invalid") {
      problems.push({ line, message: `${name}: cost is ${cost === null ? "missing" : "not a number"}.` });
      continue;
    }
    const purchaseDate = parseDate(cell(r, "purchaseDate"));
    if (purchaseDate === "invalid") {
      problems.push({ line, message: `${name}: purchase date "${cell(r, "purchaseDate")}" not understood.` });
      continue;
    }
    const revenue = parseAmount(cell(r, "revenue"));
    const saleDate = parseDate(cell(r, "saleDate"));
    const fees = parseAmount(cell(r, "fees"));
    if (revenue === "invalid" || fees === "invalid") {
      problems.push({ line, message: `${name}: revenue or fees is not a number.` });
      continue;
    }
    if (saleDate === "invalid") {
      problems.push({ line, message: `${name}: sale date "${cell(r, "saleDate")}" not understood.` });
      continue;
    }
    const status = cell(r, "status").trim().toLowerCase();
    const sold = revenue !== null || status === "sold";
    if (sold && revenue === null) {
      problems.push({ line, message: `${name}: marked Sold but has no Revenue.` });
      continue;
    }
    rows.push({
      name,
      cost,
      purchaseDate,
      sold,
      revenue: sold ? revenue : null,
      saleDate: sold ? saleDate : null,
      fees: sold ? fees : null,
      category: clip(cell(r, "category"), 120),
      series: clip(cell(r, "series"), 120),
      cardNumber: clip(cell(r, "cardNumber"), 60),
      grade: clip(cell(r, "grade"), 40),
      gradingCompany: clip(cell(r, "gradingCompany"), 40),
      certNumber: clip(cell(r, "certNumber"), 60),
      notes: clip(cell(r, "notes"), 1000),
    });
  }
  return { rows, problems, missingColumns };
}

// Minimal CSV reader: quotes, doubled quotes, commas/newlines inside quotes.
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      out.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    out.push(row);
  }
  return out;
}
