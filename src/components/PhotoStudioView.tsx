import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Camera, Check, Package, RotateCcw, Sparkles, Upload } from "lucide-react";
import { CartSeedRequest, GarmentCategory, GarmentItem, Supplier } from "../types";
import {
  buildBilingualProductTemplate,
  calculateSuggestedRetailPrice,
  ExtractedColorSwatch,
  processGarmentCanvas,
} from "../utils/photoStudio";
import { formatCurrency, getGarmentTotalUnits } from "../utils/storage";
import { useI18n } from "../i18n/translations";
import { StylistStudio } from "./StylistStudio";

interface PhotoStudioViewProps {
  currency: string;
  inventory: GarmentItem[];
  suppliers: Supplier[];
  onSaveGarment: (item: GarmentItem, isNew: boolean) => void;
  onNavigateInventory: () => void;
  onAddOutfitToCart: (seed: CartSeedRequest) => void;
}

const CATEGORIES: GarmentCategory[] = [
  "Men's",
  "Women's",
  "Ethnic & Formal",
  "Outerwear",
  "Kids",
  "Accessories",
];

const FABRICS = ["Cotton", "Muslin", "Linen", "Denim", "Silk Blend", "Twill", "Knit Wool"];
const SUBTYPES = [
  "Panjabi",
  "Kurti",
  "Shirt",
  "Denim Jeans",
  "Chino Pant",
  "Blazer",
  "Shawl",
  "Dupatta",
  "Polo",
];

export function PhotoStudioView({
  currency,
  inventory,
  suppliers,
  onSaveGarment,
  onNavigateInventory,
  onAddOutfitToCart,
}: PhotoStudioViewProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";
  const [studioTab, setStudioTab] = useState<"photo" | "stylist">("photo");

  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [brightness, setBrightness] = useState(12);
  const [contrast, setContrast] = useState(18);
  const [whiteCleanup, setWhiteCleanup] = useState(25);
  const [swatch, setSwatch] = useState<ExtractedColorSwatch>({
    hex: "#0F213D",
    nameEn: "Navy",
    nameBn: "নেভি ব্লু",
  });

  const [category, setCategory] = useState<GarmentCategory>("Ethnic & Formal");
  const [fabric, setFabric] = useState("Cotton");
  const [subType, setSubType] = useState("Panjabi");
  const [season, setSeason] = useState("All-Season");
  const [sku, setSku] = useState(`AG-PH-${101 + inventory.length}`);
  const [titleEn, setTitleEn] = useState("Navy Cotton Panjabi");
  const [descEn, setDescEn] = useState("");
  const [descBn, setDescBn] = useState("");
  const [costPrice, setCostPrice] = useState("1150");
  const [targetMargin, setTargetMargin] = useState(45);
  const [ending, setEnding] = useState<50 | 90>(90);
  const [rackLocation, setRackLocation] = useState("A-1");
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || "");
  const [qtyEach, setQtyEach] = useState("4");
  const [lastSaved, setLastSaved] = useState<GarmentItem | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSku(`AG-PH-${101 + inventory.length}`);
  }, [inventory.length]);

  useEffect(() => {
    const tpl = buildBilingualProductTemplate(
      category,
      fabric,
      swatch.nameEn,
      swatch.nameBn,
      subType
    );
    setTitleEn(tpl.titleEn);
    setDescEn(tpl.descEn);
    setDescBn(tpl.descBn);
  }, [category, fabric, subType, swatch.nameEn, swatch.nameBn]);

  useEffect(() => {
    if (!sourceImg || !canvasRef.current) return;
    const extracted = processGarmentCanvas(sourceImg, canvasRef.current, {
      brightness,
      contrast,
      whiteCleanup,
      maxSize: 420,
    });
    setSwatch(extracted);
  }, [sourceImg, brightness, contrast, whiteCleanup]);

  const suggestedPrice = calculateSuggestedRetailPrice(
    Number(costPrice) || 0,
    targetMargin,
    ending
  );
  const unitProfit = Math.max(0, suggestedPrice - (Number(costPrice) || 0));

  const recentPhotos = useMemo(
    () =>
      [...inventory]
        .filter((g) => Boolean(g.imageUrl))
        .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))
        .slice(0, 6),
    [inventory]
  );

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setSourceImg(img);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleAutoEnhance = () => {
    setBrightness(16);
    setContrast(24);
    setWhiteCleanup(45);
  };

  const handleReset = () => {
    setSourceImg(null);
    setBrightness(12);
    setContrast(18);
    setWhiteCleanup(25);
    setLastSaved(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim() || !sku.trim()) return;

    let imageUrl: string | undefined;
    if (sourceImg && canvasRef.current) {
      try {
        imageUrl = canvasRef.current.toDataURL("image/jpeg", 0.78);
      } catch {
        imageUrl = undefined;
      }
    }

    const perSize = Math.max(0, Math.round(Number(qtyEach) || 0));
    const item: GarmentItem = {
      id: `grm-photo-${Date.now()}`,
      sku: sku.trim().toUpperCase(),
      name: titleEn.trim(),
      category,
      subType,
      fabric,
      color: swatch.nameEn,
      colorHex: swatch.hex,
      description: bn ? descBn : descEn,
      imageUrl,
      season,
      supplierId: supplierId || suppliers[0]?.id || "sup-1",
      costPrice: Math.max(0, Number(costPrice) || 0),
      retailPrice: suggestedPrice,
      reorderLevel: 6,
      rackLocation: rackLocation.trim() || "A-1",
      sizes: { S: perSize, M: perSize, L: perSize, XL: perSize },
      updatedAt: new Date().toISOString(),
    };

    onSaveGarment(item, true);
    setLastSaved(item);
    setSourceImg(null);
    setBrightness(12);
    setContrast(18);
    setWhiteCleanup(25);
  };

  return (
    <div className="space-y-6">
      {/* Unified Studio Header + Sub-Tab Switcher */}
      <div className="apple-surface rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 uppercase tracking-wider">
            {studioTab === "photo" ? (
              <Camera className="w-3.5 h-3.5" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>
              {studioTab === "photo"
                ? bn
                  ? "ফটো-টু-প্রোডাক্ট স্টুডিও"
                  : "Photo-to-Product Studio"
                : bn
                  ? "আউটফিট ও লুকবুক স্টুডিও"
                  : "Outfit Pairing & Lookbook Studio"}
            </span>
          </div>
          <h2 className="mt-1 text-lg sm:text-xl font-bold text-[#0f213d] tracking-tight">
            {studioTab === "photo"
              ? bn
                ? "ছবি থেকে নতুন পোশাক ও দাম তৈরি করুন"
                : "Snap Garment → Auto Swatch, Copy & Margin Price"
              : bn
                ? "স্টাইলিস্ট স্টুডিও — আউটফিট পেয়ারিং ও ট্রাই-অন বোর্ড"
                : "Stylist Studio — Outfit Pairing & Lookbook Board"}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            {studioTab === "photo"
              ? bn
                ? "ক্যামেরা বা ফাইল থেকে পোশাকের ছবি তুলুন — ব্রাউজারেই রঙ শনাক্ত, ব্যাকগ্রাউন্ড ক্লিনআপ, দ্বিভাষিক নাম ও খুচরা মূল্য হিসাব হবে।"
                : "Upload or snap a garment directly in the browser to extract its dominant color swatch, clean the backdrop, generate EN/বাংলা copy, and calculate margin-based pricing."
              : bn
                ? "মজুদে থাকা পোশাক দিয়ে ম্যাচিং আউটফিট সাজান এবং এক ট্যাপে POS কার্টে বান্ডেল হিসেবে পাঠান।"
                : "Pair actual in-stock SKUs into styled looks on the interactive canvas and send full outfit bundles straight to POS."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-[rgba(15,33,61,0.06)] max-w-full overflow-x-auto touch-scroll-x">
            <button
              type="button"
              onClick={() => setStudioTab("photo")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                studioTab === "photo"
                  ? "bg-white text-[#0f213d] shadow-xs"
                  : "text-slate-600 hover:text-[#0f213d]"
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{bn ? "ফটো ক্যাটালগ" : "Photo Catalog"}</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioTab("stylist")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                studioTab === "stylist"
                  ? "bg-white text-[#0f213d] shadow-xs"
                  : "text-slate-600 hover:text-[#0f213d]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>{bn ? "স্টাইলিস্ট স্টুডিও" : "Stylist Studio"}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onNavigateInventory}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-[#0f213d] bg-slate-100 hover:bg-slate-200/80 border border-[rgba(15,33,61,0.08)] rounded-xl whitespace-nowrap shrink-0 cursor-pointer apple-press"
          >
            <Package className="w-4 h-4" />
            <span>{bn ? "পণ্য মজুদ" : "Inventory"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {studioTab === "stylist" && (
        <StylistStudio
          inventory={inventory}
          currency={currency}
          onAddOutfitToCart={onAddOutfitToCart}
        />
      )}

      {studioTab === "photo" && (
        <div className="space-y-6">
      {/* Confirmation Banner after Saving */}
      {lastSaved && (
        <div className="rounded-2xl p-4 bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Check className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-emerald-900 truncate">
                {bn ? `ক্যাটালগে যোগ হয়েছে: ${lastSaved.name}` : `Added to catalog: ${lastSaved.name}`}
              </div>
              <div className="text-xs text-emerald-800 font-mono tabular-nums">
                {lastSaved.sku} · {formatCurrency(lastSaved.retailPrice, currency)} ·{" "}
                {getGarmentTotalUnits(lastSaved)} {bn ? "পিস" : "pcs"}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateInventory}
            className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-xl hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
          >
            {bn ? "মজুদে যান" : "Open in Inventory"}
          </button>
        </div>
      )}

      {/* Main Studio Workspace */}
      <form
        onSubmit={handleSubmit}
        className="apple-surface rounded-2xl p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        {/* Left: Canvas Preview & Cleanup Controls */}
        <div className="lg:col-span-5 space-y-4">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFile}
            className="hidden"
          />

          <div className="aspect-square rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center relative">
            {sourceImg ? (
              <canvas ref={canvasRef} className="w-full h-full object-cover" />
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="p-8 text-center space-y-3 cursor-pointer w-full h-full flex flex-col items-center justify-center hover:bg-slate-100/70 transition-colors"
              >
                <div className="w-14 h-14 rounded-2xl bg-[#0f213d] text-white flex items-center justify-center shadow-sm">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="text-sm font-semibold text-[#0f213d]">
                  {bn ? "ক্যামেরা খুলুন বা ছবি আপলোড করুন" : "Tap to snap or upload garment photo"}
                </div>
                <div className="text-xs text-slate-500 max-w-[240px]">
                  {bn
                    ? "১০০% অফলাইন ক্যানভাস প্রসেসিং — কোনো এক্সটার্নাল API নেই।"
                    : "100% local HTML5 canvas processing — zero external APIs."}
                </div>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0f213d] bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>
                {sourceImg ? (bn ? "ছবি বদলান" : "Replace") : bn ? "ছবি তুলুন / আপলোড" : "Capture / Upload"}
              </span>
            </button>
            <button
              type="button"
              disabled={!sourceImg}
              onClick={handleAutoEnhance}
              className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl disabled:opacity-45 cursor-pointer transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>{bn ? "অটো এনহ্যান্স" : "Auto-Enhance"}</span>
            </button>
            {sourceImg && (
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset studio"
                title={bn ? "রিসেট" : "Reset"}
                className="min-w-[42px] min-h-[42px] flex items-center justify-center text-slate-500 hover:text-rose-700 bg-slate-100 hover:bg-rose-50 rounded-xl cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Dominant Swatch Readout */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-[rgba(15,33,61,0.08)] flex items-center gap-3">
            <span
              className="w-11 h-11 rounded-xl border border-slate-300 shrink-0 shadow-xs"
              style={{ backgroundColor: swatch.hex }}
            />
            <div className="min-w-0">
              <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                {bn ? "শনাক্তকৃত প্রধান রঙ" : "Extracted Dominant Swatch"}
              </div>
              <div className="text-sm font-semibold text-[#0f213d] truncate">
                {swatch.nameEn} ({swatch.nameBn})
              </div>
              <div className="text-[11px] font-mono text-slate-500">{swatch.hex}</div>
            </div>
          </div>

          {/* Canvas Enhancement Sliders */}
          <div className="p-4 rounded-xl bg-slate-50 border border-[rgba(15,33,61,0.08)] space-y-3 text-xs">
            <label className="block">
              <div className="flex justify-between text-slate-700 mb-1.5 font-medium">
                <span>{bn ? "উজ্জ্বলতা (Brightness)" : "Brightness"}</span>
                <span className="font-mono tabular-nums text-[#0f213d]">
                  {brightness > 0 ? `+${brightness}` : brightness}
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={50}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full accent-[#0f213d]"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-slate-700 mb-1.5 font-medium">
                <span>{bn ? "কন্ট্রাস্ট (Contrast)" : "Contrast"}</span>
                <span className="font-mono tabular-nums text-[#0f213d]">{contrast}</span>
              </div>
              <input
                type="range"
                min={-20}
                max={60}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-[#0f213d]"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-slate-700 mb-1.5 font-medium">
                <span>{bn ? "সাদা ব্যাকগ্রাউন্ড ক্লিনআপ" : "White Backdrop Cleanup"}</span>
                <span className="font-mono tabular-nums text-indigo-700">{whiteCleanup}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={whiteCleanup}
                onChange={(e) => setWhiteCleanup(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </label>
          </div>
        </div>

        {/* Right: Chips, Bilingual Copy & Target Margin Calculator */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">SKU</label>
              <input
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 py-2 text-[16px] sm:text-xs font-mono bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0f213d]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {bn ? "ক্যাটাগরি" : "Category"}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as GarmentCategory)}
                className="w-full min-h-[42px] px-3 py-2 text-sm sm:text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0f213d]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Fabric Chips */}
          <div>
            <div className="text-xs font-medium text-slate-600 mb-1.5">
              {bn ? "ফেব্রিক চিপ" : "Fabric"}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FABRICS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFabric(f)}
                  className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-xl border cursor-pointer transition-colors ${
                    fabric === f
                      ? "bg-[#0f213d] text-white border-[#0f213d]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* SubType Chips */}
          <div>
            <div className="text-xs font-medium text-slate-600 mb-1.5">
              {bn ? "পোশাকের ধরন" : "Style Type"}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SUBTYPES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSubType(st)}
                  className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-xl border cursor-pointer transition-colors ${
                    subType === st
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {bn ? "পণ্যের নাম (অটো টেমপ্লেট)" : "Product Title (Auto-Generated)"}
            </label>
            <input
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              required
              className="w-full min-h-[42px] px-3 py-2 text-[16px] sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0f213d]"
            />
          </div>

          <div className="p-3.5 bg-slate-50 rounded-xl border border-[rgba(15,33,61,0.08)] space-y-2 text-xs">
            <div className="font-semibold text-[#0f213d]">
              {bn ? "দ্বিভাষিক বিবরণ প্রিভিউ" : "Bilingual Description Template"}
            </div>
            <p className="text-slate-600 leading-relaxed">{descEn}</p>
            <p className="text-slate-600 leading-relaxed border-t border-slate-200 pt-2">{descBn}</p>
          </div>

          {/* Live Target Margin Price Calculator */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#0f213d] text-white space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-semibold">
                {bn ? "টার্গেট মার্জিন মূল্য ক্যালকুলেটর" : "Target Margin Price Calculator"}
              </span>
              <div className="inline-flex rounded-lg bg-white/10 p-0.5 text-[11px]">
                {([50, 90] as const).map((end) => (
                  <button
                    key={end}
                    type="button"
                    onClick={() => setEnding(end)}
                    className={`px-2.5 py-1 rounded-md cursor-pointer font-mono ${
                      ending === end ? "bg-white text-[#0f213d] font-bold" : "text-slate-200"
                    }`}
                  >
                    ৳…{end}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  {bn ? "সাপ্লায়ার খরচ (৳)" : "Supplier Cost (৳)"}
                </label>
                <input
                  type="number"
                  min={0}
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="w-full min-h-[40px] px-3 text-[16px] sm:text-sm font-mono text-[#0f213d] bg-white rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  {bn ? "কাঙ্ক্ষিত মার্জিন" : "Desired Margin"} ({targetMargin}%)
                </label>
                <input
                  type="range"
                  min={15}
                  max={75}
                  value={targetMargin}
                  onChange={(e) => setTargetMargin(Number(e.target.value))}
                  className="w-full accent-emerald-400 mt-2.5"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/15 font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-slate-300">
                  {bn ? "প্রস্তাবিত খুচরা মূল্য" : "Suggested Retail"}
                </div>
                <div className="text-2xl font-bold text-emerald-300">
                  {formatCurrency(suggestedPrice, currency)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-300">
                  {bn ? "প্রতি পিস লাভ" : "Profit / Unit"}
                </div>
                <div className="text-base font-semibold">
                  {formatCurrency(unitProfit, currency)}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {bn ? "সিজন" : "Season"}
              </label>
              <select
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                className="w-full min-h-[40px] px-3 text-xs bg-white border border-slate-200 rounded-xl"
              >
                <option>All-Season</option>
                <option>Winter</option>
                <option>Summer</option>
                <option>Eid Festive</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {bn ? "র‍্যাক" : "Rack"}
              </label>
              <input
                value={rackLocation}
                onChange={(e) => setRackLocation(e.target.value)}
                className="w-full min-h-[40px] px-3 text-[16px] sm:text-xs font-mono bg-white border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {bn ? "প্রতি সাইজ (S–XL)" : "Qty / Size (S–XL)"}
              </label>
              <input
                type="number"
                min={0}
                value={qtyEach}
                onChange={(e) => setQtyEach(e.target.value)}
                className="w-full min-h-[40px] px-3 text-[16px] sm:text-xs font-mono bg-white border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {suppliers.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {bn ? "সাপ্লায়ার" : "Supplier"}
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full min-h-[40px] px-3 text-xs bg-white border border-slate-200 rounded-xl"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer transition-colors"
            >
              {bn ? "রিসেট" : "Reset Form"}
            </button>
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2 text-xs font-semibold text-white bg-[#0f213d] hover:bg-[#162d50] rounded-xl cursor-pointer shadow-xs transition-colors apple-press"
            >
              <Check className="w-4 h-4" />
              <span>{bn ? "ক্যাটালগে সেভ করুন" : "Save to Inventory Catalog"}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Recently Captured Catalog Items */}
      {recentPhotos.length > 0 && (
        <section className="apple-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#0f213d]">
                {bn ? "ছবিসহ সাম্প্রতিক পণ্য" : "Recently Cataloged with Photos"}
              </h3>
              <p className="text-xs text-slate-500">
                {bn
                  ? "ফটো স্টুডিও দিয়ে যোগ করা বা ছবিসহ সংরক্ষিত আইটেম"
                  : "Products currently storing a garment photo thumbnail in your inventory"}
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateInventory}
              className="text-xs font-semibold text-[#0f213d] hover:underline cursor-pointer whitespace-nowrap"
            >
              {bn ? "সব দেখুন" : "View all"}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {recentPhotos.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[rgba(15,33,61,0.08)] bg-white overflow-hidden"
              >
                <div className="aspect-square bg-slate-100 overflow-hidden">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2.5 space-y-0.5">
                  <div className="text-xs font-semibold text-[#0f213d] truncate">{item.name}</div>
                  <div className="text-[11px] font-mono tabular-nums text-emerald-700 font-medium">
                    {formatCurrency(item.retailPrice, currency)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
        </div>
      )}
    </div>
  );
}
