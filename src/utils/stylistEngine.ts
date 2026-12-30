import { GarmentItem } from "../types";
import { getGarmentTotalUnits } from "./storage";

export interface OutfitLook {
  id: string;
  titleEn: string;
  titleBn: string;
  occasion: "Festive" | "Smart Casual" | "Winter Layer" | "Everyday" | "Executive";
  occasionBn: string;
  seasonTag: string;
  items: GarmentItem[];
  recommendedSizes: Record<string, string>;
  subtotal: number;
  bundleDiscountPct: number;
  bundleDiscountAmount: number;
  bundleTotal: number;
  rationaleEn: string;
  rationaleBn: string;
  harmonyScore: number;
}

const COLOR_HEX_MAP: Array<[string, string]> = [
  ["ivory", "#F3EFE4"],
  ["cream", "#F4EAD5"],
  ["white", "#F8FAFC"],
  ["off-white", "#F5F2EA"],
  ["black", "#17191E"],
  ["charcoal", "#334155"],
  ["slate", "#475569"],
  ["grey", "#64748B"],
  ["gray", "#64748B"],
  ["navy", "#0F213D"],
  ["midnight", "#162447"],
  ["indigo", "#3730A3"],
  ["blue", "#1D4ED8"],
  ["sky", "#38BDF8"],
  ["teal", "#0D9488"],
  ["emerald", "#059669"],
  ["olive", "#4D6B3C"],
  ["sage", "#7C9A82"],
  ["green", "#15803D"],
  ["maroon", "#6D1B2A"],
  ["burgundy", "#722F37"],
  ["wine", "#5B1A2A"],
  ["crimson", "#BE123C"],
  ["rose", "#E11D48"],
  ["blush", "#F4A7B9"],
  ["pink", "#EC4899"],
  ["coral", "#F97316"],
  ["rust", "#B45309"],
  ["terracotta", "#C2593F"],
  ["mustard", "#CA8A04"],
  ["gold", "#D4AF37"],
  ["yellow", "#EAB308"],
  ["camel", "#B88A58"],
  ["beige", "#D6C6B0"],
  ["sand", "#CDBFA6"],
  ["khaki", "#A39574"],
  ["tan", "#B08968"],
  ["brown", "#6B4226"],
  ["coffee", "#5C3A21"],
  ["plum", "#581C87"],
  ["lavender", "#A78BFA"],
  ["purple", "#7C3AED"],
];

export function resolveColorHex(colorName: string, explicitHex?: string): string {
  if (explicitHex && /^#[0-9a-fA-F]{6}$/.test(explicitHex)) return explicitHex;
  const lower = (colorName || "").toLowerCase();
  for (const [key, hex] of COLOR_HEX_MAP) {
    if (lower.includes(key)) return hex;
  }
  // Deterministic fallback hash
  let hash = 0;
  for (let i = 0; i < lower.length; i++) {
    hash = lower.charCodeAt(i) + ((hash << 5) - hash);
  }
  const palette = ["#0F213D", "#059669", "#4F46E5", "#B45309", "#722F37", "#334155"];
  return palette[Math.abs(hash) % palette.length];
}

export function getFirstAvailableSize(item: GarmentItem): string {
  const entries = Object.entries(item.sizes);
  const inStock = entries.find(([, qty]) => qty > 0);
  if (inStock) return inStock[0];
  return entries[0]?.[0] || "Free";
}

function getColorFamily(colorName: string): "neutral" | "warm" | "cool" | "earth" | "dark" {
  const c = colorName.toLowerCase();
  if (/black|charcoal|navy|midnight|dark|ink/.test(c)) return "dark";
  if (/white|ivory|cream|grey|gray|slate|silver|off/.test(c)) return "neutral";
  if (/maroon|burgundy|rose|pink|blush|crimson|coral|rust|mustard|gold|red|terracotta/.test(c)) return "warm";
  if (/olive|sage|camel|beige|sand|khaki|tan|brown|coffee/.test(c)) return "earth";
  return "cool";
}

function computeColorHarmony(a: GarmentItem, b: GarmentItem): number {
  const fa = getColorFamily(a.color);
  const fb = getColorFamily(b.color);
  if (fa === "neutral" || fb === "neutral" || fa === "dark" || fb === "dark") return 94;
  if (fa === fb) return 86;
  if ((fa === "earth" && fb === "warm") || (fa === "warm" && fb === "earth")) return 91;
  if ((fa === "cool" && fb === "earth") || (fa === "earth" && fb === "cool")) return 88;
  return 78;
}

function isBottom(g: GarmentItem): boolean {
  return /jean|denim|chino|pant|trouser|palazzo|salwar|pajama|bottom/i.test(`${g.subType} ${g.name}`);
}

function isAccessoryOrLayer(g: GarmentItem): boolean {
  return (
    g.category === "Accessories" ||
    g.category === "Outerwear" ||
    /shawl|dupatta|scarf|stole|waistcoat|jacket|coat|blazer|sweater|cardigan|belt/i.test(
      `${g.subType} ${g.name}`
    )
  );
}

function isHeroTop(g: GarmentItem): boolean {
  return /panjabi|kurti|shirt|kameez|tunic|polo|dress|saree|blazer|tee/i.test(
    `${g.subType} ${g.name}`
  ) && !isBottom(g);
}

export function generateOutfitLooks(inventory: GarmentItem[], maxLooks = 8): OutfitLook[] {
  const inStock = inventory.filter((g) => getGarmentTotalUnits(g) > 0);
  if (inStock.length < 2) return [];

  const tops = inStock.filter(isHeroTop);
  const bottoms = inStock.filter(isBottom);
  const layers = inStock.filter(isAccessoryOrLayer);

  const looks: OutfitLook[] = [];
  const usedPairs = new Set<string>();

  const buildLook = (
    items: GarmentItem[],
    titleEn: string,
    titleBn: string,
    occasion: OutfitLook["occasion"],
    occasionBn: string,
    rationaleEn: string,
    rationaleBn: string,
    harmonyScore: number
  ) => {
    const key = items
      .map((i) => i.id)
      .sort()
      .join("+");
    if (usedPairs.has(key)) return;
    usedPairs.add(key);

    const recommendedSizes: Record<string, string> = {};
    let subtotal = 0;
    for (const item of items) {
      recommendedSizes[item.id] = getFirstAvailableSize(item);
      subtotal += item.retailPrice;
    }
    const bundleDiscountPct = items.length >= 3 ? 12 : 8;
    const bundleDiscountAmount = Math.round((subtotal * bundleDiscountPct) / 100);
    const bundleTotal = Math.max(0, subtotal - bundleDiscountAmount);

    looks.push({
      id: `look-${key}`,
      titleEn,
      titleBn,
      occasion,
      occasionBn,
      seasonTag: items[0]?.season || "All-Season",
      items,
      recommendedSizes,
      subtotal,
      bundleDiscountPct,
      bundleDiscountAmount,
      bundleTotal,
      rationaleEn,
      rationaleBn,
      harmonyScore: Math.min(99, Math.max(75, Math.round(harmonyScore))),
    });
  };

  // Rule 1: Ethnic & Festive Panjabi / Kurti sets
  for (const top of tops) {
    if (looks.length >= maxLooks) break;
    const text = `${top.name} ${top.subType} ${top.category}`.toLowerCase();

    if (/panjabi/.test(text)) {
      const matchLayer = layers.find(
        (l) =>
          l.id !== top.id &&
          /shawl|waistcoat|stole|jacket|scarf|belt/i.test(`${l.subType} ${l.name} ${l.category}`)
      );
      const matchBottom = bottoms.find(
        (b) => b.id !== top.id && /chino|denim|jean|trouser|pajama/i.test(`${b.subType} ${b.name}`)
      );
      const chosen = [top, matchBottom, matchLayer].filter(Boolean) as GarmentItem[];
      if (chosen.length >= 2) {
        buildLook(
          chosen,
          `${top.color} Panjabi Heritage Edit`,
          `${top.color} পাঞ্জাবি ফেস্টিভ সেট`,
          "Festive",
          "উৎসব",
          `Pairs breathable ${top.fabric.toLowerCase()} panjabi with contrasting ${chosen
            .slice(1)
            .map((x) => `${x.color.toLowerCase()} ${x.subType.toLowerCase()}`)
            .join(" & ")} from live stock.`,
          `${top.fabric} পাঞ্জাবির সাথে মানানসই ${chosen
            .slice(1)
            .map((x) => x.name)
            .join(" ও ")} — সবগুলো স্টকে আছে।`,
          matchLayer ? computeColorHarmony(top, matchLayer) + 3 : 92
        );
      }
      continue;
    }

    if (/kurti|kameez|tunic|saree/.test(text)) {
      const matchBottom = bottoms.find(
        (b) => b.id !== top.id && /palazzo|salwar|trouser|chino|jean/i.test(`${b.subType} ${b.name}`)
      );
      const matchDupatta = layers.find(
        (l) => l.id !== top.id && /dupatta|shawl|stole|scarf|cardigan|accessories/i.test(`${l.subType} ${l.name} ${l.category}`)
      );
      const chosen = [top, matchBottom, matchDupatta].filter(Boolean) as GarmentItem[];
      if (chosen.length >= 2) {
        buildLook(
          chosen,
          `${top.color} Artisan Kurti Ensemble`,
          `${top.color} কুর্তি ও অনুষঙ্গ সেট`,
          "Festive",
          "উৎসব",
          `Balances ${top.fabric.toLowerCase()} drape with tonal ${chosen
            .slice(1)
            .map((x) => x.subType.toLowerCase())
            .join(" + ")} layering.`,
          `${top.fabric} কুর্তির সাথে সুন্দর কনট্রাস্ট ও ম্যাচিং অনুষঙ্গ।`,
          matchBottom ? computeColorHarmony(top, matchBottom) + 2 : 90
        );
      }
      continue;
    }

    if (/blazer|coat|suit/.test(text)) {
      const matchInner = inStock.find(
        (s) => s.id !== top.id && /shirt|polo|tee/i.test(`${s.subType} ${s.name}`)
      );
      const matchBottom = bottoms.find((b) => b.id !== top.id);
      const chosen = [top, matchInner, matchBottom].filter(Boolean) as GarmentItem[];
      if (chosen.length >= 2) {
        buildLook(
          chosen,
          `${top.color} Executive Layered Look`,
          `${top.color} এক্সিকিউটিভ লেয়ার লুক`,
          "Executive",
          "অফিস ও ফরমাল",
          `Sharp structured silhouette combining ${top.color.toLowerCase()} outerwear with tailored floor staples.`,
          `ফরমাল ও অফিসের জন্য ${top.color} আউটারওয়্যারের সাথে পারফেক্ট ম্যাচিং।`,
          95
        );
      }
      continue;
    }

    // Rule 2: Smart Casual / Everyday
    const matchBottom = bottoms.find((b) => b.id !== top.id && b.category === top.category) || bottoms.find((b) => b.id !== top.id);
    const matchLayer = layers.find((l) => l.id !== top.id && l.id !== matchBottom?.id);
    const chosen = [top, matchBottom, matchLayer].filter(Boolean) as GarmentItem[];
    if (chosen.length >= 2) {
      const isWinter = /winter|all/i.test(chosen[chosen.length - 1].season);
      buildLook(
        chosen,
        `${top.color} ${isWinter ? "Layering" : "Everyday"} Edit`,
        `${top.color} ${isWinter ? "শীতকালীন লেয়ার" : "দৈনন্দিন"} কম্বো`,
        isWinter ? "Winter Layer" : "Smart Casual",
        isWinter ? "শীতকালীন" : "স্মার্ট ক্যাজুয়াল",
        `High-harmony pairing across ${top.color.toLowerCase()} & ${chosen
          .slice(1)
          .map((x) => x.color.toLowerCase())
          .join(", ")} using in-stock sizes.`,
        `রঙ ও ফেব্রিকের সামঞ্জস্য রেখে স্টকের পণ্য দিয়ে তৈরি কম্বো।`,
        matchBottom ? computeColorHarmony(top, matchBottom) : 87
      );
    }
  }

  // Fallback: ensure at least a couple looks even with minimal categories
  if (looks.length < 3 && inStock.length >= 2) {
    for (let i = 0; i < inStock.length - 1 && looks.length < Math.min(maxLooks, 4); i++) {
      const a = inStock[i];
      const b = inStock.find((x, idx) => idx > i && x.category !== a.category) || inStock[i + 1];
      if (!b || b.id === a.id) continue;
      buildLook(
        [a, b],
        `${a.color} Duo Pairing`,
        `${a.color} ডুও কম্বো`,
        "Everyday",
        "দৈনন্দিন",
        `Quick floor cross-sell matching ${a.subType} with ${b.subType}.`,
        `দ্রুত ফ্লোর ক্রস-সেলের জন্য ${a.name} ও ${b.name} একত্রে।`,
        computeColorHarmony(a, b)
      );
    }
  }

  return looks.sort((a, b) => b.harmonyScore - a.harmonyScore).slice(0, maxLooks);
}
