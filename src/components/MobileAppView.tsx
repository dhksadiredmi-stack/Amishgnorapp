import { useRef, useState } from "react";
import { ExternalLink, Maximize2, RotateCw, Smartphone } from "lucide-react";
import { useI18n } from "../i18n/translations";

const MOBILE_APP_VIDEO_URL =
  "https://media.codeandchill.store/reels/f7e02d36/carvel.mp4";

export function MobileAppView() {
  const { lang } = useI18n();
  const bn = lang === "bn";
  const [frameMode, setFrameMode] = useState<"full" | "phone">("phone");
  const [error, setError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const handleReplay = () => {
    setError(false);
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = 0;
    void el.play().catch(() => {
      // Browser may require manual interaction to play
    });
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Compact Toolbar */}
      <div className="apple-surface rounded-2xl px-3.5 py-2.5 sm:px-5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#0f213d] text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4 text-emerald-300" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-[#0f213d] leading-tight truncate">
              {bn ? "মোবাইল অ্যাপ" : "Mobile App"}
            </h2>
            <p className="text-[11px] font-mono text-slate-500 truncate">
              {MOBILE_APP_VIDEO_URL}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
          <div className="hidden md:inline-flex items-center p-0.5 bg-slate-200/75 rounded-xl border border-[rgba(15,33,61,0.06)]">
            <button
              type="button"
              onClick={() => setFrameMode("phone")}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                frameMode === "phone"
                  ? "bg-white text-[#0f213d] shadow-xs"
                  : "text-slate-600 hover:text-[#0f213d]"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              {bn ? "ফোন ভিউ" : "Phone View"}
            </button>
            <button
              type="button"
              onClick={() => setFrameMode("full")}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                frameMode === "full"
                  ? "bg-white text-[#0f213d] shadow-xs"
                  : "text-slate-600 hover:text-[#0f213d]"
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              {bn ? "পূর্ণ স্ক্রিন" : "Full Width"}
            </button>
          </div>

          <button
            type="button"
            onClick={handleReplay}
            aria-label={bn ? "পুনরায় চালান" : "Replay"}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer apple-press"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{bn ? "রিস্টার্ট" : "Replay"}</span>
          </button>

          <a
            href={MOBILE_APP_VIDEO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0f213d] hover:bg-[#162d50] rounded-xl cursor-pointer apple-press whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{bn ? "নতুন ট্যাবে খুলুন" : "Open External"}</span>
          </a>
        </div>
      </div>

      {/* Embedded Video Container */}
      <div className={`flex justify-center ${frameMode === "phone" ? "md:py-2" : ""}`}>
        <div
          className={`relative w-full overflow-hidden bg-slate-950 transition-all duration-200 flex items-center justify-center ${
            frameMode === "phone"
              ? "md:w-[400px] md:h-[740px] h-[calc(100dvh-210px)] min-h-[520px] md:rounded-[2.25rem] md:border-[10px] md:border-[#0f213d] shadow-2xl rounded-2xl border border-[rgba(15,33,61,0.08)]"
              : "h-[calc(100dvh-205px)] lg:h-[calc(100dvh-165px)] min-h-[480px] rounded-2xl border border-[rgba(15,33,61,0.08)] shadow-sm"
          }`}
        >
          {error ? (
            <div className="p-6 text-center space-y-3 text-slate-200">
              <p className="text-sm font-medium">
                {bn ? "ভিডিওটি লোড করা যায়নি।" : "Could not load the video stream."}
              </p>
              <a
                href={MOBILE_APP_VIDEO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0f213d] bg-white rounded-xl hover:bg-slate-100"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {bn ? "সরাসরি ভিডিও খুলুন" : "Open video directly"}
              </a>
            </div>
          ) : (
            <video
              ref={videoRef}
              src={MOBILE_APP_VIDEO_URL}
              controls
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              onError={() => setError(true)}
              className="w-full h-full object-contain bg-slate-950"
            />
          )}
        </div>
      </div>
    </div>
  );
}
