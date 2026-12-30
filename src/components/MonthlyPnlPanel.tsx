import { useMemo, useState } from "react";
import { Download, TrendingDown, TrendingUp } from "lucide-react";
import { ExpenseCategory, ExpenseRecord, GarmentItem, PayrollRecord, SaleRecord } from "../types";
import { exportToCsv, formatCurrency } from "../utils/storage";
import { useI18n } from "../i18n/translations";

interface MonthlyPnlPanelProps {
  currency: string;
  currentPeriod: string;
  sales: SaleRecord[];
  inventory: GarmentItem[];
  payroll: PayrollRecord[];
  expenses: ExpenseRecord[];
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function periodLabelToYm(period: string): string | null {
  const parts = period.trim().split(/\s+/);
  if (parts.length !== 2) return null;
  const idx = MONTH_NAMES.findIndex((m) => m.toLowerCase() === parts[0].toLowerCase());
  const year = Number(parts[1]);
  if (idx < 0 || !Number.isFinite(year) || year < 2000) return null;
  return `${year}-${String(idx + 1).padStart(2, "0")}`;
}

function ymToLabel(ym: string, bn: boolean): string {
  if (ym === "ALL") return bn ? "সকল সময়" : "All Time";
  const [y, m] = ym.split("-");
  const idx = Math.max(0, Math.min(11, Number(m) - 1));
  return `${MONTH_NAMES[idx]} ${y}`;
}

export function MonthlyPnlPanel({
  currency,
  currentPeriod,
  sales,
  inventory,
  payroll,
  expenses,
}: MonthlyPnlPanelProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    const activeYm = periodLabelToYm(currentPeriod);
    if (activeYm) set.add(activeYm);
    for (const s of sales) {
      if (s.createdAt && s.createdAt.length >= 7) set.add(s.createdAt.slice(0, 7));
    }
    for (const e of expenses) {
      if (e.date && e.date.length >= 7) set.add(e.date.slice(0, 7));
    }
    for (const p of payroll) {
      const ym = periodLabelToYm(p.period);
      if (ym) set.add(ym);
    }
    if (set.size === 0) set.add(new Date().toISOString().slice(0, 7));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [currentPeriod, sales, expenses, payroll]);

  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => periodLabelToYm(currentPeriod) || availableMonths[0] || "ALL"
  );
  const [payrollMode, setPayrollMode] = useState<"all" | "paid">("all");

  const garmentCostById = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of inventory) map.set(g.id, Number(g.costPrice) || 0);
    return map;
  }, [inventory]);

  const report = useMemo(() => {
    const matchesYm = (isoOrDate: string) =>
      selectedMonth === "ALL" || (isoOrDate && isoOrDate.startsWith(selectedMonth));

    const periodSales = sales.filter((s) => matchesYm(s.createdAt));
    const completedSales = periodSales.filter((s) => s.status === "Completed");
    const returnedSales = periodSales.filter((s) => s.status === "Returned");

    const grossSales = completedSales.reduce((s, r) => s + (Number(r.subtotal) || 0), 0);
    const discounts = completedSales.reduce((s, r) => s + (Number(r.discountAmount) || 0), 0);
    const returnsTotal = returnedSales.reduce((s, r) => s + (Number(r.total) || 0), 0);
    const netRevenue = Math.max(0, completedSales.reduce((s, r) => s + (Number(r.total) || 0), 0));

    let cogs = 0;
    let estimatedCogsLines = 0;
    for (const sale of completedSales) {
      for (const line of sale.items) {
        const hasSnapshot = typeof line.unitCost === "number" && Number.isFinite(line.unitCost);
        if (!hasSnapshot) estimatedCogsLines += 1;
        const unitCost = hasSnapshot ? line.unitCost! : (garmentCostById.get(line.garmentId) ?? 0);
        cogs += unitCost * (Number(line.quantity) || 0);
      }
    }

    const grossProfit = netRevenue - cogs;
    const grossMarginPct = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0;

    const periodExpenses = expenses.filter((e) => matchesYm(e.date));
    const expensesTotal = periodExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const expenseByCategory = new Map<ExpenseCategory, number>();
    for (const e of periodExpenses) {
      expenseByCategory.set(e.category, (expenseByCategory.get(e.category) || 0) + (Number(e.amount) || 0));
    }
    const expenseBreakdown = Array.from(expenseByCategory.entries()).sort((a, b) => b[1] - a[1]);

    const periodPayroll = payroll.filter((p) => {
      if (selectedMonth !== "ALL") {
        const ym = periodLabelToYm(p.period);
        if (ym !== selectedMonth) return false;
      }
      if (payrollMode === "paid" && p.status !== "Paid") return false;
      return true;
    });
    const payrollTotal = periodPayroll.reduce((s, p) => s + (Number(p.netPay) || 0), 0);

    const totalOperatingCost = expensesTotal + payrollTotal;
    const netProfit = grossProfit - totalOperatingCost;
    const netMarginPct = netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0;

    return {
      completedCount: completedSales.length,
      returnedCount: returnedSales.length,
      grossSales,
      discounts,
      returnsTotal,
      netRevenue,
      cogs,
      estimatedCogsLines,
      grossProfit,
      grossMarginPct,
      expensesTotal,
      expenseBreakdown,
      payrollTotal,
      payrollEntries: periodPayroll.length,
      totalOperatingCost,
      netProfit,
      netMarginPct,
    };
  }, [selectedMonth, sales, expenses, payroll, payrollMode, garmentCostById]);

  const translateCat = (cat: ExpenseCategory): string => {
    if (!bn) return cat;
    const map: Record<ExpenseCategory, string> = {
      Rent: "দোকান ভাড়া",
      Utilities: "বিদ্যুৎ ও ইউটিলিটি",
      Supplier: "সাপ্লায়ার পেমেন্ট",
      "Tea & Refreshment": "চা ও আপ্যায়ন",
      "Packaging & Bags": "প্যাকেজিং ও ব্যাগ",
      Transport: "যাতায়াত ও পরিবহন",
      Maintenance: "মেরামত ও রক্ষণাবেক্ষণ",
      Other: "অন্যান্য",
    };
    return map[cat] || cat;
  };

  const handleExportCsv = () => {
    const rows: Array<Array<string | number>> = [
      ["Gross Sales Revenue", report.grossSales],
      ["Less: Sales Discounts", -report.discounts],
      ["Net Sales Revenue", report.netRevenue],
      ["Returned Sales (memo)", report.returnsTotal],
      ["Less: Cost of Goods Sold (COGS)", -report.cogs],
      ["Gross Profit", report.grossProfit],
      ["Gross Margin %", `${report.grossMarginPct.toFixed(1)}%`],
      ["", ""],
      ["Operating Expenses", -report.expensesTotal],
      ...report.expenseBreakdown.map(([cat, amt]) => [`  - ${cat}`, -amt]),
      [`Payroll Cost (${payrollMode === "paid" ? "Paid Only" : "All Entries"})`, -report.payrollTotal],
      ["Total Operating Cost", -report.totalOperatingCost],
      ["", ""],
      ["Net Operating Profit / Loss", report.netProfit],
      ["Net Margin %", `${report.netMarginPct.toFixed(1)}%`],
    ];
    exportToCsv(
      `pnl-${selectedMonth.toLowerCase()}.csv`,
      ["Line Item", `Amount (${currency})`],
      rows
    );
  };

  const profitable = report.netProfit >= 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Controls Bar */}
      <div className="apple-surface rounded-2xl p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#0f213d]">
            {bn ? "মাসিক লাভ-ক্ষতি বিবরণী (P&L)" : "Monthly Profit & Loss Statement"}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {bn
              ? "বিক্রয় আয়, পণ্যের ক্রয়মূল্য (COGS), বেতন ও দোকান খরচ একসাথে হিসাব করা হয়েছে।"
              : "Connects POS revenue, garment COGS, payroll obligations, and recorded shop expenses."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label={bn ? "মাস নির্বাচন" : "Select month"}
            className="min-h-[40px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0f213d]"
          >
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {ymToLabel(ym, bn)}
              </option>
            ))}
            <option value="ALL">{bn ? "সকল সময় (All Time)" : "All Time"}</option>
          </select>

          <select
            value={payrollMode}
            onChange={(e) => setPayrollMode(e.target.value as "all" | "paid")}
            aria-label={bn ? "বেতন অন্তর্ভুক্তি" : "Payroll basis"}
            className="min-h-[40px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0f213d]"
          >
            <option value="all">{bn ? "পে-রোল: সকল রেকর্ড" : "Payroll: All Entries"}</option>
            <option value="paid">{bn ? "পে-রোল: শুধু পরিশোধিত" : "Payroll: Paid Only"}</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="lucent-kpi rounded-2xl p-3.5 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{bn ? "নিট বিক্রয় আয়" : "Net Sales Revenue"}</div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold font-mono tabular-nums text-[#0f213d]">
            {formatCurrency(report.netRevenue, currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {report.completedCount} {bn ? "টি সম্পন্ন ইনভয়েস" : "completed invoices"}
          </div>
        </div>

        <div className="lucent-kpi rounded-2xl p-3.5 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{bn ? "গ্রস মুনাফা (COGS বাদে)" : "Gross Profit (after COGS)"}</div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {formatCurrency(report.grossProfit, currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {bn ? "গ্রস মার্জিন" : "Gross margin"}: {report.grossMarginPct.toFixed(1)}%
          </div>
        </div>

        <div className="lucent-kpi rounded-2xl p-3.5 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{bn ? "মোট পরিচালনা ব্যয়" : "Expenses + Payroll"}</div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold font-mono tabular-nums text-rose-700">
            -{formatCurrency(report.totalOperatingCost, currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {bn ? "খরচ" : "Exp"} {formatCurrency(report.expensesTotal, currency)} · {bn ? "বেতন" : "Pay"} {formatCurrency(report.payrollTotal, currency)}
          </div>
        </div>

        <div
          className={`lucent-kpi rounded-2xl p-3.5 sm:p-5 ring-1 ${
            profitable ? "ring-emerald-200" : "ring-rose-200"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              {bn ? "নিট লাভ / ক্ষতি" : "Net Profit / Loss"}
            </span>
            {profitable ? (
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-600" />
            )}
          </div>
          <div
            className={`mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums ${
              profitable ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {profitable ? "" : "-"}
            {formatCurrency(Math.abs(report.netProfit), currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {bn ? "নিট মার্জিন" : "Net margin"}: {report.netMarginPct.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Detailed P&L Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <div className="lg:col-span-8 apple-surface rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-[#0f213d]">
              {bn ? "আয়-ব্যয় বিবরণ" : "Statement Breakdown"}
            </h4>
            <span className="text-[11px] font-medium text-slate-500">
              {ymToLabel(selectedMonth, bn)}
            </span>
          </div>

          <div className="divide-y divide-slate-100 text-xs sm:text-sm tabular-nums">
            <div className="px-4 sm:px-5 py-2.5 flex justify-between">
              <span className="text-slate-700">{bn ? "মোট বিক্রয় (সাবটোটাল)" : "Gross Sales Revenue"}</span>
              <span className="font-mono font-medium text-[#0f213d]">{formatCurrency(report.grossSales, currency)}</span>
            </div>
            <div className="px-4 sm:px-5 py-2.5 flex justify-between">
              <span className="text-slate-600 pl-3">{bn ? "বাদ: বিক্রয় ডিসকাউন্ট" : "Less: Discounts"}</span>
              <span className="font-mono text-amber-700">-{formatCurrency(report.discounts, currency)}</span>
            </div>
            <div className="px-4 sm:px-5 py-2.5 flex justify-between bg-slate-50/50 font-semibold">
              <span className="text-[#0f213d]">{bn ? "নিট বিক্রয় আয়" : "Net Sales Revenue"}</span>
              <span className="font-mono text-[#0f213d]">{formatCurrency(report.netRevenue, currency)}</span>
            </div>
            <div className="px-4 sm:px-5 py-2.5 flex justify-between">
              <span className="text-slate-600 pl-3">
                {bn ? "বাদ: পণ্যের ক্রয়মূল্য (COGS)" : "Less: Cost of Goods Sold (COGS)"}
              </span>
              <span className="font-mono text-rose-700">-{formatCurrency(report.cogs, currency)}</span>
            </div>
            <div className="px-4 sm:px-5 py-3 flex justify-between bg-emerald-50/50 font-semibold">
              <span className="text-emerald-900">
                {bn ? "গ্রস মুনাফা" : "Gross Profit"}{" "}
                <span className="text-[11px] font-normal text-emerald-700">({report.grossMarginPct.toFixed(1)}%)</span>
              </span>
              <span className="font-mono text-emerald-700">{formatCurrency(report.grossProfit, currency)}</span>
            </div>
            <div className="px-4 sm:px-5 py-2.5 flex justify-between">
              <span className="text-slate-600 pl-3">{bn ? "বাদ: দোকান পরিচালনা খরচ" : "Less: Shop Operating Expenses"}</span>
              <span className="font-mono text-rose-700">-{formatCurrency(report.expensesTotal, currency)}</span>
            </div>
            <div className="px-4 sm:px-5 py-2.5 flex justify-between">
              <span className="text-slate-600 pl-3">
                {bn ? "বাদ: কর্মচারী বেতন ও ভাতা" : "Less: Staff Payroll"}{" "}
                <span className="text-[11px] text-slate-400">({report.payrollEntries})</span>
              </span>
              <span className="font-mono text-rose-700">-{formatCurrency(report.payrollTotal, currency)}</span>
            </div>
            <div
              className={`px-4 sm:px-5 py-3.5 flex justify-between font-bold text-sm sm:text-base ${
                profitable ? "bg-emerald-50/80 text-emerald-900" : "bg-rose-50/80 text-rose-900"
              }`}
            >
              <span>{bn ? "নিট লাভ / (ক্ষতি)" : "Net Operating Profit / (Loss)"}</span>
              <span className="font-mono">
                {profitable ? "" : "-"}
                {formatCurrency(Math.abs(report.netProfit), currency)}
              </span>
            </div>
          </div>

          {(report.returnedCount > 0 || report.estimatedCogsLines > 0) && (
            <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 border-t border-slate-100 text-[11px] text-slate-500 space-y-0.5">
              {report.returnedCount > 0 && (
                <div>
                  {bn
                    ? `রিটার্নকৃত বিক্রয় (আয় থেকে বাদ): ${report.returnedCount} টি (${formatCurrency(report.returnsTotal, currency)})`
                    : `Returned sales excluded from revenue: ${report.returnedCount} (${formatCurrency(report.returnsTotal, currency)})`}
                </div>
              )}
              {report.estimatedCogsLines > 0 && (
                <div>
                  {bn
                    ? `পুরোনো ${report.estimatedCogsLines} টি বিক্রয় লাইনে বর্তমান ক্রয়মূল্য ব্যবহার করা হয়েছে।`
                    : `${report.estimatedCogsLines} older sale line(s) used current SKU cost price for COGS.`}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Operating Expense Mix */}
        <div className="lg:col-span-4 apple-surface rounded-2xl p-4 sm:p-5 space-y-3">
          <h4 className="text-sm font-semibold text-[#0f213d]">
            {bn ? "খরচের খাতভিত্তিক অংশ" : "Expense Mix in Period"}
          </h4>
          {report.expenseBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              {bn ? "এই মাসে কোনো খরচ রেকর্ড করা হয়নি।" : "No operating expenses recorded for this period."}
            </p>
          ) : (
            <div className="space-y-2.5">
              {report.expenseBreakdown.map(([cat, amt]) => {
                const pct = report.expensesTotal > 0 ? Math.round((amt / report.expensesTotal) * 100) : 0;
                return (
                  <div key={cat}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700 truncate pr-2">{translateCat(cat)}</span>
                      <span className="font-mono tabular-nums text-[#0f213d] shrink-0">
                        {formatCurrency(amt, currency)} <span className="text-slate-400">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#0f213d] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
