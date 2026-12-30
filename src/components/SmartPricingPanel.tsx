import React, { useMemo, useState } from "react";
import {
  Check,
  CloudRain,
  Flame,
  ShoppingCart,
  Snowflake,
  Sparkles,
  Sun,
  Tag,
} from "lucide-react";
import { CartSeedRequest, ShopState, WeatherMode } from "../types";
import {
  generatePricingProposals,
  WEATHER_MODE_META,
} from "../utils/pricingEngine";
import { formatCurrency } from "../utils/storage";
import { getFirstAvailableSize } from "../utils/stylistEngine";
import { useI18n } from "../i18n/translations";

interface SmartPricingPanelProps {
  state: ShopState;
  weather: WeatherMode;
  onChangeWeather: (mode: WeatherMode) => void;
  onApplyToPos: (seed: CartSeedRequest, promoLabel: string, discountPct: number) => void;
}

const WEATHER_ORDER: WeatherMode[] = [
  "Normal",
  "Cold Wave",
  "Heatwave",
  "Eid Peak",
  "Rainy Slow Day",
];

function WeatherIcon({ mode, active }: { mode: WeatherMode; active: boolean }) {
  const cls = `w-3.5 h-3.5 shrink-0 ${active ? "text-amber-300" : "text-slate-500"}`;
  if (mode === "Cold Wave") return <Snowflake className={cls} />;
  if (mode === "Heatwave") return <Flame className={cls} />;
  if (mode === "Eid Peak") return <Sparkles className={cls} />;
  if (mode === "Rainy Slow Day") return <CloudRain className={cls} />;
  return <Sun className={cls} />;
}

export function SmartPricingPanel({
  state,
  weather,
  onChangeWeather,
  onApplyToPos,
}: SmartPricingPanelProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";
  const [appliedId, setAppliedId] = useState<string | null>(null);

  const proposals = useMemo(
    () => generatePricingProposals(state, weather),
    [state, weather]
  );

  const meta = WEATHER_MODE_META[weather];

  const toneStyles: Record<string, string> = {
    emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
    amber: "bg-amber-50 text-amber-800 border-amber-200",
    rose: "bg-rose-50 text-rose-800 border-rose-200",
    indigo: "bg-indigo-50 text-indigo-800 border-indigo-200",
  };

  return (
    <div className="space-y-4">
      {/* Weather / Season Rule Switcher */}
      <div className="apple-surface rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
              <Tag className="w-3.5 h-3.5" />
              <span>{bn ? "স্মার্ট ডায়নামিক প্রাইসিং ইঞ্জিন" : "Smart Dynamic Pricing & Flash Deals"}</span>
            </div>
            <h3 className="text-base sm:text-lg font-semibold text-[#0f213d] mt-0.5">
              {bn ? "বিক্রি গতি ও আবহাওয়া অনুযায়ী প্রোমো প্রস্তাব" : "Rule-Based Micro-Promos & Margin Impact"}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {bn ? meta.noteBn : meta.noteEn}
            </p>
          </div>
          <span className="self-start sm:self-auto px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-mono text-slate-600 whitespace-nowrap tabular-nums">
            {proposals.length} {bn ? "টি প্রস্তাব" : "active signals"}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll-x pb-0.5">
          {WEATHER_ORDER.map((mode) => {
            const active = weather === mode;
            const info = WEATHER_MODE_META[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeWeather(mode)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? "bg-[#0f213d] text-white border-[#0f213d] shadow-xs"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <WeatherIcon mode={mode} active={active} />
                <span>{bn ? info.labelBn : info.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Proposal Cards Grid */}
      {proposals.length === 0 ? (
        <div className="apple-surface rounded-2xl p-8 text-center text-xs text-slate-500">
          {bn
            ? "বর্তমান নিয়মে কোনো বিশেষ প্রোমো সংকেত নেই — অন্য আবহাওয়া/সিজন বেছে দেখুন।"
            : "All SKUs are balanced for Normal conditions. Switch the season toggle to preview targeted deals."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {proposals.map((p) => {
            const discountAmount = Math.max(0, p.garment.retailPrice - p.promoPrice);
            const isApplied = appliedId === p.garment.id;
            const maxProfit = Math.max(1, p.profitBefore);
            const afterWidthPct = Math.max(4, Math.min(100, Math.round((p.profitAfter / maxProfit) * 100)));

            return (
              <article
                key={p.garment.id}
                className="apple-surface rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[10.5px] font-semibold border rounded-md ${toneStyles[p.tone]}`}
                      >
                        {bn ? p.badgeBn : p.badgeEn}
                      </span>
                      <h4 className="text-sm font-semibold text-[#0f213d] mt-1.5 truncate">
                        {p.garment.name}
                      </h4>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {p.garment.sku} · {p.totalUnits} {bn ? "পিস" : "pcs left"} · {p.sellThroughPct}%{" "}
                        {bn ? "বিক্রি গতি" : "sell-through"}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-base font-bold text-[#0f213d]">
                        {formatCurrency(p.promoPrice, state.currency)}
                      </div>
                      {p.recommendedDiscountPct > 0 ? (
                        <div className="text-[11px] text-slate-400 line-through">
                          {formatCurrency(p.garment.retailPrice, state.currency)}
                        </div>
                      ) : (
                        <div className="text-[10.5px] font-semibold text-emerald-700">
                          {bn ? "ফুল মার্জিন" : "Hold price"}
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {bn ? p.reasonBn : p.reasonEn}
                  </p>

                  {/* Preview Margin Impact Meter */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#0f213d]">
                        {bn ? "মার্জিন প্রভাব প্রিভিউ" : "Preview Margin Impact"}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {p.marginBefore}% →{" "}
                        <strong className={p.marginAfter >= 30 ? "text-emerald-700" : "text-amber-700"}>
                          {p.marginAfter}%
                        </strong>
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-[#0f213d] rounded-full" style={{ width: "100%" }} />
                      </div>
                      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            p.marginAfter >= 30 ? "bg-emerald-500" : "bg-amber-500"
                          }`}
                          style={{ width: `${afterWidthPct}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex justify-between text-[10.5px] font-mono tabular-nums text-slate-500">
                      <span>
                        {bn ? "আগের লাভ:" : "Before:"} {formatCurrency(p.profitBefore, state.currency)}
                      </span>
                      <span>
                        {bn ? "পরের লাভ:" : "After:"} {formatCurrency(p.profitAfter, state.currency)}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const size = getFirstAvailableSize(p.garment);
                    onApplyToPos(
                      {
                        id: `promo-${p.garment.id}-${Date.now()}`,
                        openPos: true,
                        discountAmount,
                        note: `Smart Promo: ${p.badgeEn}${
                          p.recommendedDiscountPct > 0 ? ` (-${p.recommendedDiscountPct}%)` : ""
                        }`,
                        lines: [
                          {
                            garmentId: p.garment.id,
                            sku: p.garment.sku,
                            garmentName: p.garment.name,
                            size,
                            quantity: 1,
                            unitPrice: p.garment.retailPrice,
                            lineTotal: p.garment.retailPrice,
                          },
                        ],
                      },
                      p.badgeEn,
                      p.recommendedDiscountPct
                    );
                    setAppliedId(p.garment.id);
                    window.setTimeout(() => setAppliedId(null), 2200);
                  }}
                  className="min-h-[42px] w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0f213d] hover:bg-[#162d50] rounded-xl cursor-pointer transition-colors"
                >
                  {isApplied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-300" />
                      <span>{bn ? "POS কার্টে প্রয়োগ হয়েছে" : "Applied to POS Cart!"}</span>
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="w-4 h-4" />
                      <span>
                        {p.recommendedDiscountPct > 0
                          ? bn
                            ? `POS-এ পাঠান (-${p.recommendedDiscountPct}%)`
                            : `Apply to POS (-${p.recommendedDiscountPct}%)`
                          : bn
                            ? "POS-এ পাঠান (ফুল প্রাইস)"
                            : "Apply to POS (Full Price)"}
                      </span>
                    </>
                  )}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
