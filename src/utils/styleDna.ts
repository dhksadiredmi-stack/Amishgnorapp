import { Customer, GarmentItem, OrderRecord, SaleRecord } from "../types";
import { formatCurrency, getGarmentTotalUnits } from "./storage";
import { resolveColorHex } from "./stylistEngine";

export interface ClientStyleDna {
  topFabrics: string[];
  colorSwatches: Array<{ name: string; hex: string; count: number }>;
  fitLabel: string;
  avgTicket: number;
  purchaseCount: number;
  totalSpent: number;
  boughtCategories: string[];
  untriedPicks: GarmentItem[];
}

export function computeClientStyleDna(
  customer: Customer,
  sales: SaleRecord[],
  orders: OrderRecord[],
  inventory: GarmentItem[]
): ClientStyleDna {
  const custSales = sales.filter((s) => s.status === "Completed" && s.customerId === customer.id);
  const custOrders = orders.filter((o) => o.status !== "Cancelled" && o.customerId === customer.id);

  const byId = new Map<string, GarmentItem>();
  for (const g of inventory) byId.set(g.id, g);

  const fabricCount = new Map<string, number>();
  const colorCount = new Map<string, { hex: string; count: number }>();
  const boughtGarmentIds = new Set<string>();
  const boughtCategories = new Set<string>();

  const ingestLines = (lines: SaleRecord["items"]) => {
    for (const line of lines) {
      boughtGarmentIds.add(line.garmentId);
      const item = byId.get(line.garmentId);
      if (!item) continue;
      boughtCategories.add(item.category);
      fabricCount.set(item.fabric, (fabricCount.get(item.fabric) || 0) + line.quantity);
      const prev = colorCount.get(item.color) || {
        hex: resolveColorHex(item.color, item.colorHex),
        count: 0,
      };
      colorCount.set(item.color, { hex: prev.hex, count: prev.count + line.quantity });
    }
  };

  for (const s of custSales) ingestLines(s.items);
  for (const o of custOrders) ingestLines(o.items);

  const topFabrics = [...fabricCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);

  const colorSwatches = [...colorCount.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 4)
    .map(([name, meta]) => ({ name, hex: meta.hex, count: meta.count }));

  const totalSpent = custSales.reduce((s, r) => s + r.total, 0);
  const purchaseCount = custSales.length;
  const avgTicket = purchaseCount > 0 ? Math.round(totalSpent / purchaseCount) : 0;

  const fitPref = customer.measurements?.fitPreference;
  const fitLabel = fitPref ? `${fitPref} Fit` : "Regular Fit";

  // Surface 3 in-stock untried garments from categories or colors they haven't bought
  const boughtColorNames = new Set(colorSwatches.map((c) => c.name.toLowerCase()));
  const inStock = inventory.filter((g) => getGarmentTotalUnits(g) > 0 && !boughtGarmentIds.has(g.id));

  const untriedDifferentCat = inStock.filter((g) => !boughtCategories.has(g.category));
  const untriedDifferentColor = inStock.filter(
    (g) => boughtCategories.has(g.category) && !boughtColorNames.has(g.color.toLowerCase())
  );

  const untriedPicks = [...untriedDifferentCat, ...untriedDifferentColor, ...inStock]
    .filter((g, idx, arr) => arr.findIndex((x) => x.id === g.id) === idx)
    .slice(0, 3);

  return {
    topFabrics,
    colorSwatches,
    fitLabel,
    avgTicket,
    purchaseCount,
    totalSpent,
    boughtCategories: [...boughtCategories],
    untriedPicks,
  };
}

export function buildWhatsappPitch(
  shopName: string,
  customer: Customer,
  picks: GarmentItem[],
  currency: string,
  lang: "en" | "bn"
): string {
  const firstName = customer.name.split(/\s+/)[0] || customer.name;
  const list = picks
    .map((p, i) => `${i + 1}. ${p.name} (${p.color} · ${formatCurrency(p.retailPrice, currency)})`)
    .join("\n");

  if (lang === "bn") {
    return `আসসালামু আলাইকুম ${firstName},\n${shopName}-এ আপনার পছন্দের মাপ ও স্টাইল অনুযায়ী নতুন কিছু পোশাক এসেছে:\n${list}\nআপনার জন্য সাইজ রিজার্ভ করে রাখব কি? রিপ্লাই করুন।`;
  }
  return `Hi ${firstName},\nBased on your fit & past picks at ${shopName}, we handpicked 3 new in-stock pieces for you:\n${list}\nReply anytime and we'll reserve your size on the floor!`;
}
