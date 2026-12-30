import { AttendanceStatus, CartSeedRequest, ShopState } from "../types";
import { formatCurrency, getGarmentTotalUnits, getZeroStockSizes, isLowStockGarment } from "./storage";
import { getFirstAvailableSize } from "./stylistEngine";

export type VoiceCommandLang = "en-US" | "bn-BD";

export interface VoiceCommandExecution {
  matched: boolean;
  actionType?:
    | "add_to_cart"
    | "mark_attendance"
    | "low_stock"
    | "cash_sale"
    | "sales_summary"
    | "open_view";
  spokenText: string;
  displayText: string;
  toastText?: string;
  cartSeed?: CartSeedRequest;
  attendanceUpdate?: { employeeId: string; employeeName: string; status: AttendanceStatus };
  quickCashSale?: {
    amount: number;
    garmentId?: string;
    size?: string;
  };
}

const BN_DIGIT_MAP: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

export function normalizeDigits(raw: string): string {
  return raw.replace(/[০-৯]/g, (d) => BN_DIGIT_MAP[d] ?? d);
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function speakFloorFeedback(text: string, speechLang: VoiceCommandLang): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[#*_`~]/g, "").replace(/\n+/g, " ");
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = /[\u0980-\u09FF]/.test(cleaned) ? "bn-BD" : speechLang;
    utterance.rate = 0.98;
    window.speechSynthesis.speak(utterance);
  } catch {
    // ignore speech synthesis restrictions
  }
}

function findEmployeeByKeyword(text: string, state: ShopState) {
  const lower = text.toLowerCase();
  // Exact or substring first name match
  return state.employees.find((emp) => {
    const full = emp.name.toLowerCase();
    const first = full.split(/\s+/)[0];
    return (
      lower.includes(full) ||
      (first.length >= 3 && lower.includes(first)) ||
      lower.includes(emp.code.toLowerCase())
    );
  });
}

const BN_GARMENT_SYNONYMS: Array<[RegExp, string[]]> = [
  [/পাঞ্জাবি|panjabi|punjabi/i, ["panjabi", "punjabi"]],
  [/কুর্তি|kurti/i, ["kurti"]],
  [/শার্ট|shirt/i, ["shirt"]],
  [/ডেনিম|জিন্স|denim|jeans/i, ["denim", "jean"]],
  [/চিনো|প্যান্ট|chino|pant|trouser/i, ["chino", "pant", "trouser"]],
  [/ব্লেজার|জ্যাকেট|কোট|blazer|jacket|coat/i, ["blazer", "jacket", "coat"]],
  [/শাল|ওড়না|দোপাট্টা|shawl|dupatta|stole/i, ["shawl", "dupatta", "stole"]],
  [/পোলো|টি-শার্ট|polo|t-shirt|tee/i, ["polo", "t-shirt", "tee"]],
  [/পালাজ্জো|palazzo/i, ["palazzo"]],
  [/বেল্ট|belt/i, ["belt"]],
];

function findGarmentByKeyword(text: string, state: ShopState) {
  const lower = text.toLowerCase();

  // Direct SKU match
  const skuMatch = state.inventory.find((g) => lower.includes(g.sku.toLowerCase()));
  if (skuMatch) return skuMatch;

  // Synonym match
  for (const [regex, keywords] of BN_GARMENT_SYNONYMS) {
    if (regex.test(text)) {
      const hit = state.inventory.find(
        (g) =>
          getGarmentTotalUnits(g) > 0 &&
          keywords.some((kw) => `${g.name} ${g.subType}`.toLowerCase().includes(kw))
      );
      if (hit) return hit;
    }
  }

  // Fuzzy token overlap against product names
  const tokens = lower.split(/\s+/).filter((t) => t.length >= 3);
  let best = null as (typeof state.inventory)[number] | null;
  let bestScore = 0;
  for (const g of state.inventory) {
    const hay = `${g.name} ${g.subType} ${g.color} ${g.fabric}`.toLowerCase();
    let score = 0;
    for (const tk of tokens) {
      if (hay.includes(tk)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = g;
    }
  }
  return bestScore > 0 ? best : null;
}

export function parseAndExecuteFloorCommand(
  rawTranscript: string,
  state: ShopState,
  lang: "en" | "bn"
): VoiceCommandExecution {
  const bn = lang === "bn" || /[\u0980-\u09FF]/.test(rawTranscript);
  const normalized = normalizeDigits(rawTranscript.trim());
  const lower = normalized.toLowerCase();

  if (!normalized) {
    return {
      matched: false,
      spokenText: bn ? "কোনো নির্দেশনা পাওয়া যায়নি।" : "No command detected.",
      displayText: bn ? "কোনো নির্দেশনা পাওয়া যায়নি।" : "No command detected.",
    };
  }

  // 1. Attendance update: "Mark Farzana present" / "ফারজানাকে উপস্থিত দেখাও"
  if (/(mark|set|হাজিরা|উপস্থিত|অনুপস্থিত|ছুটি|present|absent|leave|half day)/i.test(normalized)) {
    const emp = findEmployeeByKeyword(normalized, state);
    if (emp) {
      let status: AttendanceStatus = "Present";
      if (/absent|অনুপস্থিত|নাই/i.test(normalized)) status = "Absent";
      else if (/half|অর্ধেক|হাফ/i.test(normalized)) status = "Half Day";
      else if (/leave|ছুটি/i.test(normalized)) status = "Leave";

      const statusLabel = bn
        ? status === "Present"
          ? "উপস্থিত"
          : status === "Absent"
            ? "অনুপস্থিত"
            : status === "Half Day"
              ? "অর্ধদিবস"
              : "ছুটি"
        : status;

      return {
        matched: true,
        actionType: "mark_attendance",
        attendanceUpdate: {
          employeeId: emp.id,
          employeeName: emp.name,
          status,
        },
        spokenText: bn
          ? `${emp.name}-কে ${statusLabel} হিসেবে চিহ্নিত করা হয়েছে।`
          : `Marked ${emp.name} as ${status}.`,
        displayText: bn
          ? `✅ হাজিরা আপডেট: ${emp.name} → ${statusLabel}`
          : `✅ Attendance updated: ${emp.name} → ${status}`,
        toastText: bn
          ? `${emp.name}: ${statusLabel}`
          : `${emp.name} marked ${status}`,
      };
    }
  }

  // 2. Low stock check: "Low stock" / "কম স্টক"
  if (/(low stock|out of stock|stock alert|কম স্টক|স্টক কম|স্টক শেষ)/i.test(normalized)) {
    const alerts = state.inventory.filter(
      (g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0
    );
    if (alerts.length === 0) {
      const msg = bn
        ? "সব পণ্যের স্টক ঠিক আছে — কোনো সতর্কতা নেই।"
        : "All garments are well stocked right now.";
      return { matched: true, actionType: "low_stock", spokenText: msg, displayText: msg };
    }
    const list = alerts
      .slice(0, 5)
      .map((g) => {
        const zero = getZeroStockSizes(g);
        const total = getGarmentTotalUnits(g);
        return `• ${g.sku} ${g.name} (${total} pcs${zero.length ? `, 0 in ${zero.join("/")}` : ""})`;
      })
      .join("\n");
    return {
      matched: true,
      actionType: "low_stock",
      spokenText: bn
        ? `${alerts.length}টি পণ্যের স্টক কম আছে। শীর্ষে রয়েছে ${alerts[0].name}।`
        : `${alerts.length} garments have low stock or sold-out sizes, starting with ${alerts[0].name}.`,
      displayText: bn
        ? `⚠️ ${alerts.length}টি পণ্যে স্টক সতর্কতা:\n${list}`
        : `⚠️ ${alerts.length} stock alerts:\n${list}`,
    };
  }

  // 3. Today / Total Sales Revenue query: "কত টাকা বিক্রি হয়েছে?" / "how much sold"
  if (
    /(কত টাকা বিক্রি|আজকের বিক্রি|মোট বিক্রি|how much sold|sales today|total sales|revenue today)/i.test(
      normalized
    )
  ) {
    const completed = (state.sales || []).filter((s) => s.status === "Completed");
    const total = completed.reduce((s, r) => s + r.total, 0);
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayTotal = completed
      .filter((s) => s.createdAt.slice(0, 10) === todayKey)
      .reduce((s, r) => s + r.total, 0);
    const display = bn
      ? `💰 মোট সম্পন্ন POS বিক্রি: ${formatCurrency(total, state.currency)} (${completed.length}টি ইনভয়েস)\nআজকের বিক্রি: ${formatCurrency(todayTotal, state.currency)}`
      : `💰 Total completed POS sales: ${formatCurrency(total, state.currency)} (${completed.length} invoices)\nToday: ${formatCurrency(todayTotal, state.currency)}`;
    const spoken = bn
      ? `মোট সম্পন্ন বিক্রি ${Math.round(total)} টাকা, মোট ${completed.length}টি ইনভয়েস।`
      : `Total completed sales are ${formatCurrency(total, state.currency)} across ${completed.length} invoices.`;
    return {
      matched: true,
      actionType: "sales_summary",
      spokenText: spoken,
      displayText: display,
    };
  }

  // 4. Add to POS cart: "Add 2 Panjabi size L to cart" / "২টা পাঞ্জাবি L কার্টে যোগ করো"
  if (/(add|cart|কার্ট|যোগ|দাও|নিন)/i.test(normalized)) {
    const garment = findGarmentByKeyword(normalized, state);
    if (garment) {
      const qtyMatch = normalized.match(/\b(\d+)\s*(?:x|pcs?|pieces?|টা|টি)?\b/i);
      const qty = Math.max(1, Math.min(20, qtyMatch ? Number(qtyMatch[1]) : 1));
      const sizeMatch = normalized.match(/\b(?:size|সাইজ)?\s*(XXL|XL|XS|S|M|L|30|32|34|36|38|4Y|6Y|8Y|10Y|12Y|Free)\b/i);
      const requestedSize = sizeMatch ? sizeMatch[1].toUpperCase() : undefined;
      const availableSizes = Object.keys(garment.sizes);
      const chosenSize =
        requestedSize && availableSizes.find((s) => s.toUpperCase() === requestedSize)
          ? availableSizes.find((s) => s.toUpperCase() === requestedSize)!
          : getFirstAvailableSize(garment);
      const availableQty = garment.sizes[chosenSize] ?? 0;
      const finalQty = availableQty > 0 ? Math.min(qty, availableQty) : 0;

      if (finalQty <= 0) {
        const msg = bn
          ? `${garment.name} (সাইজ ${chosenSize}) স্টকে নেই।`
          : `${garment.name} (size ${chosenSize}) is currently out of stock.`;
        return { matched: true, actionType: "add_to_cart", spokenText: msg, displayText: `⚠️ ${msg}` };
      }

      const cartSeed: CartSeedRequest = {
        id: `voice-${Date.now()}`,
        openPos: true,
        note: `Voice command: "${rawTranscript.trim()}"`,
        lines: [
          {
            garmentId: garment.id,
            sku: garment.sku,
            garmentName: garment.name,
            size: chosenSize,
            quantity: finalQty,
            unitPrice: garment.retailPrice,
            lineTotal: finalQty * garment.retailPrice,
          },
        ],
      };

      return {
        matched: true,
        actionType: "add_to_cart",
        cartSeed,
        spokenText: bn
          ? `${finalQty}টি ${garment.name} সাইজ ${chosenSize} কার্টে যোগ করা হয়েছে।`
          : `Added ${finalQty} ${garment.name} size ${chosenSize} to POS cart.`,
        displayText: bn
          ? `🛒 কার্টে যোগ হয়েছে: ${finalQty} × ${garment.name} (${chosenSize}) · ${formatCurrency(finalQty * garment.retailPrice, state.currency)}`
          : `🛒 Added to cart: ${finalQty} × ${garment.name} (${chosenSize}) · ${formatCurrency(finalQty * garment.retailPrice, state.currency)}`,
        toastText: bn
          ? `কার্টে যোগ: ${garment.sku} (${chosenSize}) ×${finalQty}`
          : `Added to cart: ${garment.sku} (${chosenSize}) ×${finalQty}`,
      };
    }
  }

  // 5. Quick cash sale: "Cash sale 2500" / "ক্যাশ বিক্রি ২৫০০"
  if (/(cash sale|quick sale|ক্যাশ বিক্রি|নগদ বিক্রি)/i.test(normalized)) {
    const amtMatch = normalized.match(/(\d[\d,]*)/);
    const amount = amtMatch ? Number(amtMatch[1].replace(/,/g, "")) : 0;
    if (amount > 0) {
      // Find closest priced in-stock item so POS stays 100% inventory-backed
      const inStock = state.inventory.filter((g) => getGarmentTotalUnits(g) > 0);
      const closest =
        inStock.sort(
          (a, b) => Math.abs(a.retailPrice - amount) - Math.abs(b.retailPrice - amount)
        )[0] || null;

      if (closest) {
        const size = getFirstAvailableSize(closest);
        const discountAmount = Math.max(0, closest.retailPrice - amount);
        return {
          matched: true,
          actionType: "cash_sale",
          cartSeed: {
            id: `voice-sale-${Date.now()}`,
            openPos: true,
            discountAmount,
            note: `Voice cash sale target: ${formatCurrency(amount, state.currency)}`,
            lines: [
              {
                garmentId: closest.id,
                sku: closest.sku,
                garmentName: closest.name,
                size,
                quantity: 1,
                unitPrice: amount,
                lineTotal: amount,
              },
            ],
          },
          spokenText: bn
            ? `${formatCurrency(amount, state.currency)} ক্যাশ বিক্রির জন্য ${closest.name} POS কার্টে প্রস্তুত।`
            : `Prepared ${formatCurrency(amount, state.currency)} cash sale in POS cart using ${closest.name}.`,
          displayText: bn
            ? `💵 ক্যাশ সেল প্রস্তুত (${formatCurrency(amount, state.currency)}): ${closest.sku} ${closest.name} (${size})`
            : `💵 Cash sale ready (${formatCurrency(amount, state.currency)}): ${closest.sku} ${closest.name} (${size})`,
          toastText: bn
            ? `ক্যাশ সেল প্রস্তুত: ${formatCurrency(amount, state.currency)}`
            : `Cash sale ready: ${formatCurrency(amount, state.currency)}`,
        };
      }
    }
  }

  return {
    matched: false,
    spokenText: bn ? "আমি এই কমান্ডটি বুঝতে পারিনি।" : "I didn't match a direct floor command.",
    displayText: "",
  };
}
