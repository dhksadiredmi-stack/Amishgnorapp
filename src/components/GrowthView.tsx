import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Download,
  Layers,
  Package,
  Ruler,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { AppView, CartSeedRequest, GarmentCategory, GlassStyle, ShopState, WeatherMode } from "../types";
import { translateCategory, useI18n } from "../i18n/translations";
import { exportToCsv, formatCurrency, getGarmentTotalUnits, getMarginPercent, pluralize } from "../utils/storage";
import { WhatIfSimulator } from "./WhatIfSimulator";
import { SmartPricingPanel } from "./SmartPricingPanel";

interface GrowthViewProps {
  state: ShopState;
  glass: GlassStyle;
  onNavigate: (view: AppView) => void;
  onOpenAppearance: () => void;
  weather?: WeatherMode;
  onChangeWeather?: (mode: WeatherMode) => void;
  onApplyToPos?: (seed: CartSeedRequest, promoLabel: string, discountPct: number) => void;
}

type HorizonKey = "7d" | "14d" | "30d" | "all";

const CATEGORIES: GarmentCategory[] = [
  "Men's",
  "Women's",
  "Ethnic & Formal",
  "Outerwear",
  "Kids",
  "Accessories",
];

const CHANNEL_COLORS: Record<string, string> = {
  Cash: "#0f213d",
  bKash: "#E11D48",
  Nagad: "#EA580C",
  Card: "#0284C7",
  "Bank Transfer": "#059669",
  Rocket: "#7C3AED",
  Other: "#64748B",
};

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function MiniSparkline({
  values,
  stroke,
  fillId,
}: {
  values: number[];
  stroke: string;
  fillId: string;
}) {
  const safe = values.length >= 2 ? values : [0, ...(values.length ? values : [0])];
  const max = Math.max(1, ...safe);
  const w = 120;
  const h = 34;
  const pts = safe.map((v, i) => ({
    x: (i / Math.max(1, safe.length - 1)) * w,
    y: h - 4 - (v / max) * (h - 8),
  }));
  const line = buildSmoothPath(pts);
  const area = `${line} L ${w} ${h} L 0 ${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-24 h-8 overflow-visible shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${fillId})`} />
      <path d={line} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function GrowthView({
  state,
  glass,
  onNavigate,
  onOpenAppearance,
  weather = "Normal",
  onChangeWeather,
  onApplyToPos,
}: GrowthViewProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";
  const L = (en: string, b: string) => (bn ? b : en);

  const [growthTab, setGrowthTab] = useState<"analytics" | "simulator" | "pricing">("analytics");
  const [horizon, setHorizon] = useState<HorizonKey>("14d");
  const [hoverDayIndex, setHoverDayIndex] = useState<number | null>(null);
  const [hoverChannel, setHoverChannel] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<GarmentCategory | "All">("All");

  const nowMs = Date.now();
  const cutoffMs = useMemo(() => {
    if (horizon === "all") return 0;
    const days = horizon === "7d" ? 7 : horizon === "14d" ? 14 : 30;
    return nowMs - days * 24 * 60 * 60 * 1000;
  }, [horizon, nowMs]);

  const completedSales = useMemo(
    () =>
      (state.sales || []).filter((s) => {
        if (s.status !== "Completed") return false;
        if (!cutoffMs) return true;
        const ts = new Date(s.createdAt).getTime();
        return Number.isNaN(ts) || ts >= cutoffMs;
      }),
    [state.sales, cutoffMs]
  );

  const returnedSales = useMemo(
    () =>
      (state.sales || []).filter((s) => {
        if (s.status !== "Returned") return false;
        if (!cutoffMs) return true;
        const ts = new Date(s.createdAt).getTime();
        return Number.isNaN(ts) || ts >= cutoffMs;
      }),
    [state.sales, cutoffMs]
  );

  const filteredExpenses = useMemo(
    () =>
      (state.expenses || []).filter((e) => {
        if (!cutoffMs) return true;
        const ts = new Date(e.date).getTime();
        return Number.isNaN(ts) || ts >= cutoffMs;
      }),
    [state.expenses, cutoffMs]
  );

  const filteredMovements = useMemo(
    () =>
      state.movements.filter((m) => {
        if (!cutoffMs) return true;
        const ts = new Date(m.createdAt).getTime();
        return Number.isNaN(ts) || ts >= cutoffMs;
      }),
    [state.movements, cutoffMs]
  );

  // Core KPI computations (100% real recorded data)
  const metrics = useMemo(() => {
    const posRevenue = completedSales.reduce((s, r) => s + (r.total || 0), 0);
    const totalDiscount = completedSales.reduce((s, r) => s + (r.discountAmount || 0), 0);
    const avgTicket = completedSales.length > 0 ? posRevenue / completedSales.length : 0;

    // Sold units & COGS / margin from movements & catalog prices
    let unitsSold = 0;
    let unitsReturned = 0;
    let estRetailSold = 0;
    let estCostSold = 0;
    const garmentById = new Map(state.inventory.map((g) => [g.id, g]));

    for (const m of filteredMovements) {
      const qty = Math.abs(m.delta || 0);
      const g = garmentById.get(m.garmentId);
      if (m.type === "Sale") {
        unitsSold += qty;
        if (g) {
          estRetailSold += qty * g.retailPrice;
          estCostSold += qty * g.costPrice;
        }
      } else if (m.type === "Return") {
        unitsReturned += qty;
        if (g) {
          estRetailSold = Math.max(0, estRetailSold - qty * g.retailPrice);
          estCostSold = Math.max(0, estCostSold - qty * g.costPrice);
        }
      }
    }
    const netUnitsSold = Math.max(0, unitsSold - unitsReturned);
    const totalStockOnHand = state.inventory.reduce((s, g) => s + getGarmentTotalUnits(g), 0);
    const sellThroughPct =
      netUnitsSold + totalStockOnHand > 0
        ? Math.round((netUnitsSold / (netUnitsSold + totalStockOnHand)) * 100)
        : 0;

    const catalogRetail = state.inventory.reduce(
      (s, g) => s + getGarmentTotalUnits(g) * g.retailPrice,
      0
    );
    const catalogCost = state.inventory.reduce(
      (s, g) => s + getGarmentTotalUnits(g) * g.costPrice,
      0
    );
    const catalogMarginPct =
      catalogRetail > 0 ? Math.round(((catalogRetail - catalogCost) / catalogRetail) * 100) : 0;

    const grossMarginEst =
      posRevenue > 0 ? Math.max(0, posRevenue - estCostSold) : Math.max(0, estRetailSold - estCostSold);
    const effectiveRevenueBase = posRevenue > 0 ? posRevenue : estRetailSold;
    const grossMarginPct =
      effectiveRevenueBase > 0
        ? Math.round((grossMarginEst / effectiveRevenueBase) * 100)
        : catalogMarginPct;

    const expensesTotal = filteredExpenses.reduce((s, e) => s + (e.amount || 0), 0);
    const customers = state.customers || [];
    const clientSpend = completedSales
      .filter((s) => Boolean(s.customerId))
      .reduce((s, r) => s + (r.total || 0), 0);
    const measuredCustomers = customers.filter(
      (c) =>
        c.measurements &&
        Object.entries(c.measurements).some(
          ([k, v]) => k !== "fitPreference" && k !== "notes" && v !== undefined
        )
    ).length;
    const fitCoveragePct =
      customers.length > 0 ? Math.round((measuredCustomers / customers.length) * 100) : 0;
    const avgClientLtv = customers.length > 0 ? clientSpend / customers.length : 0;

    return {
      posRevenue,
      totalDiscount,
      avgTicket,
      invoiceCount: completedSales.length,
      returnedCount: returnedSales.length,
      netUnitsSold,
      unitsReturned,
      totalStockOnHand,
      sellThroughPct,
      grossMarginEst,
      grossMarginPct,
      catalogMarginPct,
      expensesTotal,
      clientSpend,
      customerCount: customers.length,
      measuredCustomers,
      fitCoveragePct,
      avgClientLtv,
    };
  }, [completedSales, returnedSales, filteredMovements, filteredExpenses, state.inventory, state.customers]);

  // Daily time-series buckets for Spline Chart & Sparklines
  const seriesDays = useMemo(() => {
    const bucketCount = horizon === "7d" ? 7 : horizon === "30d" ? 15 : 14;
    const spanDays = horizon === "7d" ? 7 : horizon === "30d" ? 30 : 14;
    const stepDays = spanDays / bucketCount;

    const buckets: Array<{
      label: string;
      dateKey: string;
      revenue: number;
      expenses: number;
      units: number;
    }> = [];

    const today = new Date();
    today.setHours(23, 59, 59, 999);

    for (let i = bucketCount - 1; i >= 0; i--) {
      const end = new Date(today);
      end.setDate(today.getDate() - Math.floor(i * stepDays));
      const start = new Date(end);
      start.setDate(end.getDate() - Math.max(0, Math.floor(stepDays) - 1));
      start.setHours(0, 0, 0, 0);

      const label = end.toLocaleDateString(bn ? "bn-BD" : "en-GB", {
        day: "2-digit",
        month: "short",
      });
      const dateKey = end.toISOString().slice(0, 10);

      let revenue = 0;
      for (const s of completedSales) {
        const ts = new Date(s.createdAt).getTime();
        if (ts >= start.getTime() && ts <= end.getTime()) {
          revenue += s.total || 0;
        }
      }

      let expenses = 0;
      for (const e of filteredExpenses) {
        const ts = new Date(`${e.date}T12:00:00`).getTime();
        if (ts >= start.getTime() && ts <= end.getTime()) {
          expenses += e.amount || 0;
        }
      }

      let units = 0;
      for (const m of filteredMovements) {
        const ts = new Date(m.createdAt).getTime();
        if (ts >= start.getTime() && ts <= end.getTime()) {
          if (m.type === "Sale") units += Math.abs(m.delta || 0);
          if (m.type === "Return") units = Math.max(0, units - Math.abs(m.delta || 0));
        }
      }

      // If movement-only catalog revenue exists on a day without POS invoice, show catalog value fallback softly
      buckets.push({ label, dateKey, revenue, expenses, units });
    }

    return buckets;
  }, [horizon, bn, completedSales, filteredExpenses, filteredMovements]);

  // SVG Spline geometry
  const chartSvg = useMemo(() => {
    const w = 700;
    const h = 210;
    const padX = 22;
    const padTop = 18;
    const padBottom = 26;
    const plotW = w - padX * 2;
    const plotH = h - padTop - padBottom;

    const maxVal = Math.max(
      100,
      ...seriesDays.map((d) => Math.max(d.revenue, d.expenses))
    );

    const revPts = seriesDays.map((d, idx) => ({
      x: padX + (idx / Math.max(1, seriesDays.length - 1)) * plotW,
      y: padTop + plotH - (d.revenue / maxVal) * plotH,
    }));
    const expPts = seriesDays.map((d, idx) => ({
      x: padX + (idx / Math.max(1, seriesDays.length - 1)) * plotW,
      y: padTop + plotH - (d.expenses / maxVal) * plotH,
    }));

    const revLine = buildSmoothPath(revPts);
    const expLine = buildSmoothPath(expPts);
    const revArea =
      revPts.length > 0
        ? `${revLine} L ${revPts[revPts.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${revPts[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
        : "";

    return { w, h, padX, padTop, plotH, maxVal, revPts, expPts, revLine, expLine, revArea };
  }, [seriesDays]);

  // Category Growth Breakdown
  const categoryStats = useMemo(() => {
    const soldUnitsByCat = new Map<GarmentCategory, number>();
    const garmentById = new Map(state.inventory.map((g) => [g.id, g]));
    for (const m of filteredMovements) {
      const g = garmentById.get(m.garmentId);
      if (!g) continue;
      const cur = soldUnitsByCat.get(g.category) || 0;
      if (m.type === "Sale") soldUnitsByCat.set(g.category, cur + Math.abs(m.delta || 0));
      if (m.type === "Return") soldUnitsByCat.set(g.category, Math.max(0, cur - Math.abs(m.delta || 0)));
    }

    return CATEGORIES.map((cat) => {
      const items = state.inventory.filter((g) => g.category === cat);
      const units = items.reduce((s, g) => s + getGarmentTotalUnits(g), 0);
      const retail = items.reduce((s, g) => s + getGarmentTotalUnits(g) * g.retailPrice, 0);
      const cost = items.reduce((s, g) => s + getGarmentTotalUnits(g) * g.costPrice, 0);
      const marginPct = retail > 0 ? Math.round(((retail - cost) / retail) * 100) : 0;
      const soldUnits = soldUnitsByCat.get(cat) || 0;
      return { category: cat, skus: items.length, units, retail, cost, marginPct, soldUnits };
    }).sort((a, b) => b.retail - a.retail);
  }, [state.inventory, filteredMovements]);

  const maxCatRetail = Math.max(1, ...categoryStats.map((c) => c.retail));

  // Payment Channels Donut Ring
  const paymentMix = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const s of completedSales) {
      const m = s.paymentMethod || "Cash";
      const cur = map.get(m) || { total: 0, count: 0 };
      cur.total += s.total || 0;
      cur.count += 1;
      map.set(m, cur);
    }
    const list = [...map.entries()].sort((a, b) => b[1].total - a[1].total);
    const total = list.reduce((s, [, v]) => s + v.total, 0);
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const slices = list.map(([method, data]) => {
      const share = total > 0 ? data.total / total : 0;
      const length = share * circumference;
      const gap = list.length > 1 && length > 5 ? 2.5 : 0;
      const slice = {
        method,
        total: data.total,
        count: data.count,
        pct: Math.round(share * 100),
        color: CHANNEL_COLORS[method] || "#64748B",
        dashArray: `${Math.max(1.5, length - gap)} ${circumference}`,
        dashOffset: -offset,
      };
      offset += length;
      return slice;
    });

    return { total, radius, circumference, slices };
  }, [completedSales]);

  // Order Funnel
  const orderFunnel = useMemo(() => {
    const orders = state.orders || [];
    const stages = ["Pending", "Processing", "Ready", "Delivered"] as const;
    return stages.map((st) => ({
      stage: st,
      count: orders.filter((o) => o.status === st).length,
      total: orders.filter((o) => o.status === st).reduce((s, o) => s + (o.total || 0), 0),
    }));
  }, [state.orders]);

  // Top Staff, Top Garments, Top Clients
  const topStaff = useMemo(
    () =>
      [...state.employees]
        .filter((e) => e.monthlySales > 0)
        .sort((a, b) => b.monthlySales - a.monthlySales)
        .slice(0, 4),
    [state.employees]
  );

  const topGarments = useMemo(() => {
    const byId = new Map<string, number>();
    for (const m of filteredMovements) {
      if (m.type === "Sale") byId.set(m.garmentId, (byId.get(m.garmentId) || 0) + Math.abs(m.delta || 0));
      if (m.type === "Return") byId.set(m.garmentId, Math.max(0, (byId.get(m.garmentId) || 0) - Math.abs(m.delta || 0)));
    }
    return state.inventory
      .filter((g) => selectedCategory === "All" || g.category === selectedCategory)
      .map((g) => ({
        item: g,
        sold: byId.get(g.id) || 0,
        marginPct: getMarginPercent(g.costPrice, g.retailPrice),
        onHand: getGarmentTotalUnits(g),
      }))
      .sort((a, b) => b.sold - a.sold || b.marginPct - a.marginPct)
      .slice(0, 4);
  }, [state.inventory, filteredMovements, selectedCategory]);

  const topClients = useMemo(() => {
    const spendMap = new Map<string, { spent: number; invoices: number }>();
    for (const s of completedSales) {
      if (!s.customerId) continue;
      const cur = spendMap.get(s.customerId) || { spent: 0, invoices: 0 };
      cur.spent += s.total || 0;
      cur.invoices += 1;
      spendMap.set(s.customerId, cur);
    }
    return (state.customers || [])
      .map((c) => ({
        customer: c,
        ...(spendMap.get(c.id) || { spent: 0, invoices: 0 }),
      }))
      .sort((a, b) => b.spent - a.spent)
      .slice(0, 4);
  }, [state.customers, completedSales]);

  const activeDay = hoverDayIndex !== null ? seriesDays[hoverDayIndex] : null;
  const activeChannel = hoverChannel
    ? paymentMix.slices.find((s) => s.method === hoverChannel) || null
    : null;

  const glassLabelMap: Record<GlassStyle, string> = {
    frost: "Frost",
    milk: "Milk",
    prism: "Prism",
    ocean: "Clear · Ocean",
  };

  const handleExportGrowthCsv = () => {
    exportToCsv(
      `amishghor-growth-${horizon}-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Date", "POS Revenue", "Expenses", "Net Units Sold"],
      seriesDays.map((d) => [d.dateKey, d.revenue, d.expenses, d.units])
    );
  };

  return (
    <div className="space-y-6">
      {/* Lucent Growth Studio Header Bar */}
      <div className="lucent-glass rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>{state.shopName}</span>
            <span aria-hidden="true">·</span>
            <span>{state.currentPeriod}</span>
            <span aria-hidden="true">·</span>
            <span>{glassLabelMap[glass]}</span>
          </div>
          <h2 className="mt-1 text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            {L("Growth & Revenue Analytics", "প্রবৃদ্ধি ও আয় বিশ্লেষণ")}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {L(
              "Live retail revenue trajectory, stock velocity, payment mix, and high-margin catalog yield.",
              "দৈনিক বিক্রয় প্রবণতা, স্টক বিক্রি গতি, পেমেন্ট মাধ্যম ও লাভজনক পণ্যের বিশ্লেষণ।"
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            {(
              [
                { id: "7d", label: L("7D", "৭ দিন") },
                { id: "14d", label: L("14D", "১৪ দিন") },
                { id: "30d", label: L("30D", "৩০ দিন") },
                { id: "all", label: L("All", "সব") },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setHorizon(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  horizon === item.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenAppearance}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl apple-press whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#0f213d]" />
            <span>{L("Glass Style", "গ্লাস থিম")}: {glassLabelMap[glass]}</span>
          </button>

          <button
            type="button"
            onClick={handleExportGrowthCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0f213d] hover:bg-[#162d50] rounded-xl apple-press whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{L("Export CSV", "CSV ডাউনলোড")}</span>
          </button>
        </div>
      </div>

      {/* Growth Sub-Tabs */}
      <div className="max-w-full overflow-x-auto touch-scroll-x">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl flex-nowrap">
          {(
            [
              { id: "analytics" as const, en: "Live Analytics", bnLabel: "লাইভ বিশ্লেষণ" },
              { id: "simulator" as const, en: "What-If Simulator", bnLabel: "ক্যাশফ্লো সিমুলেটর" },
              { id: "pricing" as const, en: "Smart Pricing", bnLabel: "স্মার্ট প্রাইসিং" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setGrowthTab(item.id)}
              className={`min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                growthTab === item.id
                  ? "bg-white text-[#0f213d] shadow-xs"
                  : "text-slate-600 hover:text-[#0f213d]"
              }`}
            >
              {bn ? item.bnLabel : item.en}
            </button>
          ))}
        </div>
      </div>

      {growthTab === "simulator" && <WhatIfSimulator state={state} />}

      {growthTab === "pricing" && onChangeWeather && onApplyToPos && (
        <SmartPricingPanel
          state={state}
          weather={weather}
          onChangeWeather={onChangeWeather}
          onApplyToPos={onApplyToPos}
        />
      )}

      {growthTab === "analytics" && (
        <div className="space-y-6">
      {/* 4 Frosted Bento KPI Cards with Inline SVG Sparklines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate("sales")}
          className="group lucent-kpi animate-stagger-1 rounded-2xl p-5 text-left cursor-pointer flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-slate-500">
                {L("POS Revenue", "POS বিক্রয় আয়")}
              </span>
              <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
                {formatCurrency(metrics.posRevenue, state.currency)}
              </div>
            </div>
            <MiniSparkline
              values={seriesDays.map((d) => d.revenue)}
              stroke="#0f213d"
              fillId="spark-rev"
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums pt-2 border-t border-slate-200/50">
            <span>
              {metrics.invoiceCount} {L("invoices · avg", "টি বিল · গড়")}{" "}
              {formatCurrency(metrics.avgTicket, state.currency)}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0f213d] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150 shrink-0" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("expenses")}
          className="group lucent-kpi animate-stagger-2 rounded-2xl p-5 text-left cursor-pointer flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-slate-500">
                {L("Est. Gross Margin", "সম্ভাব্য গ্রস মার্জিন")}
              </span>
              <div className="mt-1 text-2xl font-semibold text-emerald-700 font-mono tabular-nums tracking-tight">
                {formatCurrency(metrics.grossMarginEst, state.currency)}
              </div>
            </div>
            <MiniSparkline
              values={seriesDays.map((d) => Math.max(0, d.revenue - d.expenses))}
              stroke="#059669"
              fillId="spark-margin"
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums pt-2 border-t border-slate-200/50">
            <span>
              {metrics.grossMarginPct}% {L("yield", "হার")} · {L("Exp", "খরচ")}{" "}
              {formatCurrency(metrics.expensesTotal, state.currency)}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150 shrink-0" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventory")}
          className="group lucent-kpi animate-stagger-3 rounded-2xl p-5 text-left cursor-pointer flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-slate-500">
                {L("Sell-Through Velocity", "বিক্রির গতি ও হার")}
              </span>
              <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
                {metrics.netUnitsSold}{" "}
                <span className="text-sm font-normal text-slate-500">
                  {L("pcs", "পিস")}
                </span>
              </div>
            </div>
            <MiniSparkline
              values={seriesDays.map((d) => d.units)}
              stroke="#0284C7"
              fillId="spark-units"
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums pt-2 border-t border-slate-200/50">
            <span>
              {metrics.sellThroughPct}% {L("sell-through", "সেল-থ্রু")} · {metrics.totalStockOnHand}{" "}
              {L("on hand", "মজুদ")}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150 shrink-0" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("customers")}
          className="group lucent-kpi animate-stagger-4 rounded-2xl p-5 text-left cursor-pointer flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-slate-500">
                {L("Client LTV & Bespoke Fit", "গ্রাহক আয় ও মাপ")}
              </span>
              <div className="mt-1 text-2xl font-semibold text-[#0f213d] font-mono tabular-nums tracking-tight">
                {formatCurrency(metrics.avgClientLtv, state.currency)}
              </div>
            </div>
            <span className="p-2.5 rounded-xl bg-slate-100 border border-[rgba(15,33,61,0.08)] text-[#0f213d] transition-transform duration-150 group-hover:scale-105 shrink-0">
              <Ruler className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums pt-2 border-t border-slate-200/50">
            <span>
              {metrics.customerCount} {L("clients", "গ্রাহক")} · {metrics.fitCoveragePct}%{" "}
              {L("measured", "মাপ সংরক্ষিত")}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0f213d] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150 shrink-0" />
          </div>
        </button>
      </div>

      {/* Primary Focal Chart: Revenue vs Outflow Spline Chart */}
      <section className="lucent-glass animate-stagger-2 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#0f213d]" />
              {L("Revenue & Expense Trajectory", "বিক্রয় আয় ও খরচের গতিপথ")}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {L(
                "Hover any point on the curve to inspect daily POS sales, units sold, and recorded expenses.",
                "চার্টের যেকোনো বিন্দুতে কার্সার নিয়ে দিনের বিক্রয়, ইউনিট এবং খরচ দেখুন।"
              )}
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
              <span className="w-2.5 h-0.5 bg-[#0f213d] rounded-full" />
              {L("POS Revenue", "POS বিক্রয়")}
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
              <span className="w-2.5 h-0.5 bg-amber-500 rounded-full" />
              {L("Expenses", "খরচ")}
            </span>
          </div>
        </div>

        <div className="relative w-full">
          <div className="mb-3 min-h-[36px] px-3.5 py-2 rounded-xl bg-slate-50 border border-[rgba(15,33,61,0.08)] flex flex-wrap items-center justify-between gap-2 text-xs">
            {activeDay ? (
              <>
                <span className="font-semibold text-[#0f213d]">{activeDay.label}</span>
                <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-mono tabular-nums">
                  <span className="text-[#0f213d]">
                    {L("Revenue", "আয়")}: {formatCurrency(activeDay.revenue, state.currency)}
                  </span>
                  <span className="text-amber-700">
                    {L("Expenses", "খরচ")}: {formatCurrency(activeDay.expenses, state.currency)}
                  </span>
                  <span className="text-emerald-700">
                    {L("Units", "ইউনিট")}: {activeDay.units}
                  </span>
                </div>
              </>
            ) : (
              <span className="text-slate-500">
                {L(
                  "Hover any point on the curve to inspect daily revenue, expenses, and units.",
                  "চার্টের যেকোনো বিন্দুতে কার্সার নিয়ে দিনের আয়, খরচ ও ইউনিট দেখুন।"
                )}
              </span>
            )}
          </div>

          <svg
            viewBox={`0 0 ${chartSvg.w} ${chartSvg.h}`}
            className="w-full h-52 sm:h-60 overflow-visible select-none"
            onMouseLeave={() => setHoverDayIndex(null)}
          >
            <defs>
              <linearGradient id="lucentAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0f213d" stopOpacity="0.24" />
                <stop offset="70%" stopColor="#0284C7" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Hairline grid */}
            {[0, 0.25, 0.5, 0.75, 1].map((step) => {
              const y = chartSvg.padTop + chartSvg.plotH * step;
              const val = Math.round(chartSvg.maxVal * (1 - step));
              return (
                <g key={step}>
                  <line
                    x1={chartSvg.padX}
                    y1={y}
                    x2={chartSvg.w - chartSvg.padX}
                    y2={y}
                    stroke="rgba(15, 23, 42, 0.07)"
                    strokeDasharray="3 3"
                  />
                  {step < 1 && (
                    <text
                      x={chartSvg.padX}
                      y={y - 4}
                      fontSize="10.5"
                      fill="#64748B"
                      className="font-mono"
                    >
                      {formatCurrency(val, state.currency)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Revenue area + curve */}
            {chartSvg.revArea && <path d={chartSvg.revArea} fill="url(#lucentAreaGrad)" />}
            {chartSvg.revLine && (
              <path
                d={chartSvg.revLine}
                fill="none"
                stroke="#0f213d"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            )}

            {/* Expenses curve */}
            {chartSvg.expLine && (
              <path
                d={chartSvg.expLine}
                fill="none"
                stroke="#D97706"
                strokeWidth="2"
                strokeDasharray="4 4"
                strokeLinecap="round"
              />
            )}

            {/* Interactive Hover Points & X-axis labels */}
            {seriesDays.map((day, idx) => {
              const pt = chartSvg.revPts[idx];
              const expPt = chartSvg.expPts[idx];
              const isHover = hoverDayIndex === idx;
              const showLabel =
                idx === 0 ||
                idx === seriesDays.length - 1 ||
                idx % Math.max(1, Math.floor(seriesDays.length / 5)) === 0;

              return (
                <g
                  key={day.dateKey + idx}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverDayIndex(idx)}
                >
                  {isHover && (
                    <line
                      x1={pt.x}
                      y1={chartSvg.padTop}
                      x2={pt.x}
                      y2={chartSvg.padTop + chartSvg.plotH}
                      stroke="rgba(30, 58, 95, 0.25)"
                      strokeWidth="1.5"
                    />
                  )}
                  <rect
                    x={pt.x - 16}
                    y={chartSvg.padTop}
                    width={32}
                    height={chartSvg.plotH + 18}
                    fill="transparent"
                  />
                  <circle
                    cx={expPt.x}
                    cy={expPt.y}
                    r={isHover ? 4 : 2.5}
                    fill="#D97706"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHover ? 5.5 : 3.5}
                    fill="#0f213d"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  {showLabel && (
                    <text
                      x={pt.x}
                      y={chartSvg.h - 4}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#64748B"
                      className="font-mono"
                    >
                      {day.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Two-Column Analytics Bento: Category Matrix + Payment Donut & Order Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 lucent-glass rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 mb-5">
              <div>
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#0f213d]" />
                  {L("Category Revenue & Margin Yield", "ক্যাটাগরি অনুযায়ী মূল্য ও মার্জিন")}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {L(
                    "Select any collection to filter top SKUs below.",
                    "নিচের শীর্ষ পোশাক ফিল্টার করতে যেকোনো ক্যাটাগরি নির্বাচন করুন।"
                  )}
                </p>
              </div>
              {selectedCategory !== "All" && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory("All")}
                  className="px-2.5 py-1 text-xs font-medium text-[#0f213d] bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {L("Show all", "সব দেখুন")}
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {categoryStats.map((cat) => {
                const widthPct = Math.max(cat.retail > 0 ? 4 : 0, Math.round((cat.retail / maxCatRetail) * 100));
                const isSelected = selectedCategory === cat.category;
                return (
                  <button
                    key={cat.category}
                    type="button"
                    onClick={() =>
                      setSelectedCategory((curr) =>
                        curr === cat.category ? "All" : cat.category
                      )
                    }
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl transition-all cursor-pointer ${
                      isSelected
                        ? "bg-white/95 ring-1 ring-[#0f213d]/25 shadow-xs"
                        : "hover:bg-white/55"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-xs mb-2">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="font-semibold text-slate-900 truncate">
                          {translateCategory(cat.category, lang)}
                        </span>
                        <span className="text-[11px] text-slate-500 tabular-nums truncate">
                          {cat.units} {L("in stock", "মজুদ")} · {cat.soldUnits} {L("sold", "বিক্রি")}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-2 font-mono tabular-nums shrink-0">
                        <span className="text-slate-900 font-semibold">
                          {formatCurrency(cat.retail, state.currency)}
                        </span>
                        <span className="text-[11px] font-medium text-emerald-700">
                          +{cat.marginPct}%
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full bg-slate-200/55 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#0f213d] to-sky-600 rounded-full transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 lucent-glass rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-start justify-between gap-2 mb-5">
              <div>
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#0f213d]" />
                  {L("Payment Channels & Order Funnel", "পেমেন্ট মাধ্যম ও অর্ডার ধাপ")}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {L("Share across completed invoices", "সম্পন্ন ইনভয়েস অনুযায়ী বিভাজন")}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                {metrics.invoiceCount} {L("tx", "বিল")}
              </span>
            </div>

            {paymentMix.slices.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                {L("No completed POS sales yet.", "এখনো কোনো POS বিক্রয় নেই।")}
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                  <svg viewBox="0 0 136 136" className="w-full h-full -rotate-90 overflow-visible">
                    <circle
                      cx="68"
                      cy="68"
                      r={paymentMix.radius}
                      fill="none"
                      stroke="rgba(15, 23, 42, 0.06)"
                      strokeWidth="11"
                    />
                    {paymentMix.slices.map((s) => (
                      <circle
                        key={s.method}
                        cx="68"
                        cy="68"
                        r={paymentMix.radius}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={hoverChannel === s.method ? "14" : "11"}
                        strokeDasharray={s.dashArray}
                        strokeDashoffset={s.dashOffset}
                        strokeLinecap="butt"
                        className="transition-all duration-200 cursor-pointer"
                        onMouseEnter={() => setHoverChannel(s.method)}
                        onMouseLeave={() => setHoverChannel(null)}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                    <span className="text-[10px] font-medium text-slate-500 truncate max-w-[80px]">
                      {activeChannel ? activeChannel.method : L("Total POS", "মোট POS")}
                    </span>
                    <span className="text-xs font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                      {formatCurrency(
                        activeChannel ? activeChannel.total : paymentMix.total,
                        state.currency
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-1">
                  {paymentMix.slices.map((s) => (
                    <div
                      key={s.method}
                      onMouseEnter={() => setHoverChannel(s.method)}
                      onMouseLeave={() => setHoverChannel(null)}
                      className={`flex items-center justify-between text-xs px-2.5 py-2 rounded-xl transition-colors cursor-pointer ${
                        hoverChannel === s.method ? "bg-white/85 shadow-xs" : "hover:bg-white/50"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-slate-700 font-medium min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: s.color }}
                        />
                        <span className="truncate">{s.method}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-800 shrink-0 ml-2">
                        <span className="text-slate-400 mr-1.5">{s.pct}%</span>
                        {formatCurrency(s.total, state.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200/60">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-3">
              <span>{L("Order Pipeline Status", "অর্ডার পাইপলাইন অবস্থা")}</span>
              <button
                type="button"
                onClick={() => onNavigate("sales")}
                className="text-[#0f213d] hover:underline cursor-pointer"
              >
                {L("Open Orders", "অর্ডার দেখুন")}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-200/50 rounded-xl overflow-hidden border border-slate-200/60">
              {orderFunnel.map((stage) => (
                <div key={stage.stage} className="lucent-cell px-3 py-2.5">
                  <div className="text-[11px] text-slate-500 truncate">{stage.stage}</div>
                  <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                    {stage.count}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Intelligence Trio: Top Staff, Top Garments, Top Clients */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lucent-glass rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/60 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0f213d]" />
              {L("Top Floor Associates", "শীর্ষ বিক্রয়কর্মী")}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("employees")}
              className="text-xs font-medium text-[#0f213d] hover:underline cursor-pointer"
            >
              {L("View", "দেখুন")}
            </button>
          </div>
          <div className="divide-y divide-slate-200/50">
            {topStaff.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">
                {L("No attributed sales yet.", "কোনো বিক্রয় তথ্য নেই।")}
              </div>
            ) : (
              topStaff.map((emp) => (
                <div key={emp.id} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{emp.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {emp.role} · {emp.commissionRate}% comm
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                    {formatCurrency(emp.monthlySales, state.currency)}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lucent-glass rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/60 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-[#0f213d]" />
              {selectedCategory === "All"
                ? L("Top Velocity SKUs", "দ্রুত বিক্রিত পোশাক")
                : translateCategory(selectedCategory, lang)}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("inventory")}
              className="text-xs font-medium text-[#0f213d] hover:underline cursor-pointer"
            >
              {L("Catalog", "তালিকা")}
            </button>
          </div>
          <div className="divide-y divide-slate-200/50">
            {topGarments.map(({ item, sold, marginPct, onHand }) => (
              <div key={item.id} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">{item.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono truncate">
                    {item.sku} · {onHand} {L("left", "বাকি")}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="font-semibold text-slate-900">
                    {sold} {L("sold", "বিক্রি")}
                  </div>
                  <div className="text-[11px] text-emerald-700">{marginPct}% margin</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lucent-glass rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/60 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#0f213d]" />
              {L("Top Repeat Clients", "শীর্ষ নিয়মিত গ্রাহক")}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("customers")}
              className="text-xs font-medium text-[#0f213d] hover:underline cursor-pointer"
            >
              {L("CRM", "গ্রাহক")}
            </button>
          </div>
          <div className="divide-y divide-slate-200/50">
            {topClients.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">
                {L("No customer records yet.", "কোনো গ্রাহক রেকর্ড নেই।")}
              </div>
            ) : (
              topClients.map(({ customer, spent, invoices }) => (
                <div key={customer.id} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{customer.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono truncate">
                      {customer.phone} · {invoices} {L(pluralize(invoices, "order"), "বিল")}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-emerald-700 shrink-0">
                    {formatCurrency(spent, state.currency)}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
        </div>
      )}
    </div>
  );
}
