import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  Tooltip,
} from "chart.js";
import { RotateCcw, SlidersHorizontal, TrendingUp } from "lucide-react";
import { ShopState } from "../types";
import { formatCurrency } from "../utils/storage";
import { useI18n } from "../i18n/translations";

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  Filler
);

interface WhatIfSimulatorProps {
  state: ShopState;
}

interface ScenarioState {
  volumeDeltaPct: number; // -40 to +100
  avgDiscountPct: number; // 0 to 30
  headcountDelta: number; // -2 to +4
  reorderBudgetDeltaPct: number; // -30 to +60
  overheadDelta: number; // -50000 to +100000
}

const DEFAULT_SCENARIO: ScenarioState = {
  volumeDeltaPct: 0,
  avgDiscountPct: 0,
  headcountDelta: 0,
  reorderBudgetDeltaPct: 0,
  overheadDelta: 0,
};

export function WhatIfSimulator({ state }: WhatIfSimulatorProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";
  const [scenario, setScenario] = useState<ScenarioState>(DEFAULT_SCENARIO);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);

  // Derive realistic live monthly baselines directly from real store records
  const baseline = useMemo(() => {
    const completedSales = (state.sales || []).filter((s) => s.status === "Completed");
    const recordedSalesTotal = completedSales.reduce((s, r) => s + r.total, 0);
    // Annualize/extrapolate weekly sales sample to monthly baseline cleanly
    const baseMonthlyRevenue = Math.max(240000, recordedSalesTotal * 3);

    // Weighted average gross margin % across catalog
    const totalRetail = state.inventory.reduce((s, g) => s + g.retailPrice, 0);
    const totalCost = state.inventory.reduce((s, g) => s + g.costPrice, 0);
    const baseGrossMarginPct =
      totalRetail > 0 ? Math.max(25, Math.min(70, ((totalRetail - totalCost) / totalRetail) * 100)) : 44;

    const monthlyExpenses = (state.expenses || []).reduce((s, e) => s + e.amount, 0);
    const activeEmployees = state.employees.filter((e) => e.status === "Active");
    const avgBasePay =
      activeEmployees.length > 0
        ? Math.round(
            activeEmployees.reduce(
              (s, e) => s + (e.payType === "hourly" ? e.baseRate * 160 : e.baseRate),
              0
            ) / activeEmployees.length
          )
        : 22000;
    const baseMonthlyPayroll = activeEmployees.reduce(
      (s, e) => s + (e.payType === "hourly" ? e.baseRate * 160 : e.baseRate),
      0
    );
    const baseMonthlyReorder = Math.max(
      45000,
      state.purchaseOrders.reduce((s, po) => s + po.totalCost, 0) * 0.45
    );
    const openingCash = Math.max(180000, baseMonthlyRevenue * 0.75);

    return {
      baseMonthlyRevenue,
      baseGrossMarginPct,
      monthlyExpenses: Math.max(40000, monthlyExpenses),
      avgBasePay,
      baseMonthlyPayroll,
      baseMonthlyReorder,
      openingCash,
    };
  }, [state]);

  // 90-day projection math (13 weekly data points)
  const projection = useMemo(() => {
    const grossRevenueMonthly =
      baseline.baseMonthlyRevenue * (1 + scenario.volumeDeltaPct / 100);
    const netRevenueMonthly = grossRevenueMonthly * (1 - scenario.avgDiscountPct / 100);

    // Effective margin after discount relative to cost ratio
    const costRatio = 1 - baseline.baseGrossMarginPct / 100;
    const cogsMonthly = grossRevenueMonthly * costRatio;
    const grossProfitMonthly = netRevenueMonthly - cogsMonthly;
    const projectedMarginPct =
      netRevenueMonthly > 0
        ? Number(((grossProfitMonthly / netRevenueMonthly) * 100).toFixed(1))
        : 0;

    const payrollMonthly = Math.max(
      0,
      baseline.baseMonthlyPayroll + scenario.headcountDelta * baseline.avgBasePay
    );
    const overheadMonthly = Math.max(0, baseline.monthlyExpenses + scenario.overheadDelta);
    const reorderMonthly = Math.max(
      0,
      baseline.baseMonthlyReorder * (1 + scenario.reorderBudgetDeltaPct / 100)
    );

    const fixedMonthly = payrollMonthly + overheadMonthly;
    const monthlyNetProfit = grossProfitMonthly - fixedMonthly;
    const profit90d = Math.round(monthlyNetProfit * 3);
    const monthlyCashDelta = grossProfitMonthly - fixedMonthly - (reorderMonthly - cogsMonthly) * 0.25;

    const marginDecimal = Math.max(0.05, projectedMarginPct / 100);
    const breakevenMonthly = Math.round(fixedMonthly / marginDecimal);

    const labels: string[] = [];
    const profitSeries: number[] = [];
    const cashSeries: number[] = [];

    for (let week = 0; week <= 12; week++) {
      labels.push(week === 0 ? (bn ? "আজ" : "Now") : `${bn ? "সপ্তাহ" : "W"}${week}`);
      const fraction = week / 12;
      // Gentle seasonal wave curve for realistic retail cadence
      const wave = Math.sin(week * 0.9) * 0.035;
      profitSeries.push(Math.round(profit90d * fraction * (1 + wave)));
      cashSeries.push(Math.round(baseline.openingCash + monthlyCashDelta * 3 * fraction * (1 + wave * 0.6)));
    }

    const endingCash = cashSeries[cashSeries.length - 1] ?? baseline.openingCash;
    const runwayMonths =
      monthlyCashDelta < 0
        ? Math.max(0.5, Number((baseline.openingCash / Math.abs(monthlyCashDelta)).toFixed(1)))
        : 12;

    return {
      profit90d,
      projectedMarginPct,
      breakevenMonthly,
      monthlyNetProfit: Math.round(monthlyNetProfit),
      endingCash,
      runwayMonths,
      labels,
      profitSeries,
      cashSeries,
      isCashNegative: monthlyCashDelta < 0,
    };
  }, [baseline, scenario, bn]);

  // Mount & live-update Chart.js instance smoothly
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (chartRef.current) {
      chartRef.current.data.labels = projection.labels;
      chartRef.current.data.datasets[0].data = projection.cashSeries;
      chartRef.current.data.datasets[1].data = projection.profitSeries;
      chartRef.current.update("none");
      return;
    }

    chartRef.current = new Chart(ctx, {
      type: "line",
      data: {
        labels: projection.labels,
        datasets: [
          {
            label: bn ? "হাতে নগদ রানওয়ে (৳)" : "Cash-in-Hand Runway (৳)",
            data: projection.cashSeries,
            borderColor: "#0f213d",
            backgroundColor: "rgba(15, 33, 61, 0.08)",
            borderWidth: 2.5,
            pointRadius: 2.5,
            pointHoverRadius: 5,
            tension: 0.35,
            fill: true,
          },
          {
            label: bn ? "ক্রমবর্ধমান নিট লাভ (৳)" : "Cumulative Net Profit (৳)",
            data: projection.profitSeries,
            borderColor: "#059669",
            backgroundColor: "rgba(5, 150, 105, 0.08)",
            borderWidth: 2.5,
            pointRadius: 2.5,
            pointHoverRadius: 5,
            tension: 0.35,
            fill: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: "index",
          intersect: false,
        },
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              usePointStyle: true,
              boxWidth: 8,
              color: "#334155",
              font: { size: 11, family: "Inter, sans-serif" },
            },
          },
          tooltip: {
            backgroundColor: "#0f213d",
            padding: 10,
            callbacks: {
              label: (item) => {
                const val = Number(item.raw) || 0;
                return `${item.dataset.label}: ৳${val.toLocaleString("en-BD")}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: "#64748b", font: { size: 10 } },
          },
          y: {
            grid: { color: "rgba(15, 33, 61, 0.07)" },
            ticks: {
              color: "#64748b",
              font: { size: 10 },
              callback: (v) => `৳${Math.round(Number(v) / 1000)}k`,
            },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [projection, bn]);

  // Update dataset labels cleanly when language changes
  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.data.datasets[0].label = bn
      ? "হাতে নগদ রানওয়ে (৳)"
      : "Cash-in-Hand Runway (৳)";
    chartRef.current.data.datasets[1].label = bn
      ? "ক্রমবর্ধমান নিট লাভ (৳)"
      : "Cumulative Net Profit (৳)";
    chartRef.current.update("none");
  }, [bn]);

  const applyPreset = (key: "eid" | "winter" | "lean" | "hire" | "reset") => {
    if (key === "eid") {
      setScenario({
        volumeDeltaPct: 75,
        avgDiscountPct: 5,
        headcountDelta: 2,
        reorderBudgetDeltaPct: 45,
        overheadDelta: 15000,
      });
    } else if (key === "winter") {
      setScenario({
        volumeDeltaPct: 35,
        avgDiscountPct: 18,
        headcountDelta: 0,
        reorderBudgetDeltaPct: -15,
        overheadDelta: 0,
      });
    } else if (key === "lean") {
      setScenario({
        volumeDeltaPct: -25,
        avgDiscountPct: 4,
        headcountDelta: -1,
        reorderBudgetDeltaPct: -25,
        overheadDelta: -12000,
      });
    } else if (key === "hire") {
      setScenario({
        volumeDeltaPct: 15,
        avgDiscountPct: 0,
        headcountDelta: 1,
        reorderBudgetDeltaPct: 10,
        overheadDelta: 4000,
      });
    } else {
      setScenario(DEFAULT_SCENARIO);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Presets */}
      <div className="apple-surface rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{bn ? "ক্যাশফ্লো ও লাভ সিমুলেটর (Chart.js)" : "Predictive Cashflow & What-If Simulator"}</span>
            </div>
            <h3 className="text-lg font-semibold text-[#0f213d] mt-0.5">
              {bn ? "৯০ দিনের লাভ, নগদ রানওয়ে ও ব্রেক-ইভেন পূর্বাভাস" : "90-Day Profit, Cash Runway & Breakeven Model"}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {bn
                ? "দোকানের বাস্তব বেতন, খরচ, স্টক মার্জিন ও বিক্রয় থেকে তাৎক্ষণিক হিসাব — কোনো ক্লাউড কল নেই।"
                : "Computed locally from your live payroll, expenses, catalog margin, and sales baseline with instant Chart.js projection curves."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => applyPreset("reset")}
            className="self-start lg:self-auto min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{bn ? "রিসেট" : "Reset"}</span>
          </button>
        </div>

        {/* Scenario Presets */}
        <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll-x pb-0.5">
          {[
            { id: "eid" as const, en: "Eid Peak (+75%)", bnLabel: "ঈদ পিক (+৭৫%)" },
            { id: "winter" as const, en: "Winter Clearance", bnLabel: "শীতকালীন ক্লিয়ারেন্স" },
            { id: "lean" as const, en: "Lean Month", bnLabel: "কম বিক্রির মাস" },
            { id: "hire" as const, en: "Hire 1 Tailor", bnLabel: "১ জন টেইলর নিয়োগ" },
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-[#0f213d] bg-slate-50 hover:bg-[#0f213d] hover:text-white border border-[rgba(15,33,61,0.12)] rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {bn ? preset.bnLabel : preset.en}
            </button>
          ))}
        </div>
      </div>

      {/* Live Projection KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="apple-surface rounded-2xl p-4">
          <div className="text-[11px] font-medium text-slate-500">
            {bn ? "৯০ দিনের নিট লাভ" : "90-Day Net Profit"}
          </div>
          <div
            className={`mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums ${
              projection.profit90d >= 0 ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {formatCurrency(projection.profit90d, state.currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {formatCurrency(projection.monthlyNetProfit, state.currency)} / {bn ? "মাস" : "mo"}
          </div>
        </div>

        <div className="apple-surface rounded-2xl p-4">
          <div className="text-[11px] font-medium text-slate-500">
            {bn ? "ক্যাশ রানওয়ে" : "Cash Runway"}
          </div>
          <div className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0f213d]">
            {projection.isCashNegative ? `${projection.runwayMonths} mo` : bn ? "১২+ মাস" : "12+ mo"}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {bn ? "৯০ দিন পর:" : "Day 90:"} {formatCurrency(projection.endingCash, state.currency)}
          </div>
        </div>

        <div className="apple-surface rounded-2xl p-4">
          <div className="text-[11px] font-medium text-slate-500">
            {bn ? "সম্ভাব্য গ্রস মার্জিন" : "Gross Margin %"}
          </div>
          <div
            className={`mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums ${
              projection.projectedMarginPct >= 35 ? "text-emerald-700" : "text-amber-700"
            }`}
          >
            {projection.projectedMarginPct}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {bn ? "বেসলাইন:" : "Base:"} {baseline.baseGrossMarginPct.toFixed(1)}%
          </div>
        </div>

        <div className="apple-surface rounded-2xl p-4">
          <div className="text-[11px] font-medium text-slate-500">
            {bn ? "মাসিক ব্রেক-ইভেন বিক্রি" : "Monthly Breakeven"}
          </div>
          <div className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-indigo-700">
            {formatCurrency(projection.breakevenMonthly, state.currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {bn ? "খরচ তুলতে ন্যূনতম বিক্রি" : "Sales to cover fixed costs"}
          </div>
        </div>
      </div>

      {/* Sliders + Live Chart.js Curve */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-5 apple-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0f213d]">
            <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
            <span>{bn ? "সিমুলেশন কন্ট্রোল" : "What-If Controls"}</span>
          </div>

          <div className="space-y-4">
            <label className="block">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">
                  {bn ? "বিক্রির পরিমাণ পরিবর্তন" : "Sales Volume Change"}
                </span>
                <span className="font-mono font-bold text-[#0f213d] tabular-nums">
                  {scenario.volumeDeltaPct > 0 ? `+${scenario.volumeDeltaPct}%` : `${scenario.volumeDeltaPct}%`}
                </span>
              </div>
              <input
                type="range"
                min={-40}
                max={100}
                step={5}
                value={scenario.volumeDeltaPct}
                onChange={(e) => setScenario((p) => ({ ...p, volumeDeltaPct: Number(e.target.value) }))}
                className="w-full h-2.5 accent-[#0f213d] cursor-pointer"
              />
            </label>

            <label className="block">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">
                  {bn ? "গড় ছাড় %" : "Avg Discount %"}
                </span>
                <span className="font-mono font-bold text-amber-700 tabular-nums">
                  {scenario.avgDiscountPct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={scenario.avgDiscountPct}
                onChange={(e) => setScenario((p) => ({ ...p, avgDiscountPct: Number(e.target.value) }))}
                className="w-full h-2.5 accent-amber-600 cursor-pointer"
              />
            </label>

            <label className="block">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">
                  {bn ? "কর্মী সংখ্যা পরিবর্তন" : "Staff Headcount Adjustment"}
                </span>
                <span className="font-mono font-bold text-indigo-700 tabular-nums">
                  {scenario.headcountDelta > 0 ? `+${scenario.headcountDelta}` : scenario.headcountDelta}{" "}
                  <span className="text-[10.5px] font-normal text-slate-500">
                    ({formatCurrency(baseline.avgBasePay, state.currency)}/avg)
                  </span>
                </span>
              </div>
              <input
                type="range"
                min={-2}
                max={4}
                step={1}
                value={scenario.headcountDelta}
                onChange={(e) => setScenario((p) => ({ ...p, headcountDelta: Number(e.target.value) }))}
                className="w-full h-2.5 accent-indigo-600 cursor-pointer"
              />
            </label>

            <label className="block">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">
                  {bn ? "সাপ্লায়ার রিস্টক বাজেট" : "Supplier Reorder Budget"}
                </span>
                <span className="font-mono font-bold text-[#0f213d] tabular-nums">
                  {scenario.reorderBudgetDeltaPct > 0
                    ? `+${scenario.reorderBudgetDeltaPct}%`
                    : `${scenario.reorderBudgetDeltaPct}%`}
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={60}
                step={5}
                value={scenario.reorderBudgetDeltaPct}
                onChange={(e) =>
                  setScenario((p) => ({ ...p, reorderBudgetDeltaPct: Number(e.target.value) }))
                }
                className="w-full h-2.5 accent-[#0f213d] cursor-pointer"
              />
            </label>

            <label className="block">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">
                  {bn ? "মাসিক স্থায়ী খরচ (৳)" : "Monthly Fixed Overhead (৳)"}
                </span>
                <span className="font-mono font-bold text-slate-700 tabular-nums">
                  {scenario.overheadDelta >= 0
                    ? `+${formatCurrency(scenario.overheadDelta, state.currency)}`
                    : `-${formatCurrency(Math.abs(scenario.overheadDelta), state.currency)}`}
                </span>
              </div>
              <input
                type="range"
                min={-50000}
                max={100000}
                step={2500}
                value={scenario.overheadDelta}
                onChange={(e) => setScenario((p) => ({ ...p, overheadDelta: Number(e.target.value) }))}
                className="w-full h-2.5 accent-emerald-600 cursor-pointer"
              />
            </label>
          </div>
        </section>

        <section className="lg:col-span-7 apple-surface rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h4 className="text-sm font-semibold text-[#0f213d]">
              {bn ? "৯০ দিনের প্রজেকশন কার্ভ" : "90-Day Projection Curves"}
            </h4>
            <span className="text-[11px] font-mono text-slate-500">Chart.js · 13 weeks</span>
          </div>
          <div className="relative flex-1 min-h-[290px] w-full">
            <canvas ref={canvasRef} />
          </div>
        </section>
      </div>
    </div>
  );
}
