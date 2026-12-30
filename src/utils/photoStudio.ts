import { GarmentCategory } from "../types";

export interface ExtractedColorSwatch {
  hex: string;
  nameEn: string;
  nameBn: string;
}

const REFERENCE_COLORS: Array<{ r: number; g: number; b: number; en: string; bn: string }> = [
  { r: 15, g: 33, b: 61, en: "Navy", bn: "নেভি ব্লু" },
  { r: 23, g: 25, b: 30, en: "Jet Black", bn: "কালো" },
  { r: 71, g: 85, b: 105, en: "Charcoal", bn: "চারকোল" },
  { r: 241, g: 245, b: 249, en: "Ivory White", bn: "আইভরি সাদা" },
  { r: 214, g: 198, b: 176, en: "Sand Beige", bn: "বেইজ" },
  { r: 109, g: 27, b: 42, en: "Maroon", bn: "মেরুন" },
  { r: 190, g: 18, b: 60, en: "Crimson Rose", bn: "গোলাপি লাল" },
  { r: 225, g: 29, b: 72, en: "Rose Pink", bn: "রোজ পিঙ্ক" },
  { r: 5, g: 150, b: 105, en: "Emerald", bn: "এমেরাল্ড সবুজ" },
  { r: 77, g: 107, b: 60, en: "Olive Green", bn: "অলিভ সবুজ" },
  { r: 13, g: 148, b: 136, en: "Teal", bn: "টিল নীল" },
  { r: 29, g: 78, b: 216, en: "Royal Blue", bn: "রয়েল ব্লু" },
  { r: 56, g: 189, b: 248, en: "Sky Blue", bn: "আকাশি" },
  { r: 202, g: 138, b: 4, en: "Mustard Gold", bn: "মাস্টার্ড গোল্ড" },
  { r: 194, g: 89, b: 63, en: "Terracotta", bn: "টেরাকোটা" },
  { r: 107, g: 66, b: 38, en: "Espresso Brown", bn: "বাদামি" },
  { r: 124, g: 58, b: 237, en: "Royal Plum", bn: "বেগুনি" },
];

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function nearestColorName(r: number, g: number, b: number): { nameEn: string; nameBn: string } {
  let best = REFERENCE_COLORS[0];
  let bestDist = Infinity;
  for (const ref of REFERENCE_COLORS) {
    const d = (r - ref.r) ** 2 + (g - ref.g) ** 2 + (b - ref.b) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = ref;
    }
  }
  return { nameEn: best.en, nameBn: best.bn };
}

/**
 * Client-side bucket quantization to find the dominant non-white garment swatch.
 */
export function extractDominantSwatchFromCanvas(canvas: HTMLCanvasElement): ExtractedColorSwatch {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { hex: "#0F213D", nameEn: "Navy", nameBn: "নেভি ব্লু" };

  const w = canvas.width;
  const h = canvas.height;
  // Focus on center 60% crop to skip walls/backdrops
  const sx = Math.floor(w * 0.2);
  const sy = Math.floor(h * 0.2);
  const sw = Math.max(1, Math.floor(w * 0.6));
  const sh = Math.max(1, Math.floor(h * 0.6));
  const data = ctx.getImageData(sx, sy, sw, sh).data;

  const buckets = new Map<string, { count: number; rSum: number; gSum: number; bSum: number }>();

  for (let i = 0; i < data.length; i += 16) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 180) continue;
    // Skip near-pure white background pixels
    if (r > 235 && g > 235 && b > 235) continue;

    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const entry = buckets.get(key) || { count: 0, rSum: 0, gSum: 0, bSum: 0 };
    entry.count += 1;
    entry.rSum += r;
    entry.gSum += g;
    entry.bSum += b;
    buckets.set(key, entry);
  }

  let top = { count: 0, rSum: 15, gSum: 33, bSum: 61 };
  for (const val of buckets.values()) {
    if (val.count > top.count) top = val;
  }

  const avgR = top.count > 0 ? top.rSum / top.count : 15;
  const avgG = top.count > 0 ? top.gSum / top.count : 33;
  const avgB = top.count > 0 ? top.bSum / top.count : 61;
  const names = nearestColorName(avgR, avgG, avgB);
  return {
    hex: rgbToHex(avgR, avgG, avgB),
    nameEn: names.nameEn,
    nameBn: names.nameBn,
  };
}

/**
 * Applies square/portrait center crop, auto-brightness/contrast boost, and optional chroma-key white backdrop cleanup.
 */
export function processGarmentCanvas(
  sourceImg: HTMLImageElement,
  targetCanvas: HTMLCanvasElement,
  opts: { brightness: number; contrast: number; whiteCleanup: number; maxSize?: number }
): ExtractedColorSwatch {
  const maxDim = opts.maxSize ?? 360;
  const nw = sourceImg.naturalWidth || 400;
  const nh = sourceImg.naturalHeight || 400;
  const side = Math.min(nw, nh);
  const sx = Math.floor((nw - side) / 2);
  const sy = Math.floor((nh - side) / 2);

  targetCanvas.width = maxDim;
  targetCanvas.height = maxDim;
  const ctx = targetCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { hex: "#0F213D", nameEn: "Navy", nameBn: "নেভি ব্লু" };

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, maxDim, maxDim);
  ctx.drawImage(sourceImg, sx, sy, side, side, 0, 0, maxDim, maxDim);

  const imgData = ctx.getImageData(0, 0, maxDim, maxDim);
  const d = imgData.data;
  const contrastFactor = (259 * (opts.contrast + 255)) / (255 * (259 - opts.contrast));
  const whiteThreshold = 255 - opts.whiteCleanup * 0.9; // 0..100 slider -> 255..165

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    // Brightness & contrast
    r = contrastFactor * (r + opts.brightness - 128) + 128;
    g = contrastFactor * (g + opts.brightness - 128) + 128;
    b = contrastFactor * (b + opts.brightness - 128) + 128;

    r = Math.max(0, Math.min(255, r));
    g = Math.max(0, Math.min(255, g));
    b = Math.max(0, Math.min(255, b));

    // Optional light backdrop chroma-key to crisp pure white
    if (opts.whiteCleanup > 0) {
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum >= whiteThreshold && sat < 28 + opts.whiteCleanup * 0.2) {
        r = 255;
        g = 255;
        b = 255;
      }
    }

    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }

  ctx.putImageData(imgData, 0, 0);
  return extractDominantSwatchFromCanvas(targetCanvas);
}

/**
 * Computes retail price from supplier cost + target gross margin %,
 * cleanly rounded to nearest ৳50 or ৳90 psychological price ending.
 */
export function calculateSuggestedRetailPrice(
  costPrice: number,
  targetMarginPct: number,
  ending: 50 | 90 = 90
): number {
  const safeCost = Math.max(0, Number(costPrice) || 0);
  const safeMargin = Math.max(5, Math.min(85, Number(targetMarginPct) || 40));
  const raw = safeCost / (1 - safeMargin / 100);
  const baseHundred = Math.floor(raw / 100) * 100;
  const candidate = baseHundred + ending;
  if (candidate < raw - 20) return baseHundred + 100 + ending;
  return Math.max(ending, candidate);
}

export function buildBilingualProductTemplate(
  category: GarmentCategory,
  fabric: string,
  colorEn: string,
  colorBn: string,
  subType: string
): { titleEn: string; titleBn: string; descEn: string; descBn: string } {
  const catBnMap: Record<GarmentCategory, string> = {
    "Men's": "পুরুষদের",
    "Women's": "নারীদের",
    Kids: "বাচ্চাদের",
    "Ethnic & Formal": "ঐতিহ্যবাহী ও ফরমাল",
    Outerwear: "শীতকালীন আউটারওয়্যার",
    Accessories: "অনুষঙ্গ",
  };
  const cleanSub = subType.trim() || "Garment";
  const cleanFab = fabric.trim() || "Cotton";
  return {
    titleEn: `${colorEn} ${cleanFab} ${cleanSub}`,
    titleBn: `${colorBn} ${cleanFab} ${cleanSub} (${catBnMap[category]})`,
    descEn: `Handpicked ${colorEn.toLowerCase()} ${cleanFab.toLowerCase()} ${cleanSub.toLowerCase()} from our ${category} collection. Tailored for Dhaka climate comfort and crisp retail drape.`,
    descBn: `${catBnMap[category]} সংগ্রহের প্রিমিয়াম ${colorBn} ${cleanFab} ${cleanSub}। ঢাকার আবহাওয়ায় আরামদায়ক ও নিখুঁত ফিনিশিং।`,
  };
}
