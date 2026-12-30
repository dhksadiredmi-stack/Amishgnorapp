import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  Download,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  ShoppingCart,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { CartSeedRequest, GarmentItem } from "../types";
import { formatCurrency, getGarmentTotalUnits } from "../utils/storage";
import {
  generateOutfitLooks,
  getFirstAvailableSize,
  OutfitLook,
  resolveColorHex,
} from "../utils/stylistEngine";
import { useI18n } from "../i18n/translations";

interface StylistStudioProps {
  inventory: GarmentItem[];
  currency: string;
  onAddOutfitToCart: (seed: CartSeedRequest) => void;
}

interface BoardLayer {
  uid: string;
  garment: GarmentItem;
  size: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

type MannequinStyle = "classic" | "tailored" | "ethnic";

const CANVAS_W = 540;
const CANVAS_H = 620;

export function StylistStudio({ inventory, currency, onAddOutfitToCart }: StylistStudioProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";

  const looks = useMemo(() => generateOutfitLooks(inventory, 8), [inventory]);
  const [selectedOccasion, setSelectedOccasion] = useState<string>("All");
  const [mannequin, setMannequin] = useState<MannequinStyle>("ethnic");
  const [bgPhoto, setBgPhoto] = useState<HTMLImageElement | null>(null);
  const [layers, setLayers] = useState<BoardLayer[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{
    uid: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const occasions = useMemo(() => {
    const set = new Set<string>(looks.map((l) => l.occasion));
    return ["All", ...Array.from(set)];
  }, [looks]);

  const filteredLooks = useMemo(
    () => (selectedOccasion === "All" ? looks : looks.filter((l) => l.occasion === selectedOccasion)),
    [looks, selectedOccasion]
  );

  const loadLookToBoard = useCallback((look: OutfitLook) => {
    const nextLayers: BoardLayer[] = look.items.map((garment, idx) => {
      const yBase = idx === 0 ? 190 : idx === 1 ? 370 : 250;
      const xBase = idx === 2 ? 360 : 270;
      return {
        uid: `lyr-${garment.id}-${idx}-${Date.now()}`,
        garment,
        size: look.recommendedSizes[garment.id] || getFirstAvailableSize(garment),
        x: xBase,
        y: yBase,
        scale: idx === 2 ? 0.85 : 1,
        rotation: idx === 2 ? 6 : 0,
      };
    });
    setLayers(nextLayers);
    setSelectedLayerId(nextLayers[0]?.uid || null);
  }, []);

  // Preload first outfit onto the canvas board once
  useEffect(() => {
    if (layers.length === 0 && looks.length > 0) {
      loadLookToBoard(looks[0]);
    }
  }, [looks, layers.length, loadLookToBoard]);

  // Cache garment images for instant canvas redraw
  useEffect(() => {
    for (const layer of layers) {
      const url = layer.garment.imageUrl;
      if (url && !imageCacheRef.current.has(url)) {
        const img = new Image();
        img.onload = () => {
          imageCacheRef.current.set(url, img);
          drawBoard();
        };
        img.src = url;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers]);

  const drawMannequin = (ctx: CanvasRenderingContext2D, style: MannequinStyle) => {
    ctx.save();
    ctx.strokeStyle = "rgba(15, 33, 61, 0.22)";
    ctx.fillStyle = "rgba(15, 33, 61, 0.055)";
    ctx.lineWidth = 2;

    // Head
    ctx.beginPath();
    ctx.arc(CANVAS_W / 2, 74, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Neck
    ctx.fillRect(CANVAS_W / 2 - 10, 98, 20, 18);

    // Torso silhouette
    ctx.beginPath();
    if (style === "ethnic") {
      ctx.moveTo(CANVAS_W / 2 - 68, 128);
      ctx.lineTo(CANVAS_W / 2 + 68, 128);
      ctx.lineTo(CANVAS_W / 2 + 82, 270);
      ctx.lineTo(CANVAS_W / 2 + 62, 415);
      ctx.lineTo(CANVAS_W / 2 - 62, 415);
      ctx.lineTo(CANVAS_W / 2 - 82, 270);
    } else if (style === "tailored") {
      ctx.moveTo(CANVAS_W / 2 - 74, 126);
      ctx.lineTo(CANVAS_W / 2 + 74, 126);
      ctx.lineTo(CANVAS_W / 2 + 54, 270);
      ctx.lineTo(CANVAS_W / 2 + 64, 345);
      ctx.lineTo(CANVAS_W / 2 - 64, 345);
      ctx.lineTo(CANVAS_W / 2 - 54, 270);
    } else {
      ctx.moveTo(CANVAS_W / 2 - 62, 128);
      ctx.lineTo(CANVAS_W / 2 + 62, 128);
      ctx.lineTo(CANVAS_W / 2 + 58, 330);
      ctx.lineTo(CANVAS_W / 2 - 58, 330);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Legs
    ctx.beginPath();
    ctx.roundRect(CANVAS_W / 2 - 50, 345, 42, 225, 16);
    ctx.roundRect(CANVAS_W / 2 + 8, 345, 42, 225, 16);
    ctx.fill();
    ctx.stroke();

    // Atelier floor guide lines
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = "rgba(15, 33, 61, 0.12)";
    ctx.beginPath();
    ctx.moveTo(40, 582);
    ctx.lineTo(CANVAS_W - 40, 582);
    ctx.stroke();
    ctx.restore();
  };

  const drawBoard = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clean studio backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, "#f4f7fb");
    grad.addColorStop(1, "#e5ecf4");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle grid dots
    ctx.fillStyle = "rgba(15, 33, 61, 0.06)";
    for (let x = 28; x < CANVAS_W; x += 28) {
      for (let y = 28; y < CANVAS_H; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    if (bgPhoto) {
      const scale = Math.max(CANVAS_W / bgPhoto.naturalWidth, CANVAS_H / bgPhoto.naturalHeight);
      const dw = bgPhoto.naturalWidth * scale;
      const dh = bgPhoto.naturalHeight * scale;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.drawImage(bgPhoto, (CANVAS_W - dw) / 2, (CANVAS_H - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      drawMannequin(ctx, mannequin);
    }

    // Draw garment overlay cards
    for (const layer of layers) {
      const isSelected = layer.uid === selectedLayerId;
      const hex = resolveColorHex(layer.garment.color, layer.garment.colorHex);
      const cardW = 196;
      const cardH = 112;

      ctx.save();
      ctx.translate(layer.x, layer.y);
      ctx.rotate((layer.rotation * Math.PI) / 180);
      ctx.scale(layer.scale, layer.scale);

      // Shadow
      ctx.shadowColor = isSelected ? "rgba(15, 33, 61, 0.25)" : "rgba(15, 33, 61, 0.14)";
      ctx.shadowBlur = isSelected ? 18 : 10;
      ctx.shadowOffsetY = 6;

      // White card body
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.beginPath();
      ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
      ctx.fill();
      ctx.shadowColor = "transparent";

      // Border
      ctx.lineWidth = isSelected ? 2.5 : 1.25;
      ctx.strokeStyle = isSelected ? "#4f46e5" : "rgba(15, 33, 61, 0.14)";
      ctx.stroke();

      // Swatch or real uploaded garment photo on left
      const cached = layer.garment.imageUrl ? imageCacheRef.current.get(layer.garment.imageUrl) : undefined;
      if (cached) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-cardW / 2 + 12, -cardH / 2 + 14, 62, 84, 10);
        ctx.clip();
        ctx.drawImage(cached, -cardW / 2 + 12, -cardH / 2 + 14, 62, 84);
        ctx.restore();
      } else {
        ctx.fillStyle = hex;
        ctx.beginPath();
        ctx.roundRect(-cardW / 2 + 12, -cardH / 2 + 14, 56, 84, 10);
        ctx.fill();
        ctx.strokeStyle = "rgba(15, 33, 61, 0.15)";
        ctx.lineWidth = 1;
        ctx.stroke();
        // Minimal hanger/stitch motif inside swatch
        ctx.strokeStyle =
          hex.toUpperCase() === "#F8FAFC" || hex.toUpperCase() === "#F3EFE4"
            ? "rgba(15, 33, 61, 0.35)"
            : "rgba(255, 255, 255, 0.55)";
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(-cardW / 2 + 22, -cardH / 2 + 56);
        ctx.lineTo(-cardW / 2 + 58, -cardH / 2 + 56);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Text metadata
      ctx.fillStyle = "#0f213d";
      ctx.font = "600 12px 'Inter', 'Plus Jakarta Sans', sans-serif";
      const title =
        layer.garment.name.length > 18
          ? layer.garment.name.slice(0, 17) + "…"
          : layer.garment.name;
      ctx.fillText(title, -cardW / 2 + 80, -cardH / 2 + 32);

      ctx.fillStyle = "#475569";
      ctx.font = "500 10.5px 'Inter', sans-serif";
      ctx.fillText(
        `${layer.garment.color} · ${layer.size}`,
        -cardW / 2 + 80,
        -cardH / 2 + 52
      );

      ctx.fillStyle = "#64748b";
      ctx.font = "500 10px 'Inter', sans-serif";
      ctx.fillText(layer.garment.fabric, -cardW / 2 + 80, -cardH / 2 + 69);

      ctx.fillStyle = "#059669";
      ctx.font = "700 12px 'JetBrains Mono', monospace";
      ctx.fillText(
        formatCurrency(layer.garment.retailPrice, currency),
        -cardW / 2 + 80,
        -cardH / 2 + 92
      );

      ctx.restore();
    }

    // Bottom atelier watermark bar
    ctx.save();
    ctx.fillStyle = "rgba(15, 33, 61, 0.72)";
    ctx.font = "600 11px 'Inter', sans-serif";
    ctx.fillText("AmishGhor IT · Local Lookbook Board", 18, CANVAS_H - 14);
    ctx.restore();
  }, [bgPhoto, mannequin, layers, selectedLayerId, currency]);

  useEffect(() => {
    drawBoard();
  }, [drawBoard]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    // Hit test from top layer backwards
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i];
      const dx = pt.x - l.x;
      const dy = pt.y - l.y;
      if (Math.abs(dx) <= 102 * l.scale && Math.abs(dy) <= 62 * l.scale) {
        setSelectedLayerId(l.uid);
        dragRef.current = { uid: l.uid, offsetX: dx, offsetY: dy };
        e.currentTarget.setPointerCapture(e.pointerId);
        // Bring hit layer to top
        setLayers((prev) => {
          const idx = prev.findIndex((p) => p.uid === l.uid);
          if (idx < 0) return prev;
          const next = [...prev];
          const [picked] = next.splice(idx, 1);
          next.push(picked);
          return next;
        });
        return;
      }
    }
    setSelectedLayerId(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const pt = getCanvasPoint(e);
    const { uid, offsetX, offsetY } = dragRef.current;
    setLayers((prev) =>
      prev.map((l) =>
        l.uid === uid
          ? {
              ...l,
              x: Math.max(50, Math.min(CANVAS_W - 50, pt.x - offsetX)),
              y: Math.max(50, Math.min(CANVAS_H - 50, pt.y - offsetY)),
            }
          : l
      )
    );
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setBgPhoto(img);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleAddSingleItem = (g: GarmentItem) => {
    const size = getFirstAvailableSize(g);
    const layer: BoardLayer = {
      uid: `lyr-${g.id}-${Date.now()}`,
      garment: g,
      size,
      x: 190 + (layers.length % 3) * 70,
      y: 190 + (layers.length % 4) * 65,
      scale: 0.95,
      rotation: (layers.length % 2 === 0 ? -1 : 1) * 3,
    };
    setLayers((prev) => [...prev, layer]);
    setSelectedLayerId(layer.uid);
  };

  const updateSelected = (patch: Partial<Pick<BoardLayer, "scale" | "rotation" | "size">>) => {
    if (!selectedLayerId) return;
    setLayers((prev) => prev.map((l) => (l.uid === selectedLayerId ? { ...l, ...patch } : l)));
  };

  const removeSelected = () => {
    if (!selectedLayerId) return;
    setLayers((prev) => prev.filter((l) => l.uid !== selectedLayerId));
    setSelectedLayerId(null);
  };

  const boardSubtotal = layers.reduce((sum, l) => sum + l.garment.retailPrice, 0);
  const boardDiscountPct = layers.length >= 3 ? 12 : layers.length === 2 ? 8 : 0;
  const boardDiscountAmount = Math.round((boardSubtotal * boardDiscountPct) / 100);
  const boardTotal = Math.max(0, boardSubtotal - boardDiscountAmount);

  const sendBoardToCart = () => {
    if (layers.length === 0) return;
    onAddOutfitToCart({
      id: `outfit-board-${Date.now()}`,
      openPos: true,
      discountAmount: boardDiscountAmount,
      note: `Stylist Studio Bundle (${boardDiscountPct}% off · ${layers.length} pcs)`,
      lines: layers.map((l) => ({
        garmentId: l.garment.id,
        sku: l.garment.sku,
        garmentName: l.garment.name,
        size: l.size,
        quantity: 1,
        unitPrice: l.garment.retailPrice,
        lineTotal: l.garment.retailPrice,
      })),
    });
    setAddedFeedback("board");
    window.setTimeout(() => setAddedFeedback(null), 2200);
  };

  const sendLookToCart = (look: OutfitLook) => {
    onAddOutfitToCart({
      id: `outfit-${look.id}-${Date.now()}`,
      openPos: true,
      discountAmount: look.bundleDiscountAmount,
      note: `Stylist Look: ${look.titleEn} (${look.bundleDiscountPct}% bundle)`,
      lines: look.items.map((g) => ({
        garmentId: g.id,
        sku: g.sku,
        garmentName: g.name,
        size: look.recommendedSizes[g.id] || getFirstAvailableSize(g),
        quantity: 1,
        unitPrice: g.retailPrice,
        lineTotal: g.retailPrice,
      })),
    });
    setAddedFeedback(look.id);
    window.setTimeout(() => setAddedFeedback(null), 2200);
  };

  const exportLookbookPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `amishghor-lookbook-${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const selectedLayer = layers.find((l) => l.uid === selectedLayerId) || null;
  const inStockList = useMemo(
    () => inventory.filter((g) => getGarmentTotalUnits(g) > 0),
    [inventory]
  );

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="apple-surface rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{bn ? "লোকাল স্টাইলিস্ট ও ভিজ্যুয়াল ট্রাই-অন" : "Local Outfit Stylist & Lookbook"}</span>
          </div>
          <h3 className="text-lg font-semibold text-[#0f213d] mt-1">
            {bn ? "ইন-স্টক পোশাকের অটো কম্বো ও ফটো ওভারলে বোর্ড" : "In-Stock Outfit Pairing & Photo Overlay Studio"}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            {bn
              ? "কোনো API ছাড়া সরাসরি স্টকের রঙ, ফেব্রিক ও সিজন অনুযায়ী কম্বো সাজান এবং বান্ডেল দামে POS কার্টে পাঠান।"
              : "Zero-API pairing rules built strictly from live in-stock SKUs. Snap or upload a photo, drag & rotate garments, and send full bundles straight to POS."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0f213d] bg-slate-100 hover:bg-slate-200 border border-[rgba(15,33,61,0.1)] rounded-xl cursor-pointer"
          >
            <Camera className="w-4 h-4 text-indigo-600" />
            <span>{bn ? "ছবি তুলুন / আপলোড" : "Snap / Upload Photo"}</span>
          </button>
          <button
            type="button"
            onClick={exportLookbookPng}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0f213d] bg-white hover:bg-slate-50 border border-[rgba(15,33,61,0.12)] rounded-xl cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{bn ? "PNG সেভ" : "Save PNG"}</span>
          </button>
        </div>
      </div>

      {/* Interactive Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: HTML5 Canvas Lookbook Board */}
        <section className="lg:col-span-6 apple-surface rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span className="text-sm font-semibold text-[#0f213d]">
                {bn ? "ভিজ্যুয়াল ট্রাই-অন বোর্ড" : "Canvas Overlay Board"}
              </span>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: "ethnic", label: bn ? "এথনিক" : "Ethnic" },
                  { id: "tailored", label: bn ? "টেইলর্ড" : "Tailored" },
                  { id: "classic", label: bn ? "ক্লাসিক" : "Classic" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setBgPhoto(null);
                    setMannequin(m.id);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                    !bgPhoto && mannequin === m.id
                      ? "bg-white text-[#0f213d] shadow-xs"
                      : "text-slate-600 hover:text-[#0f213d]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
              {bgPhoto && (
                <button
                  type="button"
                  onClick={() => setBgPhoto(null)}
                  className="px-2 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 rounded-md cursor-pointer"
                >
                  {bn ? "ছবি সরান" : "Clear photo"}
                </button>
              )}
            </div>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-[rgba(15,33,61,0.1)] bg-[#eef3f8] touch-pan-y select-none">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-auto block cursor-grab active:cursor-grabbing"
            />
          </div>

          {/* Layer Transform Controls */}
          {selectedLayer && (
            <div className="p-3 bg-slate-50 border border-[rgba(15,33,61,0.08)] rounded-xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0f213d] truncate">
                    {selectedLayer.garment.name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {bn ? "নির্বাচিত লেয়ার ঘোরান, বড়/ছোট করুন বা সাইজ বদলান" : "Adjust scale, rotation, or size"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={removeSelected}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  aria-label="Remove layer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateSelected({ scale: Math.max(0.6, selectedLayer.scale - 0.1) })}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-white border border-slate-200 rounded-lg cursor-pointer"
                    aria-label="Zoom out"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="flex-1 text-center text-xs font-mono tabular-nums text-slate-700">
                    {Math.round(selectedLayer.scale * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => updateSelected({ scale: Math.min(1.5, selectedLayer.scale + 0.1) })}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-white border border-slate-200 rounded-lg cursor-pointer"
                    aria-label="Zoom in"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateSelected({ rotation: selectedLayer.rotation - 6 })}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-white border border-slate-200 rounded-lg cursor-pointer"
                    aria-label="Rotate left"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <span className="flex-1 text-center text-xs font-mono tabular-nums text-slate-700">
                    {selectedLayer.rotation}°
                  </span>
                  <button
                    type="button"
                    onClick={() => updateSelected({ rotation: selectedLayer.rotation + 6 })}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-white border border-slate-200 rounded-lg cursor-pointer"
                    aria-label="Rotate right"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <select
                  value={selectedLayer.size}
                  onChange={(e) => updateSelected({ size: e.target.value })}
                  className="min-h-[38px] px-2.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                >
                  {Object.entries(selectedLayer.garment.sizes).map(([sz, q]) => (
                    <option key={sz} value={sz} disabled={q <= 0}>
                      {sz} ({q})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Quick Add Single Garment to Board */}
          <div className="flex items-center gap-2">
            <select
              defaultValue=""
              onChange={(e) => {
                const hit = inStockList.find((g) => g.id === e.target.value);
                if (hit) handleAddSingleItem(hit);
                e.target.value = "";
              }}
              className="flex-1 min-h-[42px] px-3 text-xs bg-white border border-slate-200 rounded-xl"
            >
              <option value="">
                {bn ? "+ বোর্ডে অন্য ইন-স্টক পোশাক যোগ করুন..." : "+ Layer another in-stock SKU onto board..."}
              </option>
              {inStockList.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.sku} — {g.name} ({g.color}) · {formatCurrency(g.retailPrice, currency)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setLayers([]);
                setSelectedLayerId(null);
              }}
              className="min-h-[42px] px-3 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer whitespace-nowrap"
            >
              {bn ? "ক্লিয়ার" : "Reset"}
            </button>
          </div>

          {/* Bundle Pricing Bar & CTA */}
          <div className="p-4 rounded-xl bg-[#0f213d] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] text-slate-300">
                {layers.length} {bn ? "পিস বোর্ডে" : "items layered"}
                {boardDiscountPct > 0
                  ? ` · ${boardDiscountPct}% ${bn ? "বান্ডেল ছাড়" : "bundle savings"}`
                  : ""}
              </div>
              <div className="flex items-baseline gap-2 mt-0.5 font-mono tabular-nums">
                <span className="text-xl font-bold">{formatCurrency(boardTotal, currency)}</span>
                {boardDiscountAmount > 0 && (
                  <span className="text-xs text-slate-300 line-through">
                    {formatCurrency(boardSubtotal, currency)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={layers.length === 0}
              onClick={sendBoardToCart}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {addedFeedback === "board" ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{bn ? "POS কার্টে যোগ হয়েছে" : "Added to POS!"}</span>
                </>
              ) : (
                <>
                  <ShoppingCart className="w-4 h-4" />
                  <span>{bn ? "পুরো আউটফিট কার্টে দিন" : "Add Full Outfit to POS Cart"}</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right: Curated Rule-Based Outfits */}
        <section className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h4 className="text-sm font-semibold text-[#0f213d]">
              {bn ? "সাজেস্টেড আউটফিট কম্বো" : "Auto-Curated Outfit Pairings"} ({filteredLooks.length})
            </h4>
            <div className="flex items-center gap-1 overflow-x-auto touch-scroll-x max-w-full">
              {occasions.map((occ) => (
                <button
                  key={occ}
                  type="button"
                  onClick={() => setSelectedOccasion(occ)}
                  className={`px-2.5 py-1.5 text-[11px] font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer border ${
                    selectedOccasion === occ
                      ? "bg-[#0f213d] text-white border-[#0f213d]"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {occ}
                </button>
              ))}
            </div>
          </div>

          {filteredLooks.length === 0 ? (
            <div className="apple-surface rounded-2xl p-8 text-center text-xs text-slate-500">
              {bn
                ? "কম্বো তৈরি করতে অন্তত ২টি ইন-স্টক পণ্য প্রয়োজন।"
                : "Add at least 2 in-stock garments to generate outfit pairings."}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredLooks.map((look) => (
                <article
                  key={look.id}
                  className="apple-surface rounded-2xl p-4 space-y-3 hover:border-[rgba(15,33,61,0.2)] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-md">
                          {bn ? look.occasionBn : look.occasion}
                        </span>
                        <span className="text-[11px] font-mono text-emerald-700 font-semibold tabular-nums">
                          {look.harmonyScore}% {bn ? "ম্যাচ" : "harmony"}
                        </span>
                      </div>
                      <h5 className="text-sm font-semibold text-[#0f213d] mt-1">
                        {bn ? look.titleBn : look.titleEn}
                      </h5>
                      <p className="text-[11.5px] text-slate-600 mt-0.5 leading-relaxed">
                        {bn ? look.rationaleBn : look.rationaleEn}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-sm font-bold text-[#0f213d]">
                        {formatCurrency(look.bundleTotal, currency)}
                      </div>
                      <div className="text-[10.5px] text-emerald-700 font-semibold">
                        -{look.bundleDiscountPct}% ({formatCurrency(look.bundleDiscountAmount, currency)})
                      </div>
                    </div>
                  </div>

                  {/* Garment Swatch Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {look.items.map((g) => (
                      <div
                        key={g.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200/80 rounded-lg text-[11px]"
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                          style={{ backgroundColor: resolveColorHex(g.color, g.colorHex) }}
                        />
                        <span className="font-medium text-slate-800">{g.name}</span>
                        <span className="font-mono text-slate-500">
                          {look.recommendedSizes[g.id]}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => loadLookToBoard(look)}
                      className="min-h-[40px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0f213d] bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 rotate-180" />
                      <span>{bn ? "বোর্ডে সাজান" : "Try on Board"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => sendLookToCart(look)}
                      className="min-h-[40px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0f213d] hover:bg-[#162d50] rounded-xl cursor-pointer"
                    >
                      {addedFeedback === look.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-300" />
                          <span>{bn ? "যোগ হয়েছে" : "Added!"}</span>
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>{bn ? "বান্ডেল কার্টে নিন" : "Add Bundle to Cart"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
