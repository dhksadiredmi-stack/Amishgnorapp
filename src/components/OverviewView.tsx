import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Layers,
  PackagePlus,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import { AppView, GarmentCategory, GarmentItem, ShopState } from "../types";
import { resolveAssetUrl, HERO_BANNER_IMAGE } from "../data/seed";
import { translateCategory, useI18n } from "../i18n/translations";
import {
  computePoSummary,
  formatCurrency,
  getGarmentTotalUnits,
  getZeroStockSizes,
  isLowStockGarment,
  pluralize,
} from "../utils/storage";

interface OverviewViewProps {
  state: ShopState;
  assistantEnabled?: boolean;
  onNavigate: (view: AppView) => void;
  onQuickRestock: (item: GarmentItem) => void;
  onOpenQuickSale: () => void;
}

const CATEGORIES: GarmentCategory[] = [
  "Men's",
  "Women's",
  "Ethnic & Formal",
  "Outerwear",
  "Kids",
  "Accessories",
];

function buildSplinePath(points: Array<{ x: number; y: number }>): string {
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

function OverviewSparkline({
  values,
  stroke,
  gradId,
}: {
  values: number[];
  stroke: string;
  gradId: string;
}) {
  const safe = values.length >= 2 ? values : [0, ...(values.length ? values : [0])];
  const max = Math.max(1, ...safe);
  const w = 180;
  const h = 44;
  const pts = safe.map((v, i) => ({
    x: (i / Math.max(1, safe.length - 1)) * w,
    y: h - 4 - (v / max) * (h - 8),
  }));
  const line = buildSplinePath(pts);
  const area = `${line} L ${w} ${h} L 0 ${h} Z`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="w-full h-12 overflow-visible shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.20" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function OverviewView({
  state,
  assistantEnabled = true,
  onNavigate,
  onQuickRestock,
  onOpenQuickSale,
}: OverviewViewProps) {
  const { lang, t } = useI18n();
  const bn = lang === "bn";
  const L = (en: string, b: string) => (bn ? b : en);

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [pulseMetric, setPulseMetric] = useState<"revenue" | "units">("revenue");
  const [opsTab, setOpsTab] = useState<"bestsellers" | "pos">("bestsellers");

  const activeEmployees = state.employees.filter((e) => e.status === "Active");
  const presentToday = state.employees.filter((e) => e.attendanceToday === "Present").length;
  const halfDayToday = state.employees.filter((e) => e.attendanceToday === "Half Day").length;
  const leaveToday = state.employees.filter(
    (e) => e.attendanceToday === "Leave" || e.attendanceToday === "Absent"
  ).length;

  const periodPayroll = state.payroll.filter((p) => p.period === state.currentPeriod);
  const totalPayrollNet = periodPayroll.reduce((sum, p) => sum + p.netPay, 0);
  const paidCount = periodPayroll.filter((p) => p.status === "Paid").length;
  const approvedCount = periodPayroll.filter((p) => p.status === "Approved").length;
  const draftCount = periodPayroll.filter((p) => p.status === "Draft").length;
  const totalPayrollCommission = periodPayroll.reduce((s, p) => s + (p.commission || 0), 0);

  const totalUnits = state.inventory.reduce((sum, g) => sum + getGarmentTotalUnits(g), 0);
  const totalCostValue = state.inventory.reduce(
    (sum, g) => sum + getGarmentTotalUnits(g) * g.costPrice,
    0
  );
  const totalRetailValue = state.inventory.reduce(
    (sum, g) => sum + getGarmentTotalUnits(g) * g.retailPrice,
    0
  );
  const potentialMargin = totalRetailValue - totalCostValue;
  const marginPct = totalRetailValue > 0 ? (potentialMargin / totalRetailValue) * 100 : 0;

  const lowStockItems = state.inventory
    .filter((g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0)
    .sort((a, b) => getGarmentTotalUnits(a) - getGarmentTotalUnits(b));

  const attendancePct =
    activeEmployees.length > 0
      ? Math.min(100, Math.round((presentToday / activeEmployees.length) * 100))
      : 0;
  const payrollPaidPct =
    periodPayroll.length > 0
      ? Math.round((paidCount / periodPayroll.length) * 100)
      : 0;
  const healthyCatalogPct =
    state.inventory.length > 0
      ? Math.max(0, Math.round(((state.inventory.length - lowStockItems.length) / state.inventory.length) * 100))
      : 100;

  const openPOs = state.purchaseOrders.filter((po) => po.status !== "Received");
  const poTotals = computePoSummary(state.purchaseOrders);

  const categoryStats = CATEGORIES.map((cat) => {
    const items = state.inventory.filter((g) => g.category === cat);
    const units = items.reduce((s, g) => s + getGarmentTotalUnits(g), 0);
    const retailValue = items.reduce((s, g) => s + getGarmentTotalUnits(g) * g.retailPrice, 0);
    const costValue = items.reduce((s, g) => s + getGarmentTotalUnits(g) * g.costPrice, 0);
    return { category: cat, skus: items.length, units, retailValue, costValue };
  });
  const maxRetail = Math.max(1, ...categoryStats.map((c) => c.retailValue));

  const topSellers = [...state.employees]
    .filter((e) => e.monthlySales > 0)
    .sort((a, b) => b.monthlySales - a.monthlySales)
    .slice(0, 4);
  const totalAttributedSales = state.employees.reduce((s, e) => s + (e.monthlySales || 0), 0);

  const recordedSales = (state.sales || []).filter((s) => s.status === "Completed");
  const recordedSalesTotal = recordedSales.reduce((s, r) => s + (r.total || 0), 0);
  const recordedSalesDiscount = recordedSales.reduce((s, r) => s + (r.discountAmount || 0), 0);
  const recordedOrders = state.orders || [];
  const pendingOrders = recordedOrders.filter(
    (o) => o.status === "Pending" || o.status === "Processing" || o.status === "Ready"
  );
  const expenses = state.expenses || [];
  const totalExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const paidPayrollNet = periodPayroll
    .filter((p) => p.status === "Paid")
    .reduce((s, p) => s + (p.netPay || 0), 0);
  const netCashflow = recordedSalesTotal - totalExpenses - paidPayrollNet;

  const paymentChannels = new Map<string, { count: number; total: number }>();
  for (const s of recordedSales) {
    const method = s.paymentMethod || "Cash";
    const cur = paymentChannels.get(method) || { count: 0, total: 0 };
    cur.count += 1;
    cur.total += s.total || 0;
    paymentChannels.set(method, cur);
  }
  const channelList = [...paymentChannels.entries()].sort((a, b) => b[1].total - a[1].total);
  const maxChannelTotal = Math.max(1, ...channelList.map(([, v]) => v.total));
  const maxTopSellerSales = Math.max(1, ...topSellers.map((e) => e.monthlySales));

  // Real sales signals from recorded stock movements
  const saleMovements = state.movements.filter((m) => m.type === "Sale");
  const returnMovements = state.movements.filter((m) => m.type === "Return");
  const grossSoldUnits = saleMovements.reduce((s, m) => s + Math.abs(m.delta || 0), 0);
  const returnedUnits = returnMovements.reduce((s, m) => s + Math.abs(m.delta || 0), 0);
  const soldUnits = Math.max(0, grossSoldUnits - returnedUnits);

  const soldBySku = new Map<string, { sku: string; name: string; units: number }>();
  for (const m of saleMovements) {
    const key = m.garmentId || m.sku;
    const prev = soldBySku.get(key) || { sku: m.sku, name: m.garmentName, units: 0 };
    prev.units += Math.abs(m.delta || 0);
    soldBySku.set(key, prev);
  }
  for (const m of returnMovements) {
    const key = m.garmentId || m.sku;
    const prev = soldBySku.get(key);
    if (!prev) continue;
    prev.units = Math.max(0, prev.units - Math.abs(m.delta || 0));
    soldBySku.set(key, prev);
  }
  const bestSellers = [...soldBySku.values()]
    .filter((x) => x.units > 0)
    .sort((a, b) => b.units - a.units)
    .slice(0, 5);

  let estSoldRetail = 0;
  let estSoldCost = 0;
  for (const m of saleMovements) {
    const g = state.inventory.find((x) => x.id === m.garmentId);
    if (!g) continue;
    const units = Math.abs(m.delta || 0);
    estSoldRetail += units * g.retailPrice;
    estSoldCost += units * g.costPrice;
  }
  for (const m of returnMovements) {
    const g = state.inventory.find((x) => x.id === m.garmentId);
    if (!g) continue;
    const units = Math.abs(m.delta || 0);
    estSoldRetail = Math.max(0, estSoldRetail - units * g.retailPrice);
    estSoldCost = Math.max(0, estSoldCost - units * g.costPrice);
  }
  const estSoldMargin = estSoldRetail - estSoldCost;

  // Last 7 days daily revenue + sold units series for spline chart
  const trendDays = useMemo(() => {
    const unitsByDay = new Map<string, number>();
    const revByDay = new Map<string, number>();

    for (const m of saleMovements) {
      const d = new Date(m.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      unitsByDay.set(key, (unitsByDay.get(key) || 0) + Math.abs(m.delta || 0));
    }
    for (const m of returnMovements) {
      const d = new Date(m.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      unitsByDay.set(key, (unitsByDay.get(key) || 0) - Math.abs(m.delta || 0));
    }
    for (const s of recordedSales) {
      const d = new Date(s.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      revByDay.set(key, (revByDay.get(key) || 0) + (s.total || 0));
    }

    const out: Array<{ key: string; label: string; units: number; revenue: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const label = d.toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", {
        day: "2-digit",
        month: "short",
      });
      out.push({
        key,
        label,
        units: Math.max(0, unitsByDay.get(key) || 0),
        revenue: revByDay.get(key) || 0,
      });
    }
    return out;
  }, [saleMovements, returnMovements, recordedSales, lang]);

  const chartSvg = useMemo(() => {
    const w = 640;
    const h = 190;
    const padX = 24;
    const padTop = 16;
    const padBottom = 26;
    const plotW = w - padX * 2;
    const plotH = h - padTop - padBottom;
    const maxRev = Math.max(100, ...trendDays.map((d) => d.revenue));
    const maxUnit = Math.max(1, ...trendDays.map((d) => d.units));

    const revPts = trendDays.map((d, i) => ({
      x: padX + (i / Math.max(1, trendDays.length - 1)) * plotW,
      y: padTop + plotH - (d.revenue / maxRev) * plotH,
    }));
    const unitPts = trendDays.map((d, i) => ({
      x: padX + (i / Math.max(1, trendDays.length - 1)) * plotW,
      y: padTop + plotH - (d.units / maxUnit) * (plotH * 0.72),
    }));

    const revLine = buildSplinePath(revPts);
    const revArea = `${revLine} L ${revPts[revPts.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${revPts[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;
    const unitLine = buildSplinePath(unitPts);

    return { w, h, padX, padTop, plotH, maxRev, revPts, unitPts, revLine, revArea, unitLine };
  }, [trendDays]);

  const activePoint = hoverIdx !== null ? trendDays[hoverIdx] : null;

  return (
    <div className="space-y-5">
      {/* 12-Column Responsive Hero Banner */}
      <div className="lucent-glass rounded-2xl p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 flex flex-col justify-between gap-4 min-w-0">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0f213d] bg-slate-100 border border-[rgba(15,33,61,0.08)] px-2.5 py-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
              {state.location} · <span className="tabular-nums">{state.currentPeriod}</span>
            </span>
            <h2 className="mt-3 text-xl sm:text-2xl lg:text-[26px] font-bold tracking-tight text-[#0f213d] text-balance leading-snug">
              {t.overview.heroHeadline}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
              {t.overview.heroSubtext}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-stretch lg:items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenQuickSale}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#0f213d] rounded-xl hover:bg-[#162d50] transition-colors apple-press whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              {t.overview.quickSaleBtn}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("growth")}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#0f213d] bg-white hover:bg-slate-50 border border-[rgba(15,33,61,0.12)] rounded-xl transition-colors apple-press whitespace-nowrap shrink-0 cursor-pointer"
            >
              <TrendingUp className="w-4 h-4 text-[#4f46e5]" />
              {t.nav.growth}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("payroll")}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-[rgba(15,33,61,0.08)] rounded-xl transition-colors apple-press whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.overview.reviewPayrollBtn}
            </button>
            {assistantEnabled && (
              <button
                type="button"
                onClick={() => onNavigate("agent")}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#4f46e5] hover:bg-indigo-50 rounded-xl transition-colors apple-press whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.overview.openAgentBtn}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <div className="aspect-video w-full rounded-xl overflow-hidden border border-[rgba(15,33,61,0.08)] bg-gradient-to-br from-[#0f213d]/10 via-slate-100 to-emerald-50 shadow-xs">
            <img
              src={HERO_BANNER_IMAGE}
              alt="AmishGhor IT garment atelier boutique interior"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              className="w-full h-full object-cover object-center"
            />
          </div>
        </div>
      </div>

      {/* 4 KPI Cards with Dedicated Non-Overlapping Bottom h-12 Sparkline Container */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate("employees")}
          className="group lucent-kpi animate-stagger-1 rounded-2xl p-5 text-left cursor-pointer flex flex-col justify-between min-w-0"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500">{t.overview.kpiActiveStaff}</div>
              <div className="mt-1.5 text-2xl font-bold text-[#0f213d] font-mono tabular-nums tracking-tight">
                {activeEmployees.length}
                <span className="text-sm font-normal text-slate-400"> / {state.employees.length}</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
                {presentToday} {t.overview.kpiPresent} · {halfDayToday} {t.overview.kpiHalfDay} · {leaveToday} {t.overview.kpiAway}
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#0f213d] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150 shrink-0" />
          </div>
          <div className="mt-4 h-12 flex flex-col justify-end gap-2">
            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>{L("Attendance today", "আজকের উপস্থিতি")}</span>
              <span className="font-mono font-semibold text-emerald-700">{attendancePct}%</span>
            </div>
            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${attendancePct}%` }}
              />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("payroll")}
          className="group lucent-kpi animate-stagger-2 rounded-2xl p-5 text-left cursor-pointer flex flex-col justify-between min-w-0"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500">
                {t.overview.kpiPayroll} ({state.currentPeriod})
              </div>
              <div className="mt-1.5 text-2xl font-bold text-[#0f213d] font-mono tabular-nums tracking-tight">
                {formatCurrency(totalPayrollNet, state.currency)}
              </div>
              <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
                {paidCount} {t.overview.kpiPaid} · {approvedCount} {t.overview.kpiApproved} · {draftCount} {t.overview.kpiDraft}
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#0f213d] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150 shrink-0" />
          </div>
          <div className="mt-4 h-12 flex flex-col justify-end gap-2">
            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>{L("Records marked paid", "পরিশোধিত রেকর্ড")}</span>
              <span className="font-mono font-semibold text-[#0f213d]">{payrollPaidPct}%</span>
            </div>
            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0f213d] rounded-full transition-all duration-300"
                style={{ width: `${payrollPaidPct}%` }}
              />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventory")}
          className="group lucent-kpi animate-stagger-3 rounded-2xl p-5 text-left cursor-pointer flex flex-col justify-between min-w-0"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500">{t.overview.kpiRetailVal}</div>
              <div className="mt-1.5 text-2xl font-bold text-[#0f213d] font-mono tabular-nums tracking-tight">
                {formatCurrency(totalRetailValue, state.currency)}
              </div>
              <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
                {totalUnits} {t.overview.kpiUnits} · {t.overview.kpiCost} {formatCurrency(totalCostValue, state.currency)}
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#0f213d] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150 shrink-0" />
          </div>
          <div className="mt-4 h-12 w-full flex items-end overflow-hidden rounded-lg">
            <OverviewSparkline
              values={trendDays.map((d) => d.revenue)}
              stroke="#059669"
              gradId="ov-spark-rev"
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventory")}
          className="group lucent-kpi animate-stagger-4 rounded-2xl p-5 text-left cursor-pointer flex flex-col justify-between min-w-0"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500">{t.overview.kpiAlerts}</div>
              <div
                className={`mt-1.5 text-2xl font-bold font-mono tabular-nums tracking-tight ${
                  lowStockItems.length > 0 ? "text-amber-700" : "text-[#0f213d]"
                }`}
              >
                {lowStockItems.length}
                <span className="text-sm font-normal text-slate-400"> {t.overview.kpiSkus}</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
                {openPOs.length} {t.overview.kpiOpenPOs} · {healthyCatalogPct}% {L("healthy", "স্বাভাবিক")}
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-amber-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150 shrink-0" />
          </div>
          <div className="mt-4 h-12 w-full flex items-end overflow-hidden rounded-lg">
            <OverviewSparkline
              values={trendDays.map((d) => d.units)}
              stroke="#4f46e5"
              gradId="ov-spark-units"
            />
          </div>
        </button>
      </div>

      {/* Primary Focal Row: 7-Day Sales Pulse + Top Floor Sales & ALL 6 Payment Channels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch animate-stagger-2">
        <section className="lg:col-span-8 lucent-glass rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#0f213d]">
                {L("Store Sales & Cashflow Pulse (7 Days)", "দোকানের বিক্রয় ও ক্যাশফ্লো (গত ৭ দিন)")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {L(
                  "Completed POS invoice revenue paired with net stock units sold.",
                  "সম্পন্ন POS ইনভয়েস আয় এবং নেট বিক্রিত ইউনিট প্রবণতা।"
                )}
              </p>
            </div>
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-[rgba(15,33,61,0.06)] shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setPulseMetric("revenue")}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  pulseMetric === "revenue"
                    ? "bg-[#0f213d] text-white shadow-xs"
                    : "text-slate-600 hover:text-[#0f213d]"
                }`}
              >
                {L("POS Revenue", "POS আয়")}
              </button>
              <button
                type="button"
                onClick={() => setPulseMetric("units")}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  pulseMetric === "units"
                    ? "bg-[#4f46e5] text-white shadow-xs"
                    : "text-slate-600 hover:text-[#0f213d]"
                }`}
              >
                {L("Units", "ইউনিট")}
              </button>
            </div>
          </div>

          <div className="relative">
            <div className="mb-2 min-h-[34px] px-3 py-1.5 rounded-xl bg-slate-50 border border-[rgba(15,33,61,0.08)] flex flex-wrap items-center justify-between gap-2 text-xs">
              {activePoint ? (
                <>
                  <span className="font-semibold text-[#0f213d]">{activePoint.label}</span>
                  <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-mono tabular-nums">
                    <span className="text-[#0f213d]">
                      {L("Revenue", "আয়")}: {formatCurrency(activePoint.revenue, state.currency)}
                    </span>
                    <span className="text-[#4f46e5]">
                      {L("Sold", "বিক্রি")}: {activePoint.units} {L("pcs", "পিস")}
                    </span>
                  </div>
                </>
              ) : (
                <span className="text-slate-500">
                  {L(
                    "Hover or tap a day on the chart to inspect sales & units.",
                    "বিক্রয় ও ইউনিট দেখতে চার্টের যেকোনো দিনে কার্সার নিন বা ট্যাপ করুন।"
                  )}
                </span>
              )}
            </div>

            <svg
              viewBox={`0 0 ${chartSvg.w} ${chartSvg.h}`}
              className="w-full h-44 sm:h-52 overflow-visible select-none"
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                <linearGradient id="ovMainGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={pulseMetric === "revenue" ? "#0f213d" : "#4f46e5"} stopOpacity="0.18" />
                  <stop offset="100%" stopColor={pulseMetric === "revenue" ? "#0f213d" : "#4f46e5"} stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1].map((step) => {
                const y = chartSvg.padTop + chartSvg.plotH * step;
                return (
                  <line
                    key={step}
                    x1={chartSvg.padX}
                    y1={y}
                    x2={chartSvg.w - chartSvg.padX}
                    y2={y}
                    stroke="rgba(15, 33, 61, 0.08)"
                    strokeDasharray="3 3"
                  />
                );
              })}

              {pulseMetric === "revenue" ? (
                <>
                  <path d={chartSvg.revArea} fill="url(#ovMainGrad)" />
                  <path
                    d={chartSvg.unitLine}
                    fill="none"
                    stroke="#4f46e5"
                    strokeWidth="1.5"
                    strokeOpacity="0.45"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                  />
                  <path
                    d={chartSvg.revLine}
                    fill="none"
                    stroke="#0f213d"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </>
              ) : (
                <>
                  {trendDays.map((day, idx) => {
                    const uPt = chartSvg.unitPts[idx];
                    const baseline = chartSvg.padTop + chartSvg.plotH;
                    const barW = 28;
                    const barH = Math.max(4, baseline - uPt.y);
                    const isHover = hoverIdx === idx;
                    return (
                      <rect
                        key={`bar-${day.key}`}
                        x={uPt.x - barW / 2}
                        y={baseline - barH}
                        width={barW}
                        height={barH}
                        rx="6"
                        fill={isHover ? "#4f46e5" : "rgba(79, 70, 229, 0.24)"}
                      />
                    );
                  })}
                  <path
                    d={chartSvg.unitLine}
                    fill="none"
                    stroke="#4f46e5"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </>
              )}

              {trendDays.map((day, idx) => {
                const pt = chartSvg.revPts[idx];
                const uPt = chartSvg.unitPts[idx];
                const isHover = hoverIdx === idx;
                const activePt = pulseMetric === "revenue" ? pt : uPt;
                return (
                  <g
                    key={day.key}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIdx(idx)}
                  >
                    {isHover && (
                      <line
                        x1={activePt.x}
                        y1={chartSvg.padTop}
                        x2={activePt.x}
                        y2={chartSvg.padTop + chartSvg.plotH}
                        stroke="rgba(15, 33, 61, 0.22)"
                        strokeWidth="1.5"
                      />
                    )}
                    <rect
                      x={activePt.x - 24}
                      y={chartSvg.padTop}
                      width={48}
                      height={chartSvg.plotH + 22}
                      fill="transparent"
                    />
                    <circle
                      cx={activePt.x}
                      cy={activePt.y}
                      r={isHover ? 5.5 : 3.5}
                      fill={pulseMetric === "revenue" ? "#0f213d" : "#4f46e5"}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text
                      x={activePt.x}
                      y={chartSvg.h - 4}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#64748B"
                      className="font-mono"
                    >
                      {day.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="pt-4 border-t border-[rgba(15,33,61,0.08)] grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-slate-50/80 rounded-xl px-3.5 py-2.5 border border-[rgba(15,33,61,0.06)]">
              <div className="text-[11px] text-slate-500">{L("POS Sales Inflow", "বিক্রয় আয়")}</div>
              <div className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-700">
                {formatCurrency(recordedSalesTotal, state.currency)}
              </div>
            </div>
            <div className="bg-slate-50/80 rounded-xl px-3.5 py-2.5 border border-[rgba(15,33,61,0.06)]">
              <div className="text-[11px] text-slate-500">{L("Shop Expenses", "দোকান খরচ")}</div>
              <div className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-[#0f213d]">
                {formatCurrency(totalExpenses, state.currency)}
              </div>
            </div>
            <div className="bg-slate-50/80 rounded-xl px-3.5 py-2.5 border border-[rgba(15,33,61,0.06)]">
              <div className="text-[11px] text-slate-500">{L("Paid Payroll", "পরিশোধিত বেতন")}</div>
              <div className="mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums text-[#0f213d]">
                {formatCurrency(paidPayrollNet, state.currency)}
              </div>
            </div>
            <div className="bg-slate-50/80 rounded-xl px-3.5 py-2.5 border border-[rgba(15,33,61,0.06)]">
              <div className="text-[11px] text-slate-500">{L("Net Cashflow", "নেট ক্যাশফ্লো")}</div>
              <div
                className={`mt-0.5 text-sm sm:text-base font-bold font-mono tabular-nums ${
                  netCashflow >= 0 ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {formatCurrency(netCashflow, state.currency)}
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-4 lucent-glass rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-semibold text-[#0f213d]">{t.overview.topSalesTitle}</h3>
              <button
                type="button"
                onClick={() => onNavigate("employees")}
                className="text-xs font-medium text-[#0f213d] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.overview.staffDirectoryLink}
              </button>
            </div>

            {topSellers.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                {L("No sales attributed to staff yet.", "এখনো কর্মচারীদের কোনো বিক্রয় আরোপিত হয়নি।")}
              </p>
            ) : (
              <div className="space-y-3">
                {topSellers.map((emp) => {
                  const estComm = (emp.monthlySales * emp.commissionRate) / 100;
                  const sharePct = Math.max(8, Math.round((emp.monthlySales / maxTopSellerSales) * 100));
                  return (
                    <div key={emp.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarCircle name={emp.name} url={emp.avatarUrl} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#0f213d] truncate">
                              {emp.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {emp.role} · {emp.commissionRate}% {t.overview.commShort}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-mono tabular-nums font-semibold text-[#0f213d]">
                            {formatCurrency(emp.monthlySales, state.currency)}
                          </div>
                          <div className="text-[10.5px] font-mono tabular-nums font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded inline-block mt-0.5">
                            +{formatCurrency(estComm, state.currency)} {t.overview.commShort}
                          </div>
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0f213d] rounded-full transition-all duration-300"
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[rgba(15,33,61,0.08)]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-[#0f213d]">
                {L("Payment Channels (POS)", "পেমেন্ট মাধ্যম (POS)")}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {recordedSales.length} {L("tx", "লেনদেন")} / {formatCurrency(recordedSalesTotal, state.currency)}
              </span>
            </div>

            {channelList.length === 0 ? (
              <p className="text-xs text-slate-500">
                {L("No completed POS sales recorded yet.", "এখনো কোনো POS বিক্রয় রেকর্ড নেই।")}
              </p>
            ) : (
              <div className="space-y-2.5">
                {channelList.map(([method, stat]) => {
                  const pctBar = Math.max(6, Math.round((stat.total / maxChannelTotal) * 100));
                  const pctShare = recordedSalesTotal > 0 ? Math.round((stat.total / recordedSalesTotal) * 100) : 0;
                  return (
                    <div key={method}>
                      <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                        <span className="font-medium text-slate-700 truncate">
                          {method}{" "}
                          <span className="text-slate-400 font-normal tabular-nums">
                            {pctShare}% · {stat.count} tx
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-medium text-[#0f213d] shrink-0">
                          {formatCurrency(stat.total, state.currency)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#4f46e5] rounded-full transition-all duration-300"
                          style={{ width: `${pctBar}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Main Two-Column Operational Split (div:nth-of-type(3)) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Low-Stock & Sold-Out Sizes Table */}
        <section className="lg:col-span-7 lucent-glass rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200/60 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#0f213d]">
                {t.overview.reorderQueueTitle}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{t.overview.reorderQueueSub}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("inventory")}
              className="text-xs font-medium text-[#0f213d] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.overview.viewAllInventory}
            </button>
          </div>

          {lowStockItems.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 my-auto">
              {t.overview.allStockHealthy}
            </div>
          ) : (
            <div className="touch-scroll-x flex-1">
              <table className="w-full text-sm min-w-[540px]">
                <thead>
                  <tr className="border-b border-slate-200/60 bg-white/35 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="text-left px-5 py-3">{t.overview.colGarment}</th>
                    <th className="text-left px-3 py-3">{t.overview.colZeroSizes}</th>
                    <th className="text-right px-3 py-3">{t.overview.colUnits}</th>
                    <th className="text-right px-5 py-3">{t.overview.colAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {lowStockItems.map((item) => {
                    const units = getGarmentTotalUnits(item);
                    const zeroSizes = getZeroStockSizes(item);
                    const belowMin = units <= item.reorderLevel;
                    return (
                      <tr key={item.id} className="hover:bg-white/55 transition-colors">
                        <td className="px-5 py-3.5 max-w-[260px]">
                          <div className="font-medium text-slate-900 truncate">{item.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                            {item.sku} · {translateCategory(item.category, lang)} · {t.overview.rack}{" "}
                            {item.rackLocation}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-xs whitespace-nowrap">
                          {zeroSizes.length > 0 ? (
                            <span className="font-medium text-rose-700 font-mono">
                              {zeroSizes.join(", ")} {t.overview.outSuffix}
                            </span>
                          ) : (
                            <span className="text-slate-400">{t.overview.allSizesAvail}</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className={belowMin ? "font-semibold text-amber-700" : "text-slate-800"}>
                            {units}
                          </span>
                          <span className="text-xs text-slate-400"> / {item.reorderLevel}</span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => onQuickRestock(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-[#0f213d] bg-slate-50 hover:bg-[#0f213d] hover:text-white border border-slate-200 rounded-xl apple-press transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                            {t.overview.restock}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Column: Category Value Breakdown + Best Sellers / Open POs */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <section className="lucent-glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#0f213d]" />
                  {t.overview.stockByCatTitle}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{t.overview.stockByCatSub}</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                {state.inventory.length} {t.overview.kpiSkus}
              </span>
            </div>

            <div className="space-y-3">
              {categoryStats.map((cat) => {
                const widthPct = Math.max(
                  cat.retailValue > 0 ? 4 : 0,
                  Math.round((cat.retailValue / maxRetail) * 100)
                );
                const catMarginPct =
                  cat.retailValue > 0
                    ? Math.round(((cat.retailValue - cat.costValue) / cat.retailValue) * 100)
                    : 0;
                return (
                  <div key={cat.category} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 truncate">
                        {translateCategory(cat.category, lang)}
                        <span className="text-slate-400 font-normal ml-1.5">
                          · {cat.units} {t.overview.kpiUnits}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-800 shrink-0">
                        {formatCurrency(cat.retailValue, state.currency)}
                        <span className="text-emerald-700 ml-1.5 text-[11px]">+{catMarginPct}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-200/60 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#0f213d] to-sky-600 rounded-full transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="lucent-glass rounded-2xl overflow-hidden flex-1 flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200/60 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-200/60 rounded-xl">
                <button
                  type="button"
                  onClick={() => setOpsTab("bestsellers")}
                  className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    opsTab === "bestsellers"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {L("Best Sellers", "সেরা বিক্রি")}
                </button>
                <button
                  type="button"
                  onClick={() => setOpsTab("pos")}
                  className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    opsTab === "pos"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {L("Open POs", "খোলা PO")} ({openPOs.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("inventory")}
                className="text-xs font-medium text-[#0f213d] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {L("Manage", "দেখুন")}
              </button>
            </div>

            {opsTab === "bestsellers" ? (
              bestSellers.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">
                  {L("No net sale movements recorded yet.", "এখনো কোনো নেট সেল মুভমেন্ট রেকর্ডকৃত হয়নি।")}
                </div>
              ) : (
                <div className="divide-y divide-slate-200/50">
                  {bestSellers.map((item, idx) => (
                    <div
                      key={item.sku + idx}
                      className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/55 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">{item.sku}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                          {item.units} {L("sold", "বিক্রি")}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : openPOs.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">
                {L("No open purchase orders.", "কোনো খোলা ক্রয় অর্ডার নেই।")}
              </div>
            ) : (
              <div className="divide-y divide-slate-200/50">
                {openPOs.slice(0, 5).map((po) => (
                  <div
                    key={po.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/55 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 font-mono truncate">
                        {po.poNumber} · {po.status}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {po.supplierName} · {po.sku} ×{po.quantity}
                      </div>
                    </div>
                    <div className="text-xs font-mono font-semibold text-slate-900 shrink-0">
                      {formatCurrency(po.totalCost, state.currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Recorded Business Ledger (100% real data reconciliation) */}
      <section className="lucent-glass rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/60 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {L("Business snapshot (recorded data)", "ব্যবসার সারসংক্ষেপ (রেকর্ডকৃত তথ্য)")}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {L(
                "Calculated from actual inventory, payroll, movements, and purchase records.",
                "ইনভেন্টরি, বেতন, মুভমেন্ট ও ক্রয় রেকর্ড থেকে হিসাব করা।"
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate("expenses")}
              className="px-3 py-1.5 min-h-[36px] text-xs font-medium text-[#0f213d] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl apple-press cursor-pointer"
            >
              {L("Manage Expenses", "খরচ দেখুন")}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("customers")}
              className="px-3 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl apple-press cursor-pointer"
            >
              {L("Tailor Fit CRM", "গ্রাহক ও মাপ")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-slate-200/50">
          <div className="p-5 lucent-cell">
            <div className="text-xs font-medium text-slate-500">
              {L("Attributed floor sales (recorded)", "রেকর্ডকৃত ফ্লোর বিক্রয় (আরোপিত)")}
            </div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(totalAttributedSales, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              {L("Sum of employee monthly sales fields", "কর্মচারীদের মাসিক বিক্রয় ফিল্ডের যোগফল")} ·{" "}
              {L("Commission", "কমিশন")} {formatCurrency(totalPayrollCommission, state.currency)}
            </div>
          </div>

          <div className="p-5 lucent-cell">
            <div className="text-xs font-medium text-slate-500">
              {L("Inventory potential margin (catalog)", "ইনভেন্টরি সম্ভাব্য মার্জিন (ক্যাটালগ)")}
            </div>
            <div className="mt-1.5 text-xl font-semibold text-emerald-700 font-mono tabular-nums">
              {formatCurrency(potentialMargin, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              {L("Retail", "বিক্রয়")} {formatCurrency(totalRetailValue, state.currency)} −{" "}
              {L("Cost", "ক্রয়")} {formatCurrency(totalCostValue, state.currency)} ({marginPct.toFixed(1)}%)
            </div>
          </div>

          <div className="p-5 lucent-cell">
            <div className="text-xs font-medium text-slate-500">
              {L("Purchase orders (recorded)", "ক্রয় অর্ডার (রেকর্ডকৃত)")}
            </div>
            <div className="mt-1.5 text-xl font-semibold text-[#0f213d] font-mono tabular-nums">
              {formatCurrency(poTotals.orderedValue + poTotals.receivedValue, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {L("Ordered", "অর্ডারকৃত")} {formatCurrency(poTotals.orderedValue, state.currency)} ·{" "}
              {L("Received", "গৃহীত")} {formatCurrency(poTotals.receivedValue, state.currency)} ·{" "}
              {L("Draft", "খসড়া")} {formatCurrency(poTotals.draftValue, state.currency)}
            </div>
          </div>

          <div className="p-5 lucent-cell">
            <div className="text-xs font-medium text-slate-500">
              {L("Net sold units (movements)", "নেট বিক্রিত ইউনিট (মুভমেন্ট)")}
            </div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {soldUnits}
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              {L("Gross sales", "মোট বিক্রি")} {grossSoldUnits} − {L("Returns", "ফেরত")}{" "}
              {returnedUnits} ({saleMovements.length}/{returnMovements.length}{" "}
              {L("records", "রেকর্ড")})
            </div>
          </div>

          <div className="p-5 lucent-cell">
            <div className="text-xs font-medium text-slate-500">
              {L("Est. net sold value (catalog prices)", "আনুমানিক নেট বিক্রয় মূল্য (ক্যাটালগ)")}
            </div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(estSoldRetail, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              {L("Est. gross margin", "আনুমানিক গ্রস মার্জিন")}{" "}
              {formatCurrency(estSoldMargin, state.currency)} ·{" "}
              {L("catalog prices only; returns netted", "শুধু ক্যাটালগ মূল্য; ফেরত নেট")}
            </div>
          </div>

          <div className="p-5 lucent-cell">
            <div className="text-xs font-medium text-slate-500">
              {L("Payroll obligation (period)", "বেতন দায় (পিরিয়ড)")}
            </div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(totalPayrollNet, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              {expenses.length > 0
                ? L(
                    `Recorded expenses: ${formatCurrency(totalExpenses, state.currency)} (${expenses.length})`,
                    `রেকর্ডকৃত খরচ: ${formatCurrency(totalExpenses, state.currency)} (${expenses.length})`
                  )
                : L("No other expense records in system", "সিস্টেমে অন্য কোনো খরচের রেকর্ড নেই")}{" "}
              · {state.currentPeriod}
            </div>
          </div>

          <div className="p-5 lucent-cell">
            <div className="text-xs font-medium text-slate-500">
              {L("Recorded sales invoices", "রেকর্ডকৃত বিক্রয় ইনভয়েস")}
            </div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(recordedSalesTotal, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {recordedSales.length} {L(pluralize(recordedSales.length, "sale"), "বিক্রয়")} · {L("Discount", "ডিসকাউন্ট")}{" "}
              {formatCurrency(recordedSalesDiscount, state.currency)}
            </div>
          </div>

          <div className="p-5 lucent-cell">
            <div className="text-xs font-medium text-slate-500">
              {L("Orders (local records)", "অর্ডার (লোকাল রেকর্ড)")}
            </div>
            <div className="mt-1.5 text-xl font-semibold text-[#0f213d] font-mono tabular-nums">
              {recordedOrders.length}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {L("Pending/active", "অপেক্ষমান/সক্রিয়")} {pendingOrders.length}{" "}
              {L(pluralize(pendingOrders.length, "order"), "অর্ডার")}
            </div>
          </div>

          <div className="p-5 lucent-cell">
            <div className="text-xs font-medium text-slate-500">
              {L("Recorded customers", "রেকর্ডকৃত গ্রাহক")}
            </div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {(state.customers || []).length}
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              {L("Local records only (no online accounts)", "শুধু লোকাল রেকর্ড (অনলাইন অ্যাকাউন্ট নেই)")}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

const MONOGRAM_PALETTE = [
  "bg-[#0f213d] text-white",
  "bg-emerald-700 text-white",
  "bg-indigo-700 text-white",
  "bg-amber-700 text-white",
  "bg-slate-700 text-white",
  "bg-teal-700 text-white",
  "bg-sky-700 text-white",
  "bg-rose-700 text-white",
];

function getMonogramTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return MONOGRAM_PALETTE[Math.abs(hash) % MONOGRAM_PALETTE.length];
}

export function AvatarCircle({
  name,
  url,
  size = "md",
}: {
  name: string;
  url?: string;
  size?: "sm" | "md" | "lg";
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolved = resolveAssetUrl(url);

  const initials = name
    .trim()
    .split(/\s+/)
    .map((n) => n[0] || "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const sizeClass =
    size === "sm" ? "w-8 h-8 text-[11px]" : size === "lg" ? "w-11 h-11 text-sm" : "w-9 h-9 text-xs";

  if (resolved && !imgFailed) {
    return (
      <img
        src={resolved}
        alt={name}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover object-top shrink-0 ring-2 ring-white shadow-xs bg-slate-100`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full ${getMonogramTone(name)} font-semibold tracking-tight flex items-center justify-center shrink-0 ring-2 ring-white shadow-xs`}
      aria-label={name}
    >
      {initials || "AG"}
    </div>
  );
}
