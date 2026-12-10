import { auth } from "@clerk/nextjs/server";
import { getCollectionContext } from "@/lib/collections";
import { readDb } from "@/lib/store";
import { cardProfit } from "@/lib/calculations";
import { todayIso } from "@/lib/format";

// CSV of the current inventory (no photos): one row per product.
export async function GET() {
  const { userId } = await auth();
  if (!userId) return new Response("Please sign in again.", { status: 401 });

  const { active } = await getCollectionContext(userId);
  const { investment, cards } = await readDb(userId, active.id);
  const currency = investment?.currency ?? "SGD";

  // Amounts go out as plain numbers so spreadsheets can sum them.
  type Cell = string | { amount: number };
  const money = (n: number | undefined): Cell => (n === undefined ? "" : { amount: n });
  const rows: Cell[][] = [
    [
      "Product Name",
      "Status",
      "Purchase Date",
      `Cost (${currency})`,
      "Sale Date",
      `Revenue (${currency})`,
      `Other Fees (${currency})`,
      `P/L (${currency})`,
    ],
  ];
  // Oldest first, like a ledger.
  for (const c of [...cards].reverse()) {
    rows.push([
      c.name,
      c.sale ? "Sold" : "In Stock",
      c.purchaseDate,
      money(c.purchasePrice),
      c.sale?.saleDate ?? "",
      money(c.sale?.salePrice),
      money(c.sale?.fees),
      c.sale ? money(cardProfit(c)) : "",
    ]);
  }

  // Quote every text cell; a leading = + - @ is defused so spreadsheet apps
  // never run a product name as a formula.
  const cell = (v: Cell) => {
    if (typeof v !== "string") return v.amount.toFixed(2);
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";

  const base = active.name.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "vault";
  const filename = `${base}-${todayIso()}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
