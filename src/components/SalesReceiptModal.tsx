import { useEffect, useState } from "react";
import { Printer, X } from "lucide-react";
import { SaleRecord } from "../types";
import { formatCurrency, formatDateTime } from "../utils/storage";
import { useI18n } from "../i18n/translations";

interface SalesReceiptModalProps {
  sale: SaleRecord;
  shopName: string;
  location: string;
  currency: string;
  onClose: () => void;
}

export function SalesReceiptModal({
  sale,
  shopName,
  location,
  currency,
  onClose,
}: SalesReceiptModalProps) {
  const { lang } = useI18n();
  const [receiptLang, setReceiptLang] = useState<"en" | "bn">(lang);
  const [paper, setPaper] = useState<"thermal" | "a4">("thermal");
  const bn = receiptLang === "bn";

  useEffect(() => {
    document.body.classList.add("has-print-sheet");
    return () => {
      document.body.classList.remove("has-print-sheet");
    };
  }, []);

  const totalQty = sale.items.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0);

  const statusLabel = (st: SaleRecord["status"]) => {
    if (!bn) return st;
    if (st === "Completed") return "সম্পন্ন";
    if (st === "Returned") return "রিটার্ন";
    return "বাতিল";
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-backdrop-fade print-overlay">
      <div
        className={`bg-white border border-slate-200 rounded-2xl w-full ${
          paper === "thermal" ? "max-w-[380px]" : "max-w-2xl"
        } max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden animate-modal-enter print-sheet ${
          paper === "thermal" ? "print-thermal" : "print-a4"
        }`}
      >
        {/* Top Controls (hidden on print) */}
        <div className="no-print px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-0.5 bg-slate-200/80 rounded-lg text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setReceiptLang("en")}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                  receiptLang === "en" ? "bg-white text-[#0f213d] shadow-xs" : "text-slate-600"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setReceiptLang("bn")}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                  receiptLang === "bn" ? "bg-white text-[#0f213d] shadow-xs" : "text-slate-600"
                }`}
              >
                বাংলা
              </button>
            </div>
            <div className="inline-flex p-0.5 bg-slate-200/80 rounded-lg text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setPaper("thermal")}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                  paper === "thermal" ? "bg-white text-[#0f213d] shadow-xs" : "text-slate-600"
                }`}
              >
                {bn ? "থার্মাল" : "Thermal"}
              </button>
              <button
                type="button"
                onClick={() => setPaper("a4")}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                  paper === "a4" ? "bg-white text-[#0f213d] shadow-xs" : "text-slate-600"
                }`}
              >
                A4
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={bn ? "বন্ধ করুন" : "Close"}
            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-[#0f213d] rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 touch-scroll-y text-[#0f213d]">
          {/* Shop Header */}
          <div
            className={`pb-4 border-b border-dashed border-slate-300 ${
              paper === "thermal" ? "text-center" : "flex items-start justify-between gap-4"
            }`}
          >
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[#0f213d]">
                {bn ? "আমিষঘর আইটি" : shopName}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{location}</p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 mt-2">
                {bn ? "বিক্রয় রসিদ / ইনভয়েস" : "Sales Receipt / Invoice"}
              </p>
            </div>
            <div className={paper === "thermal" ? "mt-2 text-[11px]" : "text-right text-xs"}>
              <div className="font-mono font-semibold text-[#0f213d]">{sale.invoiceNumber}</div>
              <div className="text-slate-500 tabular-nums mt-0.5">
                {formatDateTime(sale.createdAt, bn ? "bn-BD" : "en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
            </div>
          </div>

          {/* Meta Grid */}
          <div className="py-3 border-b border-dashed border-slate-300 grid grid-cols-2 gap-2 text-xs">
            <div>
              <div className="text-[10.5px] text-slate-500">{bn ? "গ্রাহক" : "Customer"}</div>
              <div className="font-semibold text-[#0f213d] mt-0.5 truncate">{sale.customerName}</div>
            </div>
            <div className="text-right">
              <div className="text-[10.5px] text-slate-500">{bn ? "পেমেন্ট মাধ্যম" : "Payment"}</div>
              <div className="font-semibold text-[#0f213d] mt-0.5">
                {sale.paymentMethod} ·{" "}
                <span
                  className={
                    sale.status === "Completed"
                      ? "text-emerald-700"
                      : sale.status === "Returned"
                        ? "text-amber-700"
                        : "text-rose-700"
                  }
                >
                  {statusLabel(sale.status)}
                </span>
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="py-3 border-b border-dashed border-slate-300">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[10.5px] text-slate-500 border-b border-slate-200">
                  <th className="text-left pb-1.5 font-medium">{bn ? "পণ্য" : "Item"}</th>
                  <th className="text-center pb-1.5 font-medium w-12">{bn ? "পরি." : "Qty"}</th>
                  <th className="text-right pb-1.5 font-medium">{bn ? "দর" : "Rate"}</th>
                  <th className="text-right pb-1.5 font-medium">{bn ? "মোট" : "Total"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sale.items.map((line, idx) => (
                  <tr key={`${line.garmentId}-${line.size}-${idx}`}>
                    <td className="py-2 pr-2 align-top">
                      <div className="font-medium text-[#0f213d] leading-snug">{line.garmentName}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {line.sku} · {bn ? "সাইজ" : "Size"} {line.size}
                      </div>
                    </td>
                    <td className="py-2 text-center font-mono tabular-nums align-top">{line.quantity}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-600 align-top whitespace-nowrap">
                      {formatCurrency(line.unitPrice, currency)}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-semibold text-[#0f213d] align-top whitespace-nowrap">
                      {formatCurrency(line.lineTotal, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="py-3 space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between text-slate-600">
              <span>{bn ? "মোট পিস" : "Total items"}</span>
              <span className="font-mono font-medium">{totalQty}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>{bn ? "সাবটোটাল" : "Subtotal"}</span>
              <span className="font-mono">{formatCurrency(sale.subtotal, currency)}</span>
            </div>
            {sale.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>{bn ? "ডিসকাউন্ট / ছাড়" : "Discount"}</span>
                <span className="font-mono">-{formatCurrency(sale.discountAmount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-2 mt-1 border-t border-slate-300 text-base font-bold text-[#0f213d]">
              <span>{bn ? "সর্বমোট প্রদেয়" : "Grand Total"}</span>
              <span className="font-mono tabular-nums">{formatCurrency(sale.total, currency)}</span>
            </div>
          </div>

          {sale.note && (
            <div className="mt-2 px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-lg text-[11px] text-slate-600">
              <span className="font-semibold">{bn ? "নোট: " : "Note: "}</span>
              {sale.note}
            </div>
          )}

          {/* Footer */}
          <div className="mt-4 pt-3 border-t border-dashed border-slate-300 text-center space-y-1 text-[10.5px] text-slate-500">
            <p className="font-medium text-slate-700">
              {bn
                ? "আমাদের সাথে কেনাকাটার জন্য ধন্যবাদ!"
                : "Thank you for shopping with us!"}
            </p>
            <p>
              {bn
                ? "রসিদ সহ ৭ দিনের মধ্যে পণ্য পরিবর্তন করা যাবে (অব্যবহৃত ও ট্যাগসহ)।"
                : "Exchange within 7 days with original receipt & tags attached."}
            </p>
          </div>
        </div>

        {/* Footer Actions (hidden on print) */}
        <div className="no-print px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 cursor-pointer"
          >
            {bn ? "বন্ধ করুন" : "Close"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0f213d] rounded-xl hover:bg-[#162d50] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            {bn ? "রসিদ প্রিন্ট করুন" : "Print Receipt"}
          </button>
        </div>
      </div>
    </div>
  );
}
