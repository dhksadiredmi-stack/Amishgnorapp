import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Check,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  PanelRightClose,
  Send,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  AppView,
  AssistantSettings,
  AttendanceStatus,
  CartSeedRequest,
  ChatMessage,
  ProposedAgentAction,
  ShopState,
} from "../types";
import { useI18n } from "../i18n/translations";
import {
  askBusinessAssistant,
  checkServerGeminiStatus,
} from "../utils/assistantEngine";
import {
  isSpeechRecognitionSupported,
  parseAndExecuteFloorCommand,
  speakFloorFeedback,
  VoiceCommandLang,
} from "../utils/voiceCommands";
import { getGarmentTotalUnits, getZeroStockSizes, isLowStockGarment } from "../utils/storage";
import { FormattedChatText } from "./FormattedChatText";

interface RightAgentRailProps {
  open: boolean;
  activeView: AppView;
  state: ShopState;
  messages: ChatMessage[];
  assistantSettings: AssistantSettings;
  onClose: () => void;
  onExpandFull: () => void;
  onAddMessage: (msg: ChatMessage) => void;
  onApplyAction: (messageId: string, action: ProposedAgentAction) => void;
  onDismissAction: (messageId: string, actionId: string) => void;
  onClearChat: () => void;
  onCartSeed?: (seed: CartSeedRequest) => void;
  onUpdateAttendance?: (employeeId: string, status: AttendanceStatus) => void;
  onToast?: (msg: string) => void;
}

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

export function RightAgentRail({
  open,
  activeView,
  state,
  messages,
  assistantSettings,
  onClose,
  onExpandFull,
  onAddMessage,
  onApplyAction,
  onDismissAction,
  onClearChat,
  onCartSeed,
  onUpdateAttendance,
  onToast,
}: RightAgentRailProps) {
  const { lang, t } = useI18n();
  const bn = lang === "bn";
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [smartReady, setSmartReady] = useState(false);
  const [speechLang, setSpeechLang] = useState<VoiceCommandLang>(bn ? "bn-BD" : "en-US");
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micHint, setMicHint] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const speechSupported = isSpeechRecognitionSupported();

  useEffect(() => {
    setSpeechLang(lang === "bn" ? "bn-BD" : "en-US");
  }, [lang]);

  useEffect(() => {
    let active = true;
    void checkServerGeminiStatus().then((ready) => {
      if (active) setSmartReady(ready);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, loading, open]);

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, []);

  const lowStockCount = useMemo(
    () => state.inventory.filter((g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0).length,
    [state.inventory]
  );

  const totalUnits = useMemo(
    () => state.inventory.reduce((sum, g) => sum + getGarmentTotalUnits(g), 0),
    [state.inventory]
  );

  const contextualPrompts = useMemo(() => {
    if (bn) {
      if (activeView === "inventory") {
        return [
          { label: "কম স্টক", query: "কোন পোশাকগুলোর স্টক কম বা কোনো সাইজ শেষ হয়ে গেছে?" },
          { label: "খসড়া PO", query: "সবচেয়ে কম স্টক থাকা পোশাকের ক্রয় অর্ডার তৈরি করো।" },
          { label: "মজুদ মূল্য", query: "দোকানের মোট পোশাকের স্টক ও মূল্য দেখাও।" },
          { label: "সাপ্লায়ার", query: "সাপ্লায়ার তালিকা ও চলমান ক্রয় অর্ডার (PO) দেখাও।" },
        ];
      }
      if (activeView === "employees" || activeView === "payroll") {
        return [
          { label: "আজকের হাজিরা", query: "আজকে কোন কর্মচারী অনুপস্থিত বা ছুটিতে আছেন?" },
          { label: "বেতন হিসাব", query: "চলতি মাসের বেতন-ভাতার সারসংক্ষেপ ও মোট হিসাব দেখাও।" },
          { label: "শীর্ষ বিক্রয়কর্মী", query: "দোকানের শীর্ষ বিক্রয়কর্মী কারা এবং কমিশন কত?" },
          { label: "বোনাস প্রস্তাব", query: "Tasnim Akter এর জন্য ৳১,৫০০ বোনাস প্রস্তাব করো।" },
        ];
      }
      if (activeView === "sales" || activeView === "customers" || activeView === "expenses") {
        return [
          { label: "বিক্রয় রিপোর্ট", query: "দোকানের শীর্ষ বিক্রয়কর্মী কারা এবং সাম্প্রতিক বিক্রয় কত?" },
          { label: "গ্রাহক ও অর্ডার", query: "গ্রাহক, বিক্রয় ও অর্ডারের অবস্থা দেখাও।" },
          { label: "লাভ ও মার্জিন", query: "দোকানের লাভ ও মার্জিনের হিসাব দেখাও।" },
          { label: "সম্পূর্ণ রিপোর্ট", query: "দোকানের সম্পূর্ণ রিপোর্ট দেখাও" },
        ];
      }
      return [
        { label: "দোকানের রিপোর্ট", query: "দোকানের সম্পূর্ণ রিপোর্ট দেখাও" },
        { label: "কম স্টক", query: "কোন পোশাকগুলোর স্টক কম বা কোনো সাইজ শেষ হয়ে গেছে?" },
        { label: "আজকের হাজিরা", query: "আজকে কারা অনুপস্থিত বা ছুটিতে আছেন?" },
        { label: "বেতন হিসাব", query: "বর্তমান মাসের বেতন-ভাতার সারসংক্ষেপ দেখাও।" },
      ];
    }

    if (activeView === "inventory") {
      return [
        { label: "Low stock alerts", query: "Which garments are low stock or sold out in specific sizes?" },
        { label: "Draft reorder PO", query: "Draft purchase orders for our lowest stock outerwear and knitwear." },
        { label: "Stock valuation", query: "Summarize total garment inventory units, retail valuation, and categories." },
        { label: "Suppliers & POs", query: "List suppliers and active purchase orders." },
      ];
    }
    if (activeView === "employees" || activeView === "payroll") {
      return [
        { label: "Absent today", query: "Who is absent or on leave today?" },
        { label: "Payroll summary", query: "Summarize payroll and list draft payouts." },
        { label: "Top floor sales", query: "Who are our top sales staff and what commission have they earned?" },
        { label: "Propose bonus", query: "Propose a ৳1,500 holiday sales bonus for Tasnim Akter." },
      ];
    }
    if (activeView === "sales" || activeView === "customers" || activeView === "expenses") {
      return [
        { label: "Sales & trends", query: "Show sales movements and best selling garments." },
        { label: "Customers & orders", query: "Summarize customers, POS invoices, and active orders." },
        { label: "Profit & margin", query: "Summarize inventory gross margin and purchase costs." },
        { label: "Store report", query: "Show full store operations report" },
      ];
    }
    return [
      { label: "Store report", query: "Show full store operations report" },
      { label: "Low stock", query: "Which garments are low stock or sold out in specific sizes?" },
      { label: "Absent today", query: "Who is absent or on leave today?" },
      { label: "Payroll check", query: "Summarize payroll and list draft payouts." },
    ];
  }, [activeView, bn]);

  const sendPrompt = async (raw: string, fromVoice = false) => {
    const trimmed = raw.trim();
    if (!trimmed || loading || !assistantSettings.enabled) return;

    const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: "user",
      text: trimmed,
      timestamp,
    };

    onAddMessage(userMsg);
    setInput("");
    setMicHint(null);

    // Check deterministic instant floor actions (cart add / attendance mark) first
    const cmdLang = speechLang === "bn-BD" ? "bn" : "en";
    const floorCmd = parseAndExecuteFloorCommand(trimmed, state, cmdLang);
    if (floorCmd.matched && (floorCmd.cartSeed || floorCmd.attendanceUpdate)) {
      if (floorCmd.cartSeed) onCartSeed?.(floorCmd.cartSeed);
      if (floorCmd.attendanceUpdate) {
        onUpdateAttendance?.(floorCmd.attendanceUpdate.employeeId, floorCmd.attendanceUpdate.status);
      }
      onToast?.(floorCmd.toastText || floorCmd.displayText);
      onAddMessage({
        id: `msg-${Date.now()}-a`,
        role: "assistant",
        text: floorCmd.displayText,
        timestamp,
        source: "offline-rules",
      });
      if (autoSpeak || fromVoice) {
        speakFloorFeedback(floorCmd.spokenText, speechLang);
      }
      return;
    }

    setLoading(true);
    try {
      const reply = await askBusinessAssistant(
        trimmed,
        state,
        messages,
        lang,
        assistantSettings,
        { allowGemini: true }
      );
      onAddMessage({
        id: `msg-${Date.now()}-a`,
        role: "assistant",
        text: reply.text,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        source: reply.source,
        toolsUsed: reply.toolsUsed,
        proposedActions: reply.proposedActions,
      });
      if (autoSpeak || fromVoice) {
        const cleanSpoken = reply.text
          .replace(/[#*_`~]/g, "")
          .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
          .replace(/\n+/g, " ")
          .slice(0, 260);
        speakFloorFeedback(cleanSpoken, speechLang);
      }
    } catch {
      onAddMessage({
        id: `msg-${Date.now()}-e`,
        role: "assistant",
        text: bn
          ? "উত্তর তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।"
          : "Unable to process that request right now. Please try again.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        error: true,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input, false);
  };

  const toggleVoice = () => {
    if (!speechSupported) {
      setMicHint(
        bn
          ? "এই ব্রাউজারে ভয়েস সাপোর্ট নেই — নিচে লিখে প্রশ্ন করুন।"
          : "Voice unavailable in this browser — type below instead."
      );
      return;
    }

    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      setMicHint(null);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.lang = speechLang;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onstart = () => {
        setIsListening(true);
        setMicHint(speechLang === "bn-BD" ? "শুনছি... এখন বলুন" : "Listening... speak now");
      };
      recognition.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript || "";
        setIsListening(false);
        setMicHint(null);
        if (transcript) {
          void sendPrompt(transcript, true);
        }
      };
      recognition.onerror = (ev) => {
        setIsListening(false);
        const reason = ev?.error;
        setMicHint(
          reason === "not-allowed"
            ? bn
              ? "মাইক্রোফোন অনুমতি বন্ধ — নিচে টাইপ করুন।"
              : "Mic permission blocked — type below."
            : bn
              ? "কথা স্পষ্ট শোনা যায়নি — আবার চেষ্টা করুন।"
              : "Could not hear clearly — try again."
        );
      };
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } catch {
      setIsListening(false);
      setMicHint(bn ? "ভয়েস চালু করা যায়নি।" : "Unable to start microphone.");
    }
  };

  const handleSpeak = (messageId: string, text: string) => {
    if (!("speechSynthesis" in window)) return;
    if (speakingMessageId === messageId) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleanText = text
      .replace(/[#*_`~]/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^[-+*•]\s+/gm, "")
      .replace(/\n+/g, " ");
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = bn || /[\u0980-\u09FF]/.test(cleanText) ? "bn-BD" : "en-US";
    utterance.rate = 0.96;
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);
    setSpeakingMessageId(messageId);
    window.speechSynthesis.speak(utterance);
  };

  if (!open || !assistantSettings.enabled) return null;

  const engineLabel = assistantSettings.ollamaEnabled
    ? "Ollama"
    : smartReady
      ? bn
        ? "স্মার্ট সহকারী"
        : "Smart Assistant"
      : bn
        ? "লোকাল ইঞ্জিন"
        : "Store Engine";

  const sourceText = (source?: ChatMessage["source"]) => {
    if (source === "gemini") return bn ? "স্মার্ট সহকারী" : "Smart Assistant";
    if (source === "gemini-fallback" || source === "ollama-fallback") {
      return bn ? "অফলাইন ব্যাকআপ" : "Offline fallback";
    }
    if (source === "ollama") return "Ollama";
    return bn ? "লোকাল ডাটা" : "Live records";
  };

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="no-print fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[2px] animate-backdrop-fade"
      />

      <aside
        aria-label={bn ? "AI স্টোর এজেন্ট" : "AI Store Agent drawer"}
        className="no-print fixed inset-y-0 right-0 z-50 w-full sm:max-w-[410px] h-[100dvh] bg-white border-l border-[rgba(15,33,61,0.1)] shadow-2xl flex flex-col overflow-hidden animate-drawer-in"
      >
        {/* Clean Slim Header */}
        <div className="px-4 py-3 border-b border-[rgba(15,33,61,0.08)] bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#0f213d] text-indigo-300 flex items-center justify-center shrink-0 shadow-xs">
              <Bot className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#0f213d] truncate leading-tight">
                {bn ? "দোকান AI এজেন্ট" : "AI Store Agent"}
              </div>
              <div className="text-[11px] text-slate-500 truncate tabular-nums mt-0.5">
                {engineLabel} · {totalUnits} {bn ? "পিস" : "pcs"} · {lowStockCount}{" "}
                {bn ? "সতর্কতা" : "alerts"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onExpandFull}
              title={bn ? "পূর্ণ পর্দায় খুলুন" : "Open full assistant view"}
              aria-label={bn ? "পূর্ণ পর্দায় খুলুন" : "Open full assistant view"}
              className="w-9 h-9 flex items-center justify-center text-slate-500 hover:text-[#0f213d] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer apple-press"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onClearChat}
                title={t.agent.clearBtn}
                aria-label={t.agent.clearBtn}
                className="w-9 h-9 flex items-center justify-center text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer apple-press"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title={bn ? "বন্ধ করুন" : "Close AI panel"}
              aria-label={bn ? "AI এজেন্ট বন্ধ করুন" : "Close AI panel"}
              className="w-9 h-9 flex items-center justify-center text-slate-500 hover:text-[#0f213d] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer apple-press"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Compact Single-Row Scrollable Quick Shortcuts (leaves maximum height for chat!) */}
        <div className="px-3.5 py-2 border-b border-[rgba(15,33,61,0.08)] bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll-x">
            {contextualPrompts.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={loading}
                onClick={() => void sendPrompt(item.query, false)}
                className="px-3 min-h-[34px] py-1.5 text-[11.5px] font-medium text-[#0f213d] bg-white hover:bg-slate-100 border border-[rgba(15,33,61,0.1)] rounded-full whitespace-nowrap shrink-0 transition-all apple-press cursor-pointer disabled:opacity-50"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Spacious Conversation Feed */}
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto touch-scroll-y px-4 py-4 space-y-3.5 bg-[#f8fafc]">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-white border border-[rgba(15,33,61,0.08)] shadow-2xs flex items-center justify-center text-[#0f213d]">
                <Bot className="w-6 h-6" />
              </div>
              <div className="text-sm font-semibold text-[#0f213d]">
                {bn ? `${state.shopName} সহায়ক প্রস্তুত` : `${state.shopName} Agent Ready`}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed max-w-[260px]">
                {bn
                  ? "উপরের শর্টকাট চাপুন, প্রশ্ন লিখুন, অথবা মাইক চেপে বাংলা/ইংরেজিতে কমান্ড দিন।"
                  : "Tap a quick chip above, ask a store question, or tap the mic for Bangla/English voice commands."}
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    msg.role === "user"
                      ? "bg-[#0f213d] text-white shadow-xs rounded-br-md"
                      : msg.error
                        ? "bg-rose-50 text-rose-800 border border-rose-200 rounded-bl-md"
                        : "bg-white text-slate-900 border border-[rgba(15,33,61,0.08)] shadow-2xs rounded-bl-md"
                  }`}
                >
                  <FormattedChatText text={msg.text} isUser={msg.role === "user"} />
                </div>

                {msg.role === "assistant" && !msg.error && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 px-0.5">
                    <button
                      type="button"
                      onClick={() => handleSpeak(msg.id, msg.text)}
                      className="inline-flex items-center gap-1 hover:text-[#0f213d] font-medium cursor-pointer"
                    >
                      {speakingMessageId === msg.id ? (
                        <VolumeX className="w-3.5 h-3.5 text-amber-700" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[#0f213d]" />
                      )}
                      <span>
                        {speakingMessageId === msg.id ? t.agent.stopSpeaking : t.agent.speakAnswer}
                      </span>
                    </button>
                    <span aria-hidden="true">·</span>
                    <span>{sourceText(msg.source)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-slate-400">{msg.timestamp}</span>
                  </div>
                )}

                {msg.role === "user" && (
                  <div className="mt-1 text-[10.5px] text-slate-400 tabular-nums px-0.5">
                    {msg.timestamp}
                  </div>
                )}

                {msg.proposedActions && msg.proposedActions.length > 0 && (
                  <div className="mt-2 w-full space-y-2">
                    {msg.proposedActions.map((action) => (
                      <div
                        key={action.id}
                        className="bg-white border border-[rgba(15,33,61,0.1)] rounded-xl p-3 space-y-2 shadow-2xs"
                      >
                        <div>
                          <div className="text-xs font-semibold text-[#0f213d]">{action.title}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{action.summary}</div>
                        </div>
                        {action.applied ? (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <Check className="w-3.5 h-3.5" />
                            <span>{t.agent.applied}</span>
                          </div>
                        ) : action.dismissed ? (
                          <div className="text-[11px] text-slate-400">{t.agent.dismissed}</div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onApplyAction(msg.id, action)}
                              className="px-3 py-1.5 min-h-[34px] text-xs font-medium text-white bg-[#0f213d] hover:bg-[#162d50] rounded-lg cursor-pointer apple-press"
                            >
                              {t.agent.applyUpdate}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDismissAction(msg.id, action.id)}
                              className="px-3 py-1.5 min-h-[34px] text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                            >
                              {t.agent.dismissUpdate}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}

          {loading && (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 bg-white border border-[rgba(15,33,61,0.08)] px-3.5 py-2.5 rounded-2xl shadow-2xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0f213d]" />
              <span>{t.agent.reviewing}</span>
            </div>
          )}
        </div>

        {/* Unified Bottom Voice + Text Composer */}
        <div className="border-t border-[rgba(15,33,61,0.08)] bg-white px-3 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] space-y-2 shrink-0">
          {/* Compact Voice Controls Row */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-500 min-w-0 truncate">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isListening
                    ? "bg-rose-500 animate-pulse"
                    : speechSupported
                      ? "bg-emerald-500"
                      : "bg-amber-500"
                }`}
              />
              <span className="truncate">
                {micHint ||
                  (bn ? "ভয়েস কমান্ড ও চ্যাট" : "Voice commands & chat")}
              </span>
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[10.5px]">
                {(["en-US", "bn-BD"] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setSpeechLang(code)}
                    className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-colors ${
                      speechLang === code
                        ? "bg-white text-[#0f213d] shadow-2xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {code === "en-US" ? "EN" : "BN"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setAutoSpeak((v) => !v)}
                title={autoSpeak ? (bn ? "ভয়েস উত্তর বন্ধ করুন" : "Mute auto read-back") : (bn ? "উত্তর উচ্চস্বরে পড়ুন" : "Auto read answers aloud")}
                aria-label={autoSpeak ? "Mute auto read-back" : "Enable auto read-back"}
                className={`w-7 h-7 flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  autoSpeak
                    ? "bg-indigo-50 border-indigo-200 text-indigo-700"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:text-[#0f213d]"
                }`}
              >
                {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Single Unified Input Row */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={t.agent.voiceInput}
              title={isListening ? t.agent.listening : t.agent.voiceInput}
              className={`min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                isListening
                  ? "bg-rose-600 text-white border-rose-700 animate-pulse"
                  : "bg-slate-50 text-[#0f213d] border-[rgba(15,33,61,0.12)] hover:bg-slate-100"
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isListening
                  ? t.agent.listening
                  : bn
                    ? "জিজ্ঞাসা করুন বা কমান্ড লিখুন..."
                    : "Ask a question or floor command..."
              }
              disabled={loading}
              className="flex-1 min-w-0 min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-[16px] sm:text-xs bg-slate-50 border border-[rgba(15,33,61,0.12)] rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0f213d]"
            />

            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label={bn ? "এজেন্টে পাঠান" : "Send to AI agent"}
              className="min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center text-white bg-[#0f213d] hover:bg-[#162d50] rounded-xl disabled:opacity-45 transition-colors shrink-0 cursor-pointer apple-press"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
