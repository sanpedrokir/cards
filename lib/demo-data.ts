import type { Card } from "./types";

// Built-in sample products for the public demo (/demo). Nothing here touches
// the database; dates are relative to today so the charts always look alive.

const SAMPLES = [
  { name: "Storm Knight", word: "STORM", a: "#a855f7", b: "#4c1d95", num: "077/100", grade: "9", co: "PSA" },
  { name: "Verdant Sentinel", word: "EARTH", a: "#34d399", b: "#065f46", num: "032/100", grade: "9", co: "BGS" },
  { name: "Tide Oracle", word: "WATER", a: "#38bdf8", b: "#1e3a8a", num: "014/100", grade: "10", co: "PSA" },
  { name: "Ember Drake", word: "FIRE", a: "#fb923c", b: "#9a3412", num: "051/100", grade: "8", co: "PSA" },
  { name: "Frost Warden", word: "ICE", a: "#67e8f9", b: "#155e75", num: "063/100", grade: "9.5", co: "CGC" },
  { name: "Solar Seraph", word: "LIGHT", a: "#facc15", b: "#a16207", num: "001/100", grade: "10", co: "PSA" },
  { name: "Shadow Rogue", word: "DARK", a: "#94a3b8", b: "#1e293b", num: "088/100", grade: "8.5", co: "BGS" },
  { name: "Volt Lynx", word: "SPARK", a: "#fde047", b: "#854d0e", num: "045/100", grade: "9", co: "PSA" },
  { name: "Crystal Golem", word: "STONE", a: "#c4b5fd", b: "#5b21b6", num: "022/100", grade: "9", co: "PSA" },
  { name: "Gale Falcon", word: "WIND", a: "#86efac", b: "#166534", num: "070/100", grade: "10", co: "CGC" },
  { name: "Lunar Witch", word: "MOON", a: "#a5b4fc", b: "#312e81", num: "009/100", grade: "9", co: "PSA" },
  { name: "Iron Colossus", word: "STEEL", a: "#cbd5e1", b: "#334155", num: "099/100", grade: "8", co: "PSA" },
];

export function sampleCardImage(i: number): string {
  const s = SAMPLES[i % SAMPLES.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${s.a}"/><stop offset="1" stop-color="${s.b}"/></linearGradient></defs><rect x="4" y="4" width="292" height="412" rx="18" fill="url(#g)" stroke="#0b1020" stroke-width="8"/><text x="150" y="40" text-anchor="middle" font-family="Segoe UI, Arial" font-weight="700" font-size="20" fill="#fff">${s.name}</text><rect x="26" y="56" width="248" height="200" rx="10" fill="#000" fill-opacity="0.18" stroke="#fff" stroke-opacity="0.55" stroke-width="2"/><circle cx="150" cy="156" r="56" fill="#fff" fill-opacity="0.22"/><text x="150" y="166" text-anchor="middle" font-family="Segoe UI, Arial" font-weight="800" font-size="26" fill="#fff">${s.word}</text><rect x="26" y="272" width="248" height="112" rx="10" fill="#000" fill-opacity="0.25"/><text x="150" y="318" text-anchor="middle" font-family="Segoe UI, Arial" font-size="15" fill="#fff">Sample card for demo</text><text x="150" y="344" text-anchor="middle" font-family="Segoe UI, Arial" font-size="12" fill="#fff" fill-opacity="0.8">Not a real trading card</text></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

// [cost, days ago bought, sale price | null, days ago sold, fees]
const LEDGER: [number, number, number | null, number, number][] = [
  [500, 40, null, 0, 0],
  [220, 75, 340, 20, 12],
  [800, 300, 1150, 260, 35],
  [150, 210, 210, 150, 8],
  [420, 120, 390, 95, 15],
  [1200, 25, null, 0, 0],
  [90, 180, 160, 120, 6],
  [310, 60, 455, 9, 18],
  [260, 15, null, 0, 0],
  [640, 330, 920, 200, 30],
  [180, 100, 245, 45, 9],
  [75, 5, null, 0, 0],
];

function isoDaysAgo(today: Date, days: number): string {
  const d = new Date(today);
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function demoCards(today = new Date()): Card[] {
  return LEDGER.map(([cost, bought, sold, soldAgo, fees], i) => {
    const s = SAMPLES[i];
    const card: Card = {
      id: `demo-${i + 1}`,
      kind: "card",
      name: s.name,
      purchasePrice: cost,
      purchaseDate: isoDaysAgo(today, bought),
      category: "Demo Game",
      series: "Demo Set",
      cardNumber: s.num,
      grade: s.grade,
      gradingCompany: s.co,
      certNumber: String(10000001 + i),
      imageUrl: sampleCardImage(i),
      status: sold === null ? "available" : "sold",
      createdAt: isoDaysAgo(today, bought) + "T00:00:00.000Z",
    };
    if (sold !== null) {
      card.sale = { salePrice: sold, saleDate: isoDaysAgo(today, soldAgo), fees };
    }
    return card;
  });
}
