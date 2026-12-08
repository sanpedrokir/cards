import type { Card, Database, MonthSummary, Totals } from "./types";

export function getTotals(db: Database): Totals {
  const soldCards = db.cards.filter((c) => c.status === "sold");
  const availableCards = db.cards.filter((c) => c.status === "available");

  const totalCost = db.cards.reduce((sum, c) => sum + c.purchasePrice, 0);
  // What the sold items cost, so Revenue − Cost of sold − fees = Profit.
  const costOfSold = soldCards.reduce((sum, c) => sum + c.purchasePrice, 0);
  const inventoryEstimate = availableCards.reduce((sum, c) => sum + (c.estimatedValue ?? 0), 0);
  const totalSales = soldCards.reduce((sum, c) => sum + (c.sale?.salePrice ?? 0), 0);
  const totalProfit = soldCards.reduce((sum, c) => sum + cardProfit(c), 0);
  const losing = soldCards.map(cardProfit).filter((p) => p < 0);
  const totalLosses = -losing.reduce((sum, p) => sum + p, 0);

  // The oldest check, so "updated X ago" never overstates how fresh the total is.
  const checked = availableCards.flatMap((c) => (c.estimatedAt ? [c.estimatedAt] : []));
  const inventoryEstimatedAt = checked.length ? checked.reduce((a, b) => (a < b ? a : b)) : undefined;

  return {
    totalCost,
    costOfSold,
    inventoryEstimate,
    inventoryEstimatedAt,
    totalSales,
    totalProfit,
    totalLosses,
    lossCount: losing.length,
  };
}

// Month-by-month figures, newest month first. Only months with a sale or a
// purchase are included.
export function getMonthlySummary(cards: Card[]): MonthSummary[] {
  const months = new Map<string, MonthSummary>();
  const month = (key: string): MonthSummary => {
    let m = months.get(key);
    if (!m) {
      m = {
        month: key,
        sales: 0,
        costOfSold: 0,
        fees: 0,
        profit: 0,
        losses: 0,
        itemsSold: 0,
        lossCount: 0,
        spent: 0,
        itemsBought: 0,
      };
      months.set(key, m);
    }
    return m;
  };

  for (const card of cards) {
    if (card.purchaseDate) {
      const m = month(card.purchaseDate.slice(0, 7));
      m.spent += card.purchasePrice;
      m.itemsBought += 1;
    }
    if (card.sale?.saleDate) {
      const m = month(card.sale.saleDate.slice(0, 7));
      const profit = cardProfit(card);
      m.sales += card.sale.salePrice;
      m.costOfSold += card.purchasePrice;
      m.fees += card.sale.fees ?? 0;
      m.profit += profit;
      m.itemsSold += 1;
      if (profit < 0) {
        m.losses += -profit;
        m.lossCount += 1;
      }
    }
  }

  return [...months.values()].sort((a, b) => (a.month < b.month ? 1 : -1));
}

export function cardProfit(card: Card): number {
  if (!card.sale) return 0;
  return card.sale.salePrice - card.purchasePrice - (card.sale.fees ?? 0);
}
