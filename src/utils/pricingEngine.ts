import { GarmentItem, ShopState, WeatherMode } from "../types";
import { getGarmentTotalUnits, getMarginPercent } from "./storage";

export interface DynamicPricingProposal {
  garment: GarmentItem;
  totalUnits: number;
  soldLast30d: number;
  sellThroughPct: number;
  badgeEn: string;
  badgeBn: string;
  tone: "emerald" | "amber" | "rose" | "indigo";
  recommendedDiscountPct: number;
  promoPrice: number;
  profitBefore: number;
  profitAfter: number;
  marginBefore: number;
  marginAfter: number;
  reasonEn: string;
  reasonBn: string;
  priorityScore: number;
}

export const WEATHER_MODE_META: Record<
  WeatherMode,
  { labelEn: string; labelBn: string; noteEn: string; noteBn: string }
> = {
  Normal: {
    labelEn: "Normal",
    labelBn: "স্বাভাবিক",
    noteEn: "Balanced weekday margin rules active.",
    noteBn: "সপ্তাহের সাধারণ মার্জিন নিয়ম চালু আছে।",
  },
  "Cold Wave": {
    labelEn: "Cold Wave",
    labelBn: "শৈত্যপ্রবাহ",
    noteEn: "Boosts Outerwear & Shawl combo visibility.",
    noteBn: "জ্যাকেট ও শালের কম্বো প্রোমো প্রাধান্য পাচ্ছে।",
  },
  Heatwave: {
    labelEn: "Heatwave",
    labelBn: "তীব্র গরম",
    noteEn: "Promotes lightweight cotton & linen turnover.",
    noteBn: "হালকা সুতি ও লিনেন পোশাকে ফোকাস করা হচ্ছে।",
  },
  "Eid Peak": {
    labelEn: "Eid Peak",
    labelBn: "ঈদ মৌসুম",
    noteEn: "Protects full margins on festive ethnic stock.",
    noteBn: "পাঞ্জাবি ও উৎসবের পোশাকে ফুল মার্জিন সুরক্ষিত।",
  },
  "Rainy Slow Day": {
    labelEn: "Rainy Slow Day",
    labelBn: "বৃষ্টির দিন",
    noteEn: "Unlocks flash walk-in promos to lift footfall.",
    noteBn: "ক্রেতা বাড়াতে ফ্ল্যাশ ডিসকাউন্ট চালু আছে।",
  },
};

export function generatePricingProposals(
  state: ShopState,
  weather: WeatherMode
): DynamicPricingProposal[] {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0=Sun, 5=Fri, 6=Sat (Dhaka weekend)
  const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;
  const hour = now.getHours();
  const isEveningRush = hour >= 17 && hour <= 21;

  // Compute units sold per garment from real stock movements + sales
  const soldByGarment = new Map<string, number>();
  for (const mov of state.movements) {
    if (mov.type === "Sale") {
      soldByGarment.set(
        mov.garmentId,
        (soldByGarment.get(mov.garmentId) || 0) + Math.abs(mov.delta)
      );
    }
  }
  for (const sale of state.sales || []) {
    if (sale.status !== "Completed") continue;
    for (const line of sale.items) {
      soldByGarment.set(
        line.garmentId,
        Math.max(soldByGarment.get(line.garmentId) || 0, line.quantity)
      );
    }
  }

  const proposals: DynamicPricingProposal[] = [];

  for (const g of state.inventory) {
    const totalUnits = getGarmentTotalUnits(g);
    if (totalUnits <= 0) continue;

    const soldLast30d = soldByGarment.get(g.id) || 0;
    const sellThroughPct = Math.round((soldLast30d / Math.max(1, totalUnits + soldLast30d)) * 100);
    const marginBefore = getMarginPercent(g.costPrice, g.retailPrice);
    const profitBefore = Math.round(g.retailPrice - g.costPrice);

    const lowSingleSizes = Object.entries(g.sizes).filter(([, q]) => q === 1);
    const isOuterOrWarm =
      g.category === "Outerwear" || /shawl|blazer|jacket|coat|sweater|wool/i.test(`${g.subType} ${g.fabric} ${g.name}`);
    const isLightCotton = /cotton|linen|muslin|lawn/i.test(`${g.fabric} ${g.name}`);
    const isEthnicFestive =
      g.category === "Ethnic & Formal" || /panjabi|kurti|kameez|saree/i.test(`${g.subType} ${g.name}`);

    let recommendedDiscountPct = 0;
    let badgeEn = "";
    let badgeBn = "";
    let reasonEn = "";
    let reasonBn = "";
    let tone: DynamicPricingProposal["tone"] = "indigo";
    let priorityScore = 0;

    // Rule 1: Last piece urgency
    if (totalUnits <= 3 || (lowSingleSizes.length >= 1 && totalUnits <= 6)) {
      const sizeText = lowSingleSizes.map(([s]) => s).slice(0, 2).join("/") || "stock";
      badgeEn = `Final Piece (${sizeText})`;
      badgeBn = `শেষ পিস (${sizeText})`;
      tone = "rose";
      recommendedDiscountPct = 0;
      reasonEn = `Only ${totalUnits} left (${sizeText} down to 1). Hold full price and highlight urgency on floor.`;
      reasonBn = `মাত্র ${totalUnits} পিস বাকি (${sizeText} মাত্র ১টি)। দাম না কমিয়ে 'Final Piece' হিসেবে দেখান।`;
      priorityScore = 88;
    }
    // Rule 2: Cold Wave outerwear promo
    else if (weather === "Cold Wave" && isOuterOrWarm) {
      badgeEn = "Cold Wave Combo";
      badgeBn = "শীতের কম্বো";
      tone = "indigo";
      recommendedDiscountPct = isEveningRush ? 5 : 8;
      reasonEn = `Cold Wave active with ${totalUnits} pcs in stock. Small bundle discount drives evening jacket conversion.`;
      reasonBn = `শৈত্যপ্রবাহ চলছে (${totalUnits} পিস মজুদ)। ছোট কম্বো ছাড়ে দ্রুত বিক্রি বাড়বে।`;
      priorityScore = 95;
    }
    // Rule 3: Heatwave cotton push
    else if (weather === "Heatwave" && isLightCotton) {
      badgeEn = "Summer Breathable";
      badgeBn = "গরমের স্পেশাল";
      tone = "emerald";
      recommendedDiscountPct = 6;
      reasonEn = `Heatwave demand favors ${g.fabric}. Feature front-rack bundle offer while preserving margin.`;
      reasonBn = `তীব্র গরমে ${g.fabric} পোশাকের চাহিদা বেশি — সামান্য ছাড়ে দ্রুত বিক্রি হবে।`;
      priorityScore = 90;
    }
    // Rule 4: Eid Peak margin guard
    else if (weather === "Eid Peak" && isEthnicFestive) {
      badgeEn = "Peak Demand · Hold";
      badgeBn = "ঈদ চাহিদা · ফুল প্রাইস";
      tone = "emerald";
      recommendedDiscountPct = 0;
      reasonEn = `Eid Peak protects full ${marginBefore}% margin on festive ${g.subType}. Bundle with accessories instead of discounting.`;
      reasonBn = `ঈদের ভরা মৌসুমে ${marginBefore}% পূর্ণ মার্জিন ধরে রাখুন; ছাড়ের বদলে কম্বো অফার দিন।`;
      priorityScore = 92;
    }
    // Rule 5: Rainy Slow Day walk-in flash deal
    else if (weather === "Rainy Slow Day" && marginBefore >= 38) {
      badgeEn = "Rainy Flash Deal";
      badgeBn = "বৃষ্টির ফ্ল্যাশ ডিল";
      tone = "amber";
      recommendedDiscountPct = isWeekend ? 10 : 12;
      reasonEn = `Slow rainy footfall — high ${marginBefore}% margin safely supports a flash walk-in offer.`;
      reasonBn = `বৃষ্টির দিনে ক্রেতা কম — ${marginBefore}% ভালো মার্জিন থাকায় ফ্ল্যাশ ছাড় দেওয়া নিরাপদ।`;
      priorityScore = 86;
    }
    // Rule 6: Slow-moving high-stock item
    else if (totalUnits >= g.reorderLevel * 1.6 && sellThroughPct < 20 && marginBefore >= 35) {
      badgeEn = isWeekend ? "Weekend Bundle" : "Slow Mover";
      badgeBn = isWeekend ? "উইকএন্ড বান্ডেল" : "স্লো স্টক";
      tone = "amber";
      recommendedDiscountPct = isWeekend ? 8 : 10;
      reasonEn = `${totalUnits} pcs remaining with ${sellThroughPct}% sell-through. Suggest ${
        isWeekend ? 8 : 10
      }% bundle discount to clear rack.`;
      reasonBn = `${totalUnits} পিস মজুদ আছে কিন্তু বিক্রি গতি ${sellThroughPct}%। র‍্যাক খালি করতে ${
        isWeekend ? 8 : 10
      }% ছাড় দিন।`;
      priorityScore = 82;
    } else if (marginBefore >= 48) {
      badgeEn = "Healthy Margin";
      badgeBn = "উচ্চ মার্জিন";
      tone = "emerald";
      recommendedDiscountPct = isEveningRush ? 5 : 7;
      reasonEn = `Strong ${marginBefore}% margin gives safe headroom for a limited-time floor promo.`;
      reasonBn = `${marginBefore}% উচ্চ মার্জিন থাকায় ফ্লোরে স্বল্পমেয়াদি অফার দেওয়া সহজ।`;
      priorityScore = 60;
    } else {
      continue;
    }

    const promoPrice = Math.round(g.retailPrice * (1 - recommendedDiscountPct / 100));
    const profitAfter = Math.round(promoPrice - g.costPrice);
    const marginAfter = getMarginPercent(g.costPrice, promoPrice);

    proposals.push({
      garment: g,
      totalUnits,
      soldLast30d,
      sellThroughPct,
      badgeEn,
      badgeBn,
      tone,
      recommendedDiscountPct,
      promoPrice,
      profitBefore,
      profitAfter,
      marginBefore,
      marginAfter,
      reasonEn,
      reasonBn,
      priorityScore,
    });
  }

  return proposals.sort((a, b) => b.priorityScore - a.priorityScore).slice(0, 8);
}
