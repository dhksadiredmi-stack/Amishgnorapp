import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, FileText, Printer, RefreshCw, X } from "lucide-react";
import { Employee, PayrollRecord, PayrollStatus } from "../types";
import { translateDepartment, translatePayrollStatus, useI18n } from "../i18n/translations";
import { exportToCsv, formatCurrency } from "../utils/storage";

interface PayrollViewProps {
  shopName: string;
  location: string;
  currency: string;
  currentPeriod: string;
  employees: Employee[];
  payroll: PayrollRecord[];
  onChangePeriod: (period: string) => void;
  onRecalculatePeriod: (period: string) => void;
  onUpdateRecord: (
    id: string,
    updates: Partial<Pick<PayrollRecord, "overtimeHours" | "bonus" | "deductions" | "status">>
  ) => void;
  onBulkStatus: (period: string, status: PayrollStatus) => void;
}

const PERIOD_OPTIONS = ["December 2026", "November 2026", "October 2026"];

export function PayrollView({
  shopName,
  location,
  currency,
  currentPeriod,
  employees,
  payroll,
  onChangePeriod,
  onRecalculatePeriod,
  onUpdateRecord,
  onBulkStatus,
}: PayrollViewProps) {
  const { lang, t } = useI18n();
  const [statusFilter, setStatusFilter] = useState<"All" | PayrollStatus>("All");
  const [payslipRecord, setPayslipRecord] = useState<PayrollRecord | null>(null);

  useEffect(() => {
    if (!payslipRecord) return;
    document.body.classList.add("has-print-sheet");
    return () => {
      document.body.classList.remove("has-print-sheet");
    };
  }, [payslipRecord]);

  const availablePeriods = useMemo(() => {
    const set = new Set([...PERIOD_OPTIONS, currentPeriod, ...payroll.map((p) => p.period)]);
    return Array.from(set);
  }, [currentPeriod, payroll]);

  const periodRecords = useMemo(() => {
    return payroll.filter((p) => {
      if (p.period !== currentPeriod) return false;
      if (statusFilter !== "All" && p.status !== statusFilter) return false;
      return true;
    });
  }, [payroll, currentPeriod, statusFilter]);

  const allPeriodRecords = useMemo(
    () => payroll.filter((p) => p.period === currentPeriod),
    [payroll, currentPeriod]
  );

  const totals = useMemo(() => {
    return allPeriodRecords.reduce(
      (acc, r) => {
        acc.base += r.basePay;
        acc.overtime += r.overtimePay;
        acc.commission += r.commission;
        acc.bonus += r.bonus;
        acc.deductions += r.deductions;
        acc.net += r.netPay;
        return acc;
      },
      { base: 0, overtime: 0, commission: 0, bonus: 0, deductions: 0, net: 0 }
    );
  }, [allPeriodRecords]);

  const statusCounts = useMemo(() => {
    return {
      draft: allPeriodRecords.filter((r) => r.status === "Draft").length,
      approved: allPeriodRecords.filter((r) => r.status === "Approved").length,
      paid: allPeriodRecords.filter((r) => r.status === "Paid").length,
    };
  }, [allPeriodRecords]);

  const handleExport = () => {
    exportToCsv(
      `amishghor-payroll-${currentPeriod.toLowerCase().replace(/\s+/g, "-")}.csv`,
      [
        "Employee",
        "Role",
        "Department",
        "Period",
        "Base Pay",
        "OT Hours",
        "OT Pay",
        "Commission",
        "Bonus",
        "Deductions",
        "Net Pay",
        "Record Status",
        "Paid At (record)",
      ],
      allPeriodRecords.map((r) => [
        r.employeeName,
        r.role,
        r.department,
        r.period,
        r.basePay,
        r.overtimeHours,
        r.overtimePay,
        r.commission,
        r.bonus,
        r.deductions,
        r.netPay,
        r.status,
        r.paidAt || "",
      ])
    );
  };

  const statusTextClass = (status: PayrollStatus) => {
    if (status === "Paid") return "text-emerald-700 font-semibold";
    if (status === "Approved") return "text-[#0f213d] font-semibold";
    return "text-amber-700 font-medium";
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      {(() => {
        const totalRecs = Math.max(1, allPeriodRecords.length);
        const paidPct = Math.round((statusCounts.paid / totalRecs) * 100);
        const approvedPct = Math.round((statusCounts.approved / totalRecs) * 100);
        const draftPct = Math.max(0, 100 - paidPct - approvedPct);

        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            <div className="lucent-kpi animate-stagger-1 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">{t.payroll.totalBase}</div>
              <div className="mt-2 text-xl font-semibold font-mono tabular-nums tracking-tight text-slate-900">
                {formatCurrency(totals.base, currency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                {allPeriodRecords.length} {lang === "bn" ? "জন কর্মী" : "staff entries"}
              </div>
            </div>
            <div className="lucent-kpi animate-stagger-2 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">{t.payroll.overtime}</div>
              <div className="mt-2 text-xl font-semibold font-mono tabular-nums tracking-tight text-slate-900">
                {formatCurrency(totals.overtime, currency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5">
                {lang === "bn" ? "অতিরিক্ত কর্মঘণ্টা" : "Overtime hours pay"}
              </div>
            </div>
            <div className="lucent-kpi animate-stagger-3 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">{t.payroll.commBonus}</div>
              <div className="mt-2 text-xl font-semibold font-mono tabular-nums tracking-tight text-emerald-700">
                {formatCurrency(totals.commission + totals.bonus, currency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5">
                {lang === "bn" ? "কমিশন + উৎসব বোনাস" : "Sales comm. + bonus"}
              </div>
            </div>
            <div className="lucent-kpi animate-stagger-4 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-500">{t.payroll.deductions}</div>
              <div className="mt-2 text-xl font-semibold font-mono tabular-nums tracking-tight text-red-700">
                -{formatCurrency(totals.deductions, currency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5">
                {lang === "bn" ? "অগ্রিম / কর্তন" : "Advances & deductions"}
              </div>
            </div>
            <div className="lucent-kpi animate-stagger-4 rounded-2xl p-3.5 sm:p-5 sm:col-span-2 lg:col-span-1 flex flex-col justify-between ring-1 ring-[#0f213d]/15">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">{t.payroll.netDisbursement}</span>
                  <span className="text-[11px] font-mono tabular-nums text-emerald-700 font-medium">
                    {paidPct}% {lang === "bn" ? "পরিশোধ" : "paid"}
                  </span>
                </div>
                <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums tracking-tight text-[#0f213d]">
                  {formatCurrency(totals.net, currency)}
                </div>
              </div>
              <div>
                <div className="mt-2.5 h-1.5 w-full bg-slate-200/70 rounded-full overflow-hidden flex">
                  <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${paidPct}%` }} />
                  <div className="h-full bg-[#0f213d] transition-all duration-300" style={{ width: `${approvedPct}%` }} />
                  <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${draftPct}%` }} />
                </div>
                <div className="text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
                  {lang === "bn" ? "গ্রস" : "Gross"}: {formatCurrency(totals.base + totals.overtime + totals.commission + totals.bonus, currency)}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Controls Bar */}
      <div className="apple-surface rounded-2xl p-3 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <select
            value={currentPeriod}
            onChange={(e) => onChangePeriod(e.target.value)}
            aria-label={t.payroll.payPeriod}
            className="min-h-[40px] px-3 py-1.5 text-sm font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0f213d]"
          >
            {availablePeriods.map((period) => (
              <option key={period} value={period}>
                {period}
              </option>
            ))}
          </select>

          <div className="max-w-full overflow-x-auto touch-scroll-x">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl flex-nowrap">
              {(["All", "Draft", "Approved", "Paid"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === st
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {st === "All" ? t.payroll.allStatuses : translatePayrollStatus(st, lang)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onRecalculatePeriod(currentPeriod)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t.payroll.syncFromAtt}
          </button>
          <button
            type="button"
            onClick={() => onBulkStatus(currentPeriod, "Approved")}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0f213d] bg-slate-100 rounded-xl hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {t.payroll.approveAll}
          </button>
          <button
            type="button"
            onClick={() => onBulkStatus(currentPeriod, "Paid")}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0f213d] rounded-xl hover:bg-[#162d50] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.payroll.markPeriodPaid}
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t.payroll.csv}
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div className="space-y-1">
          <p className="text-xs text-slate-500">{t.payroll.hintInline}</p>
          <p className="text-[11px] text-slate-500">
            {lang === "bn"
              ? "নোট: 'Paid' একটি পে-রোল রেকর্ড স্ট্যাটাস; এটি ব্যাংক/পেমেন্ট ট্রানজ্যাকশন যাচাই নয়।"
              : "Note: “Paid” is a payroll record status, not a verified bank/payment transaction."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <button
            type="button"
            onClick={() => setStatusFilter("All")}
            className={`transition-colors cursor-pointer ${
              statusFilter === "All" ? "font-semibold text-slate-900 underline underline-offset-4" : "hover:text-slate-900"
            }`}
          >
            {lang === "bn" ? "রেকর্ড" : "Records"}: <span className="font-mono font-semibold tabular-nums">{allPeriodRecords.length}</span>
          </button>
          <span className="text-slate-300">·</span>
          <button
            type="button"
            onClick={() => setStatusFilter((curr) => (curr === "Draft" ? "All" : "Draft"))}
            className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              statusFilter === "Draft" ? "font-semibold text-amber-800 underline underline-offset-4" : "text-amber-700 hover:text-amber-900"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            {translatePayrollStatus("Draft", lang)}: <span className="font-mono font-semibold tabular-nums">{statusCounts.draft}</span>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter((curr) => (curr === "Approved" ? "All" : "Approved"))}
            className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              statusFilter === "Approved" ? "font-semibold text-[#0f213d] underline underline-offset-4" : "text-[#0f213d] hover:text-slate-900"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#0f213d]" />
            {translatePayrollStatus("Approved", lang)}: <span className="font-mono font-semibold tabular-nums">{statusCounts.approved}</span>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter((curr) => (curr === "Paid" ? "All" : "Paid"))}
            className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              statusFilter === "Paid" ? "font-semibold text-emerald-800 underline underline-offset-4" : "text-emerald-700 hover:text-emerald-900"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            {translatePayrollStatus("Paid", lang)}: <span className="font-mono font-semibold tabular-nums">{statusCounts.paid}</span>
          </button>
        </div>
      </div>

      {/* Payroll Ledger Table */}
      <div className="apple-surface rounded-2xl overflow-hidden">
        {periodRecords.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-600">
              {t.payroll.emptyPeriod} {currentPeriod}.
            </p>
            <button
              type="button"
              onClick={() => onRecalculatePeriod(currentPeriod)}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0f213d] rounded-lg hover:bg-[#162d50] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t.payroll.generateFrom} ({employees.length})
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto touch-scroll-x">
            <table className="w-full min-w-[780px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                  <th className="text-left px-5 py-3.5">{t.payroll.colEmployee}</th>
                  <th className="text-right px-3 py-3.5">{t.payroll.colBasePay}</th>
                  <th className="text-right px-3 py-3.5">{t.payroll.colOtHrs}</th>
                  <th className="text-right px-3 py-3.5">{t.payroll.colCommission}</th>
                  <th className="text-right px-3 py-3.5">{t.payroll.colBonus}</th>
                  <th className="text-right px-3 py-3.5">{t.payroll.colDeductions}</th>
                  <th className="text-right px-3 py-3.5">{t.payroll.colNetPay}</th>
                  <th className="text-left px-3 py-3.5">{lang === "bn" ? "রেকর্ড স্ট্যাটাস" : "Record Status"}</th>
                  <th className="text-right px-5 py-3.5">{t.payroll.colSlip}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periodRecords.map((rec) => {
                  const locked = rec.status === "Paid";
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900">{rec.employeeName}</div>
                        <div className="text-xs text-slate-500">{rec.role}</div>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {formatCurrency(rec.basePay, currency)}
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          disabled={locked}
                          value={rec.overtimeHours}
                          onChange={(e) =>
                            onUpdateRecord(rec.id, {
                              overtimeHours: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-16 text-right px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-[#0f213d]"
                        />
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                        {rec.commission > 0 ? formatCurrency(rec.commission, currency) : "—"}
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step={25}
                          disabled={locked}
                          value={rec.bonus}
                          onChange={(e) =>
                            onUpdateRecord(rec.id, {
                              bonus: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-20 text-right px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-[#0f213d]"
                        />
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step={10}
                          disabled={locked}
                          value={rec.deductions}
                          onChange={(e) =>
                            onUpdateRecord(rec.id, {
                              deductions: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-20 text-right px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-[#0f213d]"
                        />
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(rec.netPay, currency)}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <select
                          value={rec.status}
                          onChange={(e) =>
                            onUpdateRecord(rec.id, { status: e.target.value as PayrollStatus })
                          }
                          aria-label={`${t.payroll.colStatus} — ${rec.employeeName}`}
                          className={`text-xs bg-transparent border border-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:border-[#0f213d] ${statusTextClass(
                            rec.status
                          )}`}
                        >
                          <option value="Draft">{translatePayrollStatus("Draft", lang)}</option>
                          <option value="Approved">{translatePayrollStatus("Approved", lang)}</option>
                          <option value="Paid">{translatePayrollStatus("Paid", lang)}</option>
                        </select>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPayslipRecord(rec)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {t.payroll.slipBtn}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Printable Payslip Modal */}
      {payslipRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade print-overlay">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl animate-modal-enter print-sheet print-a4">
            <div className="no-print px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">{t.payroll.payslipTitle}</h3>
              <button
                type="button"
                onClick={() => setPayslipRecord(null)}
                aria-label={t.payroll.close}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <div className="text-lg font-bold tracking-tight text-slate-900">{shopName}</div>
                  <div className="text-xs text-slate-500">{location}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-medium text-slate-500">{t.payroll.payPeriod}</div>
                  <div className="text-sm font-semibold text-slate-900">{payslipRecord.period}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-500">{t.payroll.colEmployee}</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {payslipRecord.employeeName}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t.payroll.roleDept}</div>
                  <div className="font-medium text-slate-800 mt-0.5">
                    {payslipRecord.role} · {translateDepartment(payslipRecord.department, lang)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{lang === "bn" ? "রেকর্ড স্ট্যাটাস" : "Record Status"}</div>
                  <div className={`mt-0.5 ${statusTextClass(payslipRecord.status)}`}>
                    {translatePayrollStatus(payslipRecord.status, lang)}
                    {payslipRecord.paidAt ? ` (${lang === "bn" ? "তারিখ" : "date"}: ${payslipRecord.paidAt})` : ""}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {lang === "bn" ? "যাচাইকৃত পেমেন্ট লেনদেন নয়" : "Not a verified payment transaction"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t.payroll.slipRef}</div>
                  <div className="font-mono text-slate-700 mt-0.5">
                    {payslipRecord.id.slice(-10).toUpperCase()}
                  </div>
                </div>
              </div>

              <div className="border-t border-b border-slate-200 py-3 space-y-2 text-sm tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-600">{t.payroll.baseSalaryHours}</span>
                  <span className="font-mono text-slate-900">
                    {formatCurrency(payslipRecord.basePay, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    {t.payroll.overtimeHrsLabel} ({payslipRecord.overtimeHours}{" "}
                    {t.payroll.hrsSuffix})
                  </span>
                  <span className="font-mono text-slate-900">
                    {formatCurrency(payslipRecord.overtimePay, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{t.payroll.salesCommission}</span>
                  <span className="font-mono text-emerald-700">
                    {formatCurrency(payslipRecord.commission, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{t.payroll.bonusAllowance}</span>
                  <span className="font-mono text-emerald-700">
                    {formatCurrency(payslipRecord.bonus, currency)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-dashed border-slate-200">
                  <span className="text-slate-600">{t.payroll.taxDeductions}</span>
                  <span className="font-mono text-red-700">
                    -{formatCurrency(payslipRecord.deductions, currency)}
                  </span>
                </div>
              </div>

              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  {t.payroll.netTakeHome}
                </span>
                <span className="text-2xl font-semibold font-mono tabular-nums text-[#0f213d]">
                  {formatCurrency(payslipRecord.netPay, currency)}
                </span>
              </div>
            </div>

            <div className="no-print px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayslipRecord(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                {t.payroll.close}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0f213d] rounded-lg hover:bg-[#162d50] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                {t.payroll.printPayslip}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
