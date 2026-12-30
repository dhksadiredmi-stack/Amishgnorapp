import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, Volume2, VolumeX } from "lucide-react";
import { AttendanceStatus, CartSeedRequest, ShopState } from "../types";
import {
  isSpeechRecognitionSupported,
  parseAndExecuteFloorCommand,
  speakFloorFeedback,
  VoiceCommandLang,
} from "../utils/voiceCommands";
import { useI18n } from "../i18n/translations";

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null;
  onerror: ((event: Event & { error?: string }) => void) | null;
  onend: (() => void) | null;
}

interface VoiceCommandBarProps {
  state: ShopState;
  compact?: boolean;
  onCartSeed?: (seed: CartSeedRequest) => void;
  onUpdateAttendance?: (employeeId: string, status: AttendanceStatus) => void;
  onCommandFeedback?: (text: string) => void;
}

export function VoiceCommandBar({
  state,
  compact = false,
  onCartSeed,
  onUpdateAttendance,
  onCommandFeedback,
}: VoiceCommandBarProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";

  const [speechLang, setSpeechLang] = useState<VoiceCommandLang>(bn ? "bn-BD" : "en-US");
  const [readBack, setReadBack] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [commandInput, setCommandInput] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<"idle" | "ok" | "warn">("idle");
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const supported = isSpeechRecognitionSupported();

  useEffect(() => {
    setSpeechLang(lang === "bn" ? "bn-BD" : "en-US");
  }, [lang]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, []);

  const executeCommand = (raw: string) => {
    const res = parseAndExecuteFloorCommand(raw, state, speechLang === "bn-BD" ? "bn" : "en");
    if (!res.matched) {
      setStatusTone("warn");
      setStatusMsg(res.spokenText);
      onCommandFeedback?.(res.spokenText);
      return;
    }

    if (res.cartSeed) {
      onCartSeed?.(res.cartSeed);
    }
    if (res.attendanceUpdate) {
      onUpdateAttendance?.(res.attendanceUpdate.employeeId, res.attendanceUpdate.status);
    }
    setStatusTone("ok");
    setStatusMsg(res.displayText.replace(/\n/g, " · "));
    onCommandFeedback?.(res.toastText || res.displayText);

    if (readBack) {
      speakFloorFeedback(res.spokenText, speechLang);
    }
    setCommandInput("");
  };

  const toggleMic = () => {
    if (!supported) {
      setStatusTone("warn");
      setStatusMsg(
        bn
          ? "এই ব্রাউজার ভয়েস API সাপোর্ট করে না — নিচে লিখে কমান্ড দিন।"
          : "Mic API unavailable in this browser — use the text command bar below."
      );
      return;
    }

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.lang = speechLang;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onstart = () => {
        setIsListening(true);
        setStatusTone("idle");
        setStatusMsg(
          speechLang === "bn-BD" ? "শুনছি... এখন বলুন" : "Listening... speak command"
        );
      };
      recognition.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript || "";
        setIsListening(false);
        if (transcript) {
          setCommandInput(transcript);
          executeCommand(transcript);
        }
      };
      recognition.onerror = (ev) => {
        setIsListening(false);
        setStatusTone("warn");
        const reason = (ev as { error?: string })?.error;
        setStatusMsg(
          reason === "not-allowed"
            ? bn
              ? "মাইক্রোফোন অনুমতি বন্ধ আছে — নিচে টাইপ করে কমান্ড চালান।"
              : "Microphone permission blocked — use the fallback command bar."
            : bn
              ? "কথা স্পষ্ট শোনা যায়নি — আবার চেষ্টা করুন বা টাইপ করুন।"
              : "Could not capture speech — retry or type below."
        );
      };
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } catch {
      setIsListening(false);
      setStatusTone("warn");
      setStatusMsg(bn ? "ভয়েস চালু করা যায়নি।" : "Unable to start microphone.");
    }
  };

  const quickExamples =
    speechLang === "bn-BD"
      ? ["কত টাকা বিক্রি হয়েছে?", "কম স্টক", "২টা পাঞ্জাবি L কার্টে যোগ করো", "ফারজানাকে উপস্থিত দেখাও"]
      : ["Add 2 Panjabi size L to cart", "Mark Farzana present", "Low stock", "Cash sale 2500"];

  return (
    <div
      className={`${
        compact
          ? "p-3 bg-indigo-50/60 border-b border-[rgba(15,33,61,0.08)]"
          : "apple-surface rounded-2xl p-4"
      } space-y-2.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isListening
                ? "bg-rose-500 animate-pulse"
                : supported
                  ? "bg-emerald-500"
                  : "bg-amber-500"
            }`}
          />
          <span className="text-xs font-semibold text-[#0f213d] truncate">
            {bn ? "ভয়েস-ফার্স্ট ফ্লোর কমান্ড" : "Voice-First Floor Commands"}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* en-US / bn-BD Toggle */}
          <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 text-[10.5px]">
            {(["en-US", "bn-BD"] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setSpeechLang(code)}
                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                  speechLang === code ? "bg-white text-[#0f213d] shadow-2xs" : "text-slate-600"
                }`}
              >
                {code === "en-US" ? "EN" : "BN"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setReadBack((v) => !v)}
            title={readBack ? "Mute voice reply" : "Read answer aloud"}
            className="min-w-[32px] min-h-[30px] flex items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#0f213d] cursor-pointer"
          >
            {readBack ? <Volume2 className="w-3.5 h-3.5 text-indigo-600" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Fallback Text Command Input + Native Mic Button */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (commandInput.trim()) executeCommand(commandInput);
        }}
        className="flex items-center gap-2"
      >
        <button
          type="button"
          onClick={toggleMic}
          aria-label="Speak floor command"
          className={`min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl border cursor-pointer shrink-0 transition-colors ${
            isListening
              ? "bg-rose-600 text-white border-rose-700"
              : "bg-[#0f213d] text-white border-[#0f213d] hover:bg-[#162d50]"
          }`}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>
        <input
          type="text"
          value={commandInput}
          onChange={(e) => setCommandInput(e.target.value)}
          placeholder={
            speechLang === "bn-BD"
              ? "কমান্ড বলুন বা লিখুন: যেমন 'কম স্টক'"
              : "Speak or type: e.g. 'Add 2 Panjabi size L to cart'"
          }
          className="flex-1 min-w-0 min-h-[44px] sm:min-h-[40px] px-3 text-[16px] sm:text-xs bg-white border border-[rgba(15,33,61,0.14)] rounded-xl focus:outline-none focus:border-[#0f213d]"
        />
        <button
          type="submit"
          disabled={!commandInput.trim()}
          aria-label="Run command"
          className="min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl bg-white border border-[rgba(15,33,61,0.14)] text-[#0f213d] hover:bg-slate-100 disabled:opacity-45 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Live Status Readout */}
      {statusMsg && (
        <div
          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium ${
            statusTone === "ok"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : statusTone === "warn"
                ? "bg-amber-50 text-amber-800 border border-amber-200"
                : "bg-indigo-100/70 text-indigo-800"
          }`}
        >
          {statusMsg}
        </div>
      )}

      {/* One-Tap Sample Chips */}
      {!compact && (
        <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll-x pb-0.5">
          {quickExamples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => executeCommand(ex)}
              className="px-2.5 py-1 text-[11px] font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {ex}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
