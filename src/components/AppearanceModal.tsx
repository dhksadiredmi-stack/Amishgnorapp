import React from "react";
import { Check, Sparkles, X } from "lucide-react";
import { AppearanceSettings, BackdropStyle, GlassStyle } from "../types";
import { useI18n } from "../i18n/translations";

interface AppearanceModalProps {
  open: boolean;
  appearance: AppearanceSettings;
  onChange: (next: AppearanceSettings) => void;
  onClose: () => void;
}

const GLASS_OPTIONS: Array<{
  id: GlassStyle;
  label: string;
  descEn: string;
  descBn: string;
  swatch: string;
}> = [
  {
    id: "frost",
    label: "Frost",
    descEn: "Crisp 22px frosted blur with balanced depth",
    descBn: "স্বচ্ছ ও ভারসাম্যপূর্ণ ফ্রস্ট গ্লাস",
    swatch: "bg-white/75 border-white shadow-sm",
  },
  {
    id: "milk",
    label: "Milk",
    descEn: "Soft opaque pearl surface for bright readability",
    descBn: "উজ্জ্বল ও স্পষ্ট মিল্ক গ্লাস",
    swatch: "bg-white/95 border-slate-200 shadow-sm",
  },
  {
    id: "prism",
    label: "Prism",
    descEn: "Luminous gradient refraction with specular edge",
    descBn: "আলো-প্রতিফলিত প্রিজম গ্লাস",
    swatch: "bg-gradient-to-br from-white/90 via-sky-50/80 to-emerald-50/80 border-white shadow-sm",
  },
  {
    id: "ocean",
    label: "Clear · Ocean",
    descEn: "Cool coastal teal-tinted glass surface",
    descBn: "নীল-সমুদ্র আভার ওশেন গ্লাস",
    swatch: "bg-sky-50/80 border-sky-200/80 shadow-sm",
  },
];

const BACKDROP_OPTIONS: Array<{
  id: BackdropStyle;
  labelEn: string;
  labelBn: string;
  previewClass: string;
}> = [
  {
    id: "mist",
    labelEn: "Coastal Mist",
    labelBn: "কোস্টাল মিস্ট",
    previewClass: "bg-gradient-to-br from-slate-100 via-sky-100/80 to-indigo-100/70",
  },
  {
    id: "ocean",
    labelEn: "Ocean Tide",
    labelBn: "ওশেন টাইড",
    previewClass: "bg-gradient-to-br from-cyan-100/80 via-sky-100 to-teal-100/70",
  },
  {
    id: "atelier",
    labelEn: "Atelier Photo",
    labelBn: "আটেলিয়ার ফটো",
    previewClass: "bg-gradient-to-br from-stone-200 via-amber-100/70 to-slate-200",
  },
  {
    id: "linen",
    labelEn: "Warm Linen",
    labelBn: "সফট লিনেন",
    previewClass: "bg-gradient-to-br from-stone-100 via-slate-100 to-emerald-50/80",
  },
];

export function AppearanceModal({
  open,
  appearance,
  onChange,
  onClose,
}: AppearanceModalProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade"
      onClick={onClose}
    >
      <div
        className="bg-white/95 backdrop-blur-2xl border border-white/80 rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto shadow-2xl animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0f213d]" />
            <h3 className="text-base font-semibold text-slate-900">
              {bn ? "গ্লাস ও ব্যাকগ্রাউন্ড থিম" : "Lucent Appearance"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={bn ? "বন্ধ করুন" : "Close"}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div>
            <div className="text-xs font-semibold text-slate-700 mb-2.5">
              {bn ? "গ্লাস স্টাইল" : "Glass Surface Style"}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {GLASS_OPTIONS.map((opt) => {
                const active = appearance.glass === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ ...appearance, glass: opt.id })}
                    className={`text-left p-3 rounded-xl border transition-all apple-press cursor-pointer ${
                      active
                        ? "border-[#0f213d] bg-white shadow-sm ring-2 ring-[#0f213d]/15"
                        : "border-slate-200/80 bg-white/65 hover:bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`w-6 h-4 rounded-md border ${opt.swatch}`} />
                      {active && <Check className="w-3.5 h-3.5 text-[#0f213d]" />}
                    </div>
                    <div className="mt-2 text-xs font-semibold text-slate-900">{opt.label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                      {bn ? opt.descBn : opt.descEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-700 mb-2.5">
              {bn ? "ক্যানভাস ব্যাকড্রপ" : "Ambient Backdrop"}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {BACKDROP_OPTIONS.map((bg) => {
                const active = appearance.backdrop === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onChange({ ...appearance, backdrop: bg.id })}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all apple-press cursor-pointer ${
                      active
                        ? "border-[#0f213d] bg-white shadow-sm ring-2 ring-[#0f213d]/15"
                        : "border-slate-200/80 bg-white/65 hover:bg-white"
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-lg border border-white/80 shrink-0 ${bg.previewClass}`} />
                    <span className="text-xs font-medium text-slate-800 truncate">
                      {bn ? bg.labelBn : bg.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200/70 bg-slate-50/70 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0f213d] hover:bg-[#162d50] rounded-xl apple-press cursor-pointer"
          >
            {bn ? "সম্পন্ন" : "Done"}
          </button>
        </div>
      </div>
    </div>
  );
}
