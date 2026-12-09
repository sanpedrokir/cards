import "server-only";

// Free, no API key required. Rates are refreshed daily, which is fine for
// an occasional bulk currency conversion (not real-time trading).
const EXCHANGE_RATE_API_BASE = "https://open.er-api.com/v6/latest";

// How many units of each currency one unit of `base` buys, e.g. for base EUR
// { SGD: 1.5, USD: 1.1, ... }. To turn an amount in currency C into `base`,
// divide by rates[C].
export async function getExchangeRates(base: string): Promise<Record<string, number>> {
  const res = await fetch(`${EXCHANGE_RATE_API_BASE}/${encodeURIComponent(base)}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    throw new Error("Could not reach the exchange rate service.");
  }

  const data = await res.json();
  if (data?.result !== "success" || typeof data?.rates !== "object") {
    throw new Error("Exchange rate service returned an error.");
  }

  return { ...data.rates, [base]: 1 };
}
