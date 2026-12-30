/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from "react";
import {
  Bot,
  Camera,
  DatabaseBackup,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  Receipt,
  RotateCcw,
  Ruler,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  TrendingUp,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  AppearanceSettings,
  AppView,
  AssistantSettings,
  AttendanceStatus,
  CartSeedRequest,
  ChatMessage,
  Customer,
  Employee,
  ExpenseRecord,
  GarmentItem,
  PayrollRecord,
  PayrollStatus,
  ProposedAgentAction,
  PurchaseOrder,
  ShopState,
  StockMovementType,
  Supplier,
  WeatherMode,
} from "./types";
import { HERO_BANNER_IMAGE } from "./data/seed";
import { I18nContext, Language, TRANSLATIONS, useI18n } from "./i18n/translations";
import {
  APPEARANCE_SETTINGS_KEY,
  ASSISTANT_SETTINGS_KEY,
  CHAT_HISTORY_KEY,
  clearChatHistoryStorage,
  computePayrollEntry,
  downloadTextFile,
  formatCurrency,
  getZeroStockSizes,
  isLowStockGarment,
  LANG_STORAGE_KEY,
  loadAppearanceSettings,
  loadAssistantSettings,
  loadChatHistory,
  loadLanguage,
  loadShopState,
  loadWeatherMode,
  resetShopState,
  saveAppearanceSettings,
  saveAssistantSettings,
  saveChatHistory,
  saveLanguage,
  saveShopState,
  saveWeatherMode,
  STORAGE_KEY,
  validateShopStateBackup,
  WEATHER_MODE_KEY,
} from "./utils/storage";
import { buildStandaloneAssistantHtml } from "./utils/exportStandaloneHtml";
import { OllamaConnectionResult, testOllamaConnection } from "./utils/assistantEngine";

import { OverviewView } from "./components/OverviewView";
import { GrowthView } from "./components/GrowthView";
import { AppearanceModal } from "./components/AppearanceModal";
import { EmployeesView } from "./components/EmployeesView";
import { PayrollView } from "./components/PayrollView";
import { InventoryView } from "./components/InventoryView";
import { PhotoStudioView } from "./components/PhotoStudioView";
import { MobileAppView } from "./components/MobileAppView";
import { AgentView } from "./components/AgentView";
import { SalesView } from "./components/SalesView";
import { ExpensesView } from "./components/ExpensesView";
import { CustomersView } from "./components/CustomersView";
import { CommandPalette } from "./components/CommandPalette";
import { RightAgentRail } from "./components/RightAgentRail";

export default function App() {
  const [state, setState] = useState<ShopState>(() => loadShopState());
  const [lang, setLangState] = useState<Language>(() => loadLanguage());
  const [activeView, setActiveView] = useState<AppView>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const [showAddEmployee, setShowAddEmployee] = useState(false);
  const [showAddGarment, setShowAddGarment] = useState(false);
  const [adjustingGarment, setAdjustingGarment] = useState<GarmentItem | null>(null);
  const [showQuickSale, setShowQuickSale] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [rightAgentOpen, setRightAgentOpen] = useState<boolean>(false);
  const [weatherMode, setWeatherMode] = useState<WeatherMode>(() => loadWeatherMode());
  const [pendingCartSeed, setPendingCartSeed] = useState<CartSeedRequest | null>(null);

  const [appearance, setAppearance] = useState<AppearanceSettings>(() =>
    loadAppearanceSettings()
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadChatHistory());
  const [assistantSettings, setAssistantSettings] = useState<AssistantSettings>(() =>
    loadAssistantSettings()
  );
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const t = TRANSLATIONS[lang];

  const setLang = (next: Language) => {
    setLangState(next);
    saveLanguage(next);
    document.documentElement.lang = next;
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    saveAppearanceSettings(appearance);
    document.documentElement.dataset.glass = appearance.glass;
    document.documentElement.dataset.backdrop = appearance.backdrop;
  }, [appearance]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const syncingFromStorageRef = useRef(false);

  useEffect(() => {
    if (syncingFromStorageRef.current) return;
    saveShopState(state);
  }, [state]);

  useEffect(() => {
    if (syncingFromStorageRef.current) return;
    saveChatHistory(messages);
  }, [messages]);

  useEffect(() => {
    if (syncingFromStorageRef.current) return;
    saveAssistantSettings(assistantSettings);
  }, [assistantSettings]);

  useEffect(() => {
    if (syncingFromStorageRef.current) return;
    saveWeatherMode(weatherMode);
  }, [weatherMode]);

  // Cross-tab localStorage synchronization
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.storageArea !== window.localStorage) return;
      syncingFromStorageRef.current = true;
      try {
        if (e.key === STORAGE_KEY) {
          setState(loadShopState());
        } else if (e.key === LANG_STORAGE_KEY) {
          setLangState(loadLanguage());
        } else if (e.key === CHAT_HISTORY_KEY) {
          setMessages(loadChatHistory());
        } else if (e.key === ASSISTANT_SETTINGS_KEY) {
          setAssistantSettings(loadAssistantSettings());
        } else if (e.key === APPEARANCE_SETTINGS_KEY) {
          setAppearance(loadAppearanceSettings());
        } else if (e.key === WEATHER_MODE_KEY) {
          setWeatherMode(loadWeatherMode());
        }
      } finally {
        window.setTimeout(() => {
          syncingFromStorageRef.current = false;
        }, 0);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const handleSendToPos = (seed: CartSeedRequest) => {
    setPendingCartSeed(seed);
    if (seed.openPos) {
      setActiveView("sales");
    }
  };

  const showToast = (text: string) => {
    setToast(text);
    window.setTimeout(() => {
      setToast((curr) => (curr === text ? null : curr));
    }, 3000);
  };

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "overview", label: t.nav.overview, icon: LayoutDashboard },
    { id: "growth", label: t.nav.growth, icon: TrendingUp },
    { id: "employees", label: t.nav.employees, icon: Users },
    { id: "payroll", label: t.nav.payroll, icon: Wallet },
    { id: "inventory", label: t.nav.inventory, icon: Package },
    { id: "photo-studio", label: lang === "bn" ? "ফটো স্টুডিও" : "Photo Studio", icon: Camera },
    { id: "mobile-app", label: lang === "bn" ? "মোবাইল অ্যাপ" : "Mobile App", icon: Smartphone },
    { id: "sales", label: t.nav.sales, icon: ShoppingCart },
    { id: "expenses", label: t.nav.expenses, icon: Receipt },
    { id: "customers", label: t.nav.customers, icon: Ruler },
    ...(assistantSettings.enabled
      ? [{ id: "agent" as AppView, label: t.nav.agent, icon: Bot }]
      : []),
  ];

  // Employee Handlers
  const handleSaveEmployee = (emp: Employee, isNew: boolean): boolean => {
    const normalized: Employee = {
      ...emp,
      code: emp.code.trim(),
      name: emp.name.trim(),
      role: emp.role.trim() || emp.role,
      daysWorkedMonth: Math.max(0, Math.min(31, Math.round(Number(emp.daysWorkedMonth) || 0))),
      hoursWorkedMonth: Math.max(0, Math.min(400, Math.round(Number(emp.hoursWorkedMonth) || 0))),
      monthlySales: Math.max(0, Number(emp.monthlySales) || 0),
      baseRate: Math.max(0, Number(emp.baseRate) || 0),
      commissionRate: Math.max(0, Math.min(100, Number(emp.commissionRate) || 0)),
      leaveBalanceDays: Math.max(0, Math.min(365, Math.round(Number(emp.leaveBalanceDays ?? 0) || 0))),
      leaveTakenDays: Math.max(0, Math.min(365, Math.round(Number(emp.leaveTakenDays ?? 0) || 0))),
      attendanceToday:
        emp.status === "On Leave"
          ? "Leave"
          : emp.status === "Inactive" && (emp.attendanceToday === "Present" || emp.attendanceToday === "Half Day")
            ? "Absent"
            : emp.attendanceToday,
    };

    const duplicateCode = state.employees.some(
      (e) => e.id !== normalized.id && e.code.trim().toLowerCase() === normalized.code.toLowerCase()
    );
    if (duplicateCode) {
      showToast(lang === "bn" ? "কর্মচারী কোড আগে থেকেই আছে" : "Employee code already exists");
      return false;
    }

    setState((prev) => {
      const duplicateCodeInPrev = prev.employees.some(
        (e) => e.id !== normalized.id && e.code.trim().toLowerCase() === normalized.code.toLowerCase()
      );
      if (duplicateCodeInPrev) return prev;
      const duplicateId = isNew && prev.employees.some((e) => e.id === normalized.id);
      const safeEmp = duplicateId ? { ...normalized, id: `emp-${Date.now()}` } : normalized;

      const employees = isNew
        ? [...prev.employees, safeEmp]
        : prev.employees.map((e) => (e.id === safeEmp.id ? safeEmp : e));

      const periodId = `pay-${prev.currentPeriod.toLowerCase().replace(/\s+/g, "-")}-${safeEmp.id}`;
      const existingPay = prev.payroll.find(
        (p) => p.employeeId === safeEmp.id && p.period === prev.currentPeriod
      );
      let payroll = prev.payroll;
      if (isNew) {
        payroll = [...prev.payroll, computePayrollEntry(safeEmp, prev.currentPeriod)];
      } else if (existingPay && existingPay.status !== "Paid") {
        payroll = prev.payroll.map((p) =>
          p.id === existingPay.id ? computePayrollEntry(safeEmp, prev.currentPeriod, p) : p
        );
      } else if (existingPay && existingPay.status === "Paid") {
        // Preserve historical paid amounts/payment status; keep identity fields in sync.
        payroll = prev.payroll.map((p) =>
          p.employeeId === safeEmp.id
            ? { ...p, employeeName: safeEmp.name, role: safeEmp.role, department: safeEmp.department }
            : p
        );
      } else if (!existingPay) {
        payroll = [
          ...prev.payroll,
          { ...computePayrollEntry(safeEmp, prev.currentPeriod), id: periodId },
        ];
      }
      return { ...prev, employees, payroll };
    });
    showToast(isNew ? `${t.toasts.addedEmp}: ${normalized.name}` : `${t.toasts.updatedEmp}: ${normalized.name}`);
    return true;
  };

  const handleDeleteEmployee = (id: string) => {
    const target = state.employees.find((e) => e.id === id);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id !== id),
    }));
    showToast(`${t.toasts.removedEmp}: ${target.name}`);
  };

  const handleUpdateAttendance = (id: string, status: AttendanceStatus) => {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) => {
        if (e.id !== id) return e;
        if (e.status === "Inactive") return { ...e, attendanceToday: "Absent" };
        if (e.status === "On Leave") return { ...e, attendanceToday: "Leave" };
        return { ...e, attendanceToday: status };
      }),
    }));
  };

  const handleMarkAllPresent = () => {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) =>
        e.status === "Active" ? { ...e, attendanceToday: "Present" } : e
      ),
    }));
    showToast(t.toasts.markedPresent);
  };

  const handleUpdateWorkStats = (id: string, days: number, hours: number, sales: number) => {
    const safeDays = Math.max(0, Math.min(31, Math.round(Number(days) || 0)));
    const safeHours = Math.max(0, Math.min(400, Math.round(Number(hours) || 0)));
    const safeSales = Math.max(0, Number(sales) || 0);
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) =>
        e.id === id
          ? { ...e, daysWorkedMonth: safeDays, hoursWorkedMonth: safeHours, monthlySales: safeSales }
          : e
      ),
    }));
  };

  // Payroll Handlers
  const handleRecalculatePeriod = (period: string) => {
    setState((prev) => {
      const updated = [...prev.payroll];
      for (const emp of prev.employees) {
        const idx = updated.findIndex(
          (p) => p.employeeId === emp.id && p.period === period
        );
        if (idx >= 0) {
          if (updated[idx].status !== "Paid") {
            updated[idx] = computePayrollEntry(emp, period, updated[idx]);
          }
        } else {
          updated.push(computePayrollEntry(emp, period));
        }
      }
      return { ...prev, payroll: updated };
    });
    showToast(t.toasts.syncedPayroll);
  };

  const handleUpdatePayrollRecord = (
    id: string,
    updates: Partial<Pick<PayrollRecord, "overtimeHours" | "bonus" | "deductions" | "status">>
  ) => {
    setState((prev) => ({
      ...prev,
      payroll: prev.payroll.map((rec) => {
        if (rec.id !== id) return rec;
        const emp = prev.employees.find((e) => e.id === rec.employeeId);
        const overtimeHours = Math.max(0, Math.min(200,
          updates.overtimeHours !== undefined ? Number(updates.overtimeHours) || 0 : rec.overtimeHours));
        const hourlyEq = emp
          ? emp.payType === "hourly"
            ? emp.baseRate
            : emp.baseRate / 200
          : 20;
        const overtimePay = Number((overtimeHours * hourlyEq * 1.5).toFixed(2));
        const bonus = Math.max(0, updates.bonus !== undefined ? Number(updates.bonus) || 0 : rec.bonus);
        const deductions = Math.max(0, updates.deductions !== undefined ? Number(updates.deductions) || 0 : rec.deductions);
        const status = updates.status || rec.status;
        const netPay = Number(
          Math.max(0, rec.basePay + overtimePay + rec.commission + bonus - deductions).toFixed(2)
        );
        return {
          ...rec,
          overtimeHours,
          overtimePay,
          bonus,
          deductions,
          netPay,
          status,
          paidAt:
            status === "Paid"
              ? rec.paidAt || new Date().toISOString().slice(0, 10)
              : undefined,
        };
      }),
    }));
  };

  const handleBulkPayrollStatus = (period: string, status: PayrollStatus) => {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      payroll: prev.payroll.map((rec) => {
        if (rec.period !== period) return rec;
        if (status === "Approved" && rec.status === "Paid") return rec;
        return {
          ...rec,
          status,
          paidAt: status === "Paid" ? rec.paidAt || today : rec.paidAt,
        };
      }),
    }));
    showToast(t.toasts.markedPayroll);
  };

  // Inventory & PO Handlers
  const handleSaveGarment = (item: GarmentItem, isNew: boolean) => {
    setState((prev) => ({
      ...prev,
      inventory: isNew
        ? [item, ...prev.inventory]
        : prev.inventory.map((g) => (g.id === item.id ? item : g)),
    }));
    showToast(isNew ? `${t.toasts.addedGarment}: ${item.sku}` : `${t.toasts.updatedGarment}: ${item.sku}`);
  };

  const handleDeleteGarment = (id: string) => {
    const target = state.inventory.find((g) => g.id === id);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((g) => g.id !== id),
    }));
    showToast(`${t.toasts.deletedGarment}: ${target.sku}`);
  };

  const handleAdjustStock = (
    garmentId: string,
    size: string,
    delta: number,
    type: StockMovementType,
    note: string
  ) => {
    setState((prev) => {
      const target = prev.inventory.find((g) => g.id === garmentId);
      if (!target) return prev;
      const current = target.sizes[size] ?? 0;
      const nextQty = Math.max(0, current + delta);
      const actualDelta = nextQty - current;

      const inventory = prev.inventory.map((g) =>
        g.id === garmentId
          ? {
              ...g,
              sizes: { ...g.sizes, [size]: nextQty },
              updatedAt: new Date().toISOString(),
            }
          : g
      );

      const movement = {
        id: `mov-${Date.now()}`,
        garmentId,
        sku: target.sku,
        garmentName: target.name,
        size,
        type,
        delta: actualDelta,
        balanceAfter: nextQty,
        note,
        createdAt: new Date().toISOString(),
      };

      return { ...prev, inventory, movements: [movement, ...prev.movements] };
    });
    showToast(type === "Sale" ? t.toasts.saleRecorded : `${t.toasts.stockUpdated} (${size})`);
  };

  const handleCreatePO = (po: Omit<PurchaseOrder, "id" | "poNumber" | "createdAt">) => {
    const num = 120 + state.purchaseOrders.length;
    const newPO: PurchaseOrder = {
      ...po,
      id: `po-${Date.now()}`,
      poNumber: `PO-2026-${num}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      purchaseOrders: [newPO, ...prev.purchaseOrders],
    }));
    showToast(`${t.toasts.poCreated}: ${newPO.poNumber}`);
  };

  const handleReceivePO = (poId: string, qty?: number) => {
    const sourcePo = state.purchaseOrders.find((p) => p.id === poId);
    if (!sourcePo) return;
    if (sourcePo.status === "Received") return;
    const sourceRemaining = Math.max(0, sourcePo.quantity - (sourcePo.receivedQuantity || 0));
    if (sourceRemaining <= 0) {
      // Bad/inconsistent data: normalize status without adding stock.
      setState((prev) => ({
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === poId && p.status !== "Received"
            ? { ...p, status: "Received", receivedQuantity: p.quantity, receivedAt: p.receivedAt || new Date().toISOString() }
            : p
        ),
      }));
      showToast(`${t.toasts.poReceived} (${sourcePo.poNumber})`);
      return;
    }
    const requested = Math.round(Number(qty ?? sourceRemaining));
    if (!Number.isFinite(requested) || requested <= 0) {
      showToast(lang === "bn" ? "গ্রহণের পরিমাণ সঠিক নয়" : "Invalid receive quantity");
      return;
    }
    if (requested > sourceRemaining) {
      showToast(lang === "bn" ? "অবশিষ্ট পরিমাণের বেশি গ্রহণ করা যাবে না" : "Cannot receive more than outstanding quantity");
      return;
    }
    const targetExists = state.inventory.some((g) => g.id === sourcePo.garmentId);
    if (!targetExists) {
      showToast(lang === "bn" ? "PO পণ্যের SKU ইনভেন্টরিতে নেই; গ্রহণ করা হয়নি" : "PO garment SKU not found in inventory; receipt not applied.");
      return;
    }

    setState((prev) => {
      const po = prev.purchaseOrders.find((p) => p.id === poId);
      if (!po || po.status === "Received") return prev;
      const remaining = Math.max(0, po.quantity - (po.receivedQuantity || 0));
      if (remaining <= 0) {
        return {
          ...prev,
          purchaseOrders: prev.purchaseOrders.map((p) =>
            p.id === poId ? { ...p, status: "Received", receivedQuantity: p.quantity, receivedAt: p.receivedAt || new Date().toISOString() } : p
          ),
        };
      }
      if (requested > remaining) return prev;
      const receiveQty = requested;
      const target = prev.inventory.find((g) => g.id === po.garmentId);
      if (!target) return prev; // avoid recording receipt with no stock target
      const current = target.sizes[po.size] ?? 0;
      const nextQty = current + receiveQty;
      const prevReceived = po.receivedQuantity || 0;
      const newReceived = Math.min(po.quantity, prevReceived + receiveQty);
      const fullyReceived = newReceived >= po.quantity;
      const now = new Date().toISOString();
      return {
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === poId
            ? { ...p, status: fullyReceived ? "Received" : "Partially Received", receivedQuantity: newReceived, receivedAt: fullyReceived ? (p.receivedAt || now) : p.receivedAt }
            : p
        ),
        inventory: prev.inventory.map((g) =>
          g.id === po.garmentId
            ? {
                ...g,
                sizes: { ...g.sizes, [po.size]: nextQty },
                updatedAt: now,
              }
            : g
        ),
        movements: [
          {
            id: `mov-${Date.now()}`,
            garmentId: target.id,
            sku: target.sku,
            garmentName: target.name,
            size: po.size,
            type: "Restock",
            delta: receiveQty,
            balanceAfter: nextQty,
            note: `Received ${receiveQty}/${po.quantity} for ${po.poNumber} from ${po.supplierName}`,
            createdAt: now,
          },
          ...prev.movements,
        ],
      };
    });
    showToast(`${t.toasts.poReceived} (${sourcePo.poNumber})`);
  };

  const handleDeletePO = (poId: string) => {
    setState((prev) => ({
      ...prev,
      purchaseOrders: prev.purchaseOrders.filter((p) => p.id !== poId),
    }));
    showToast(t.toasts.poRemoved);
  };

  const handleSaveSupplier = (supplier: Supplier) => {
    setState((prev) => ({
      ...prev,
      suppliers: [supplier, ...prev.suppliers],
    }));
    showToast(lang === "bn" ? `সাপ্লায়ার যুক্ত হয়েছে: ${supplier.name}` : `Added supplier: ${supplier.name}`);
  };

  const handleRecordSale = (saleInput: { customerId?: string; customerName: string; paymentMethod: any; items: any[]; subtotal: number; discountAmount: number; total: number; note?: string; status?: any }): boolean => {
    if (!saleInput.items || saleInput.items.length === 0) return false;
    const now = new Date().toISOString();
    // Deterministic pre-check against latest known state; mutation below also validates against prev.
    const latest = stateRef.current;
    const canSell = saleInput.items.every((line) => {
      const target = latest.inventory.find((g) => g.id === line.garmentId);
      if (!target) return false;
      const requestedQty = Math.max(1, Math.round(Number(line.quantity) || 0));
      return (target.sizes[line.size] ?? 0) >= requestedQty;
    });
    if (!canSell) {
      showToast(lang === "bn" ? "পর্যাপ্ত স্টক নেই, বিক্রি হয়নি" : "Insufficient stock; sale not recorded");
      return false;
    }

    setState((prev) => {
      const invoiceNumber = `INV-${now.slice(0, 10).replace(/-/g, "")}-${String((prev.sales?.length || 0) + 1).padStart(4, "0")}`;
      let inventory = prev.inventory;
      const movements: any[] = [];
      const soldItems: any[] = [];
      // All-or-nothing: do not partially record a multi-item sale.
      const allSatisfied = saleInput.items.every((line) => {
        const target = inventory.find((g) => g.id === line.garmentId);
        if (!target) return false;
        const requestedQty = Math.max(1, Math.round(Number(line.quantity) || 0));
        return (target.sizes[line.size] ?? 0) >= requestedQty;
      });
      if (!allSatisfied) return prev;

      for (const line of saleInput.items) {
        const target = inventory.find((g) => g.id === line.garmentId);
        if (!target) return prev;
        const requestedQty = Math.max(1, Math.round(Number(line.quantity) || 0));
        const current = target.sizes[line.size] ?? 0;
        const soldQty = Math.min(current, requestedQty);
        if (soldQty !== requestedQty || soldQty <= 0) return prev;
        const nextQty = current - soldQty;
        inventory = inventory.map((g) =>
          g.id === line.garmentId
            ? { ...g, sizes: { ...g.sizes, [line.size]: nextQty }, updatedAt: now }
            : g
        );
        const unitPrice = Math.max(0, Number(line.unitPrice) || 0);
        const unitCost = Math.max(0, Number(target.costPrice) || 0);
        soldItems.push({ ...line, quantity: soldQty, unitPrice, unitCost, lineTotal: Number((soldQty * unitPrice).toFixed(2)) });
        movements.push({
          id: `mov-${Date.now()}-${line.sku}-${line.size}-${movements.length}`,
          garmentId: line.garmentId,
          sku: line.sku,
          garmentName: line.garmentName,
          size: line.size,
          type: "Sale",
          delta: -soldQty,
          balanceAfter: nextQty,
          note: `Sale ${invoiceNumber}${saleInput.note ? ` - ${saleInput.note}` : ""}`,
          createdAt: now,
        });
      }
      if (soldItems.length === 0 || soldItems.length !== saleInput.items.length) return prev;
      const subtotal = Number(soldItems.reduce((s, l) => s + l.lineTotal, 0).toFixed(2));
      const discountAmount = Math.max(0, Math.min(subtotal, Number(saleInput.discountAmount) || 0));
      const total = Number((subtotal - discountAmount).toFixed(2));
      const sale = { id: `sale-${Date.now()}`, invoiceNumber, createdAt: now, customerId: saleInput.customerId, customerName: saleInput.customerName, paymentMethod: saleInput.paymentMethod, status: "Completed" as const, items: soldItems, subtotal, discountAmount, total, note: saleInput.note };
      return { ...prev, inventory, movements: [...movements.reverse(), ...prev.movements], sales: [sale, ...(prev.sales || [])] };
    });
    showToast(lang === "bn" ? "বিক্রয় সম্পন্ন হয়েছে" : "Sale recorded");
    return true;
  };

  const handleReturnSale = (saleId: string) => {
    const targetSale = (state.sales || []).find((s) => s.id === saleId);
    if (!targetSale) return;
    if (targetSale.status !== "Completed") {
      showToast(lang === "bn" ? "এই বিক্রয় ইতোমধ্যে রিটার্ন/বাতিল হয়েছে" : "This sale is already returned/cancelled");
      return;
    }
    setState((prev) => {
      const sale = (prev.sales || []).find((s) => s.id === saleId);
      if (!sale || sale.status !== "Completed") return prev;
      const now = new Date().toISOString();
      let inventory = prev.inventory;
      const movements = [...prev.movements];
      for (const line of sale.items) {
        const target = inventory.find((g) => g.id === line.garmentId);
        const qty = Math.max(0, Math.round(Number(line.quantity) || 0));
        if (!target || qty <= 0) continue;
        const current = target.sizes[line.size] ?? 0;
        const nextQty = current + qty;
        inventory = inventory.map((g) => g.id === line.garmentId ? { ...g, sizes: { ...g.sizes, [line.size]: nextQty }, updatedAt: now } : g);
        movements.unshift({ id: `mov-${Date.now()}-ret-${line.sku}-${line.size}-${movements.length}`, garmentId: line.garmentId, sku: line.sku, garmentName: line.garmentName, size: line.size, type: "Return", delta: qty, balanceAfter: nextQty, note: `Return for ${sale.invoiceNumber}`, createdAt: now });
      }
      return { ...prev, inventory, movements, sales: (prev.sales || []).map((s) => s.id === saleId ? { ...s, status: "Returned" as const } : s) };
    });
    showToast(lang === "bn" ? "বিক্রয় রিটার্ন হয়েছে এবং স্টক ফেরত যোগ হয়েছে" : "Sale returned and stock restored");
  };

  const handleSaveCustomer = (input: Omit<Customer, "id" | "createdAt"> & { id?: string }) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const customers = prev.customers || [];
      if (input.id) {
        return {
          ...prev,
          customers: customers.map((c) => (c.id === input.id ? { ...c, ...input } : c)),
        };
      }
      const nextCustomer: Customer = {
        id: `cust-${Date.now()}`,
        createdAt: now,
        name: input.name,
        phone: input.phone,
        email: input.email,
        address: input.address,
        notes: input.notes,
        measurements: input.measurements,
      };
      return { ...prev, customers: [nextCustomer, ...customers] };
    });
    showToast(lang === "bn" ? "গ্রাহক সংরক্ষিত" : "Customer saved");
  };

  const handleDeleteCustomer = (id: string) => {
    const target = (state.customers || []).find((c) => c.id === id);
    setState((prev) => ({
      ...prev,
      customers: (prev.customers || []).filter((c) => c.id !== id),
    }));
    if (target) {
      showToast(
        lang === "bn"
          ? `গ্রাহক মুছে ফেলা হয়েছে: ${target.name}`
          : `Removed customer: ${target.name}`
      );
    }
  };

  const handleSaveExpense = (expense: ExpenseRecord, isNew: boolean) => {
    setState((prev) => {
      const existing = prev.expenses || [];
      const next = isNew
        ? [expense, ...existing]
        : existing.map((e) => (e.id === expense.id ? expense : e));
      return { ...prev, expenses: next };
    });
    showToast(lang === "bn" ? "খরচের হিসাব সংরক্ষিত" : "Expense saved");
  };

  const handleDeleteExpense = (id: string) => {
    setState((prev) => ({
      ...prev,
      expenses: (prev.expenses || []).filter((e) => e.id !== id),
    }));
    showToast(lang === "bn" ? "খরচ মুছে ফেলা হয়েছে" : "Expense deleted");
  };

  const handleSaveOrder = (input: { customerId?: string; customerName: string; channel: "In-Store" | "Online"; status: any; items: any[]; total: number; note?: string }): boolean => {
    if (!input.items || input.items.length === 0) return false;
    const latest = stateRef.current;
    const canReserve = input.items.every((line) => {
      const target = latest.inventory.find((g) => g.id === line.garmentId);
      if (!target) return false;
      const requestedQty = Math.max(1, Math.round(Number(line.quantity) || 0));
      return (target.sizes[line.size] ?? 0) >= requestedQty;
    });
    if (!canReserve) {
      showToast(
        lang === "bn"
          ? "পর্যাপ্ত স্টক নেই; অর্ডার রিজার্ভ হয়নি"
          : "Insufficient stock; order could not be reserved"
      );
      return false;
    }

    const now = new Date().toISOString();
    setState((prev) => {
      const orderNumber = `ORD-${now.slice(0, 10).replace(/-/g, "")}-${String((prev.orders?.length || 0) + 1).padStart(4, "0")}`;
      let inventory = prev.inventory;
      const movements: any[] = [];
      const reservedItems: any[] = [];

      const allOk = input.items.every((line) => {
        const target = inventory.find((g) => g.id === line.garmentId);
        if (!target) return false;
        const requestedQty = Math.max(1, Math.round(Number(line.quantity) || 0));
        return (target.sizes[line.size] ?? 0) >= requestedQty;
      });
      if (!allOk) return prev;

      for (const line of input.items) {
        const target = inventory.find((g) => g.id === line.garmentId);
        if (!target) return prev;
        const qty = Math.max(1, Math.round(Number(line.quantity) || 0));
        const current = target.sizes[line.size] ?? 0;
        const nextQty = current - qty;
        if (nextQty < 0) return prev;
        inventory = inventory.map((g) =>
          g.id === line.garmentId
            ? { ...g, sizes: { ...g.sizes, [line.size]: nextQty }, updatedAt: now }
            : g
        );
        const unitPrice = Math.max(0, Number(line.unitPrice) || 0);
        const unitCost = Math.max(0, Number(target.costPrice) || 0);
        reservedItems.push({ ...line, quantity: qty, unitPrice, unitCost, lineTotal: Number((qty * unitPrice).toFixed(2)) });
        movements.push({
          id: `mov-${Date.now()}-ord-${line.sku}-${line.size}-${movements.length}`,
          garmentId: line.garmentId,
          sku: line.sku,
          garmentName: line.garmentName,
          size: line.size,
          type: "Adjustment" as const,
          delta: -qty,
          balanceAfter: nextQty,
          note: `Reserved for order ${orderNumber}${input.note ? ` - ${input.note}` : ""}`,
          createdAt: now,
        });
      }

      const order = {
        id: `ord-${Date.now()}`,
        orderNumber,
        createdAt: now,
        ...input,
        items: reservedItems,
        stockReserved: true,
      };
      return {
        ...prev,
        inventory,
        movements: [...movements.reverse(), ...prev.movements],
        orders: [order as any, ...(prev.orders || [])],
      };
    });
    showToast(lang === "bn" ? "অর্ডার সংরক্ষিত ও স্টক রিজার্ভ হয়েছে" : "Order saved & stock reserved");
    return true;
  };

  const handleUpdateOrderStatus = (orderId: string, nextStatus: any) => {
    const existing = (stateRef.current.orders || []).find((o) => o.id === orderId);
    if (!existing) return;
    if (existing.status === nextStatus) return;

    // Re-activating a cancelled order requires re-reserving stock
    if (existing.status === "Cancelled" && nextStatus !== "Cancelled" && !existing.stockReserved) {
      const canReReserve = existing.items.every((line) => {
        const target = stateRef.current.inventory.find((g) => g.id === line.garmentId);
        if (!target) return false;
        const qty = Math.max(1, Math.round(Number(line.quantity) || 0));
        return (target.sizes[line.size] ?? 0) >= qty;
      });
      if (!canReReserve) {
        showToast(
          lang === "bn"
            ? "পুনরায় চালুর জন্য পর্যাপ্ত স্টক নেই"
            : "Insufficient stock to reopen cancelled order"
        );
        return;
      }
    }

    const now = new Date().toISOString();
    setState((prev) => {
      const order = (prev.orders || []).find((o) => o.id === orderId);
      if (!order) return prev;
      let inventory = prev.inventory;
      const movements = [...prev.movements];
      let stockReserved = order.stockReserved;

      // Cancelling a reserved order restores stock
      if (nextStatus === "Cancelled" && order.stockReserved) {
        for (const line of order.items) {
          const target = inventory.find((g) => g.id === line.garmentId);
          const qty = Math.max(0, Math.round(Number(line.quantity) || 0));
          if (!target || qty <= 0) continue;
          const nextQty = (target.sizes[line.size] ?? 0) + qty;
          inventory = inventory.map((g) =>
            g.id === line.garmentId
              ? { ...g, sizes: { ...g.sizes, [line.size]: nextQty }, updatedAt: now }
              : g
          );
          movements.unshift({
            id: `mov-${Date.now()}-rel-${line.sku}-${line.size}-${movements.length}`,
            garmentId: line.garmentId,
            sku: line.sku,
            garmentName: line.garmentName,
            size: line.size,
            type: "Return",
            delta: qty,
            balanceAfter: nextQty,
            note: `Released from cancelled order ${order.orderNumber}`,
            createdAt: now,
          });
        }
        stockReserved = false;
      } else if (order.status === "Cancelled" && nextStatus !== "Cancelled" && !order.stockReserved) {
        const allOk = order.items.every((line) => {
          const target = inventory.find((g) => g.id === line.garmentId);
          const qty = Math.max(1, Math.round(Number(line.quantity) || 0));
          return !!target && (target.sizes[line.size] ?? 0) >= qty;
        });
        if (!allOk) return prev;
        for (const line of order.items) {
          const target = inventory.find((g) => g.id === line.garmentId);
          if (!target) continue;
          const qty = Math.max(1, Math.round(Number(line.quantity) || 0));
          const nextQty = (target.sizes[line.size] ?? 0) - qty;
          inventory = inventory.map((g) =>
            g.id === line.garmentId
              ? { ...g, sizes: { ...g.sizes, [line.size]: nextQty }, updatedAt: now }
              : g
          );
          movements.unshift({
            id: `mov-${Date.now()}-reres-${line.sku}-${line.size}-${movements.length}`,
            garmentId: line.garmentId,
            sku: line.sku,
            garmentName: line.garmentName,
            size: line.size,
            type: "Adjustment",
            delta: -qty,
            balanceAfter: nextQty,
            note: `Re-reserved for order ${order.orderNumber}`,
            createdAt: now,
          });
        }
        stockReserved = true;
      }

      return {
        ...prev,
        inventory,
        movements,
        orders: (prev.orders || []).map((o) =>
          o.id === orderId ? { ...o, status: nextStatus, stockReserved } : o
        ),
      };
    });

    if (nextStatus === "Cancelled" && existing.stockReserved) {
      showToast(lang === "bn" ? "অর্ডার বাতিল হয়েছে এবং স্টক ফেরত এসেছে" : "Order cancelled & stock restored");
    } else if (existing.status === "Cancelled" && nextStatus !== "Cancelled") {
      showToast(lang === "bn" ? "অর্ডার পুনরায় চালু ও স্টক রিজার্ভ হয়েছে" : "Order reopened & stock reserved");
    }
  };

  // Assistant Action Execution (Confirmation Required)
  const handleApplyAgentAction = (messageId: string, action: ProposedAgentAction) => {
    if (action.applied || action.dismissed) return;
    const p = action.payload;
    let applied = false;

    if (action.type === "adjust_stock") {
      const delta = Number(p.delta) || 0;
      handleAdjustStock(
        String(p.garmentId || ""),
        String(p.size || "Free"),
        delta,
        delta >= 0 ? "Restock" : "Sale",
        String(p.reason || "Applied via Offline Business Assistant")
      );
      applied = true;
    } else if (action.type === "create_purchase_order") {
      const qty = Math.max(1, Math.round(Number(p.quantity) || 10));
      const unitCost = Math.max(0, Number(p.unitCost) || 0);
      handleCreatePO({
        supplierId: String(p.supplierId || ""),
        supplierName: String(p.supplierName || ""),
        garmentId: String(p.garmentId || ""),
        sku: String(p.sku || ""),
        garmentName: String(p.garmentName || ""),
        size: String(p.size || "Free"),
        quantity: qty,
        unitCost,
        totalCost: Number((qty * unitCost).toFixed(2)),
        status: "Draft",
        notes: String(p.notes || "Drafted by Offline Business Assistant"),
      });
      applied = true;
    } else if (action.type === "apply_payroll_bonus") {
      const empId = String(p.employeeId || "");
      const period = String(p.period || state.currentPeriod);
      const bonusDelta = Number(p.bonusDelta) || 0;
      const deductionDelta = Number(p.deductionDelta) || 0;
      const existing = state.payroll.find(
        (r) => r.employeeId === empId && r.period === period
      );
      if (existing) {
        handleUpdatePayrollRecord(existing.id, {
          bonus: Math.max(0, existing.bonus + bonusDelta),
          deductions: Math.max(0, existing.deductions + deductionDelta),
        });
        showToast(`${t.toasts.markedPayroll}: ${existing.employeeName}`);
        applied = true;
      } else {
        showToast(lang === "bn" ? "বেতন রেকর্ড পাওয়া যায়নি; কোনো পরিবর্তন হয়নি।" : "Payroll record not found; no changes applied.");
      }
    } else if (action.type === "update_attendance") {
      const empId = String(p.employeeId || "");
      const status = (p.status as AttendanceStatus) || "Present";
      if (empId) {
        handleUpdateAttendance(empId, status);
        showToast(`${t.employees.colTodayAtt}: ${String(p.employeeName || "")} (${status})`);
        applied = true;
      } else {
        showToast(lang === "bn" ? "কর্মচারী পাওয়া যায়নি; কোনো পরিবর্তন হয়নি।" : "Employee not found; no changes applied.");
      }
    }

    if (!applied) return;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              proposedActions: m.proposedActions?.map((a) =>
                a.id === action.id ? { ...a, applied: true } : a
              ),
            }
          : m
      )
    );
  };

  const handleDismissAgentAction = (messageId: string, actionId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              proposedActions: m.proposedActions?.map((a) =>
                a.id === actionId ? { ...a, dismissed: true } : a
              ),
            }
          : m
      )
    );
  };

  const handleDownloadStandaloneHtml = () => {
    const html = buildStandaloneAssistantHtml(state, lang, assistantSettings);
    downloadTextFile(
      `amishghor-offline-assistant-${new Date().toISOString().slice(0, 10)}.html`,
      html,
      "text/html;charset=utf-8"
    );
    showToast(t.toasts.exportedHtml);
  };

  // Backup / Export / Reset
  const handleBackupJson = () => {
    downloadTextFile(
      `amishghor-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      "application/json"
    );
    showToast(t.toasts.savedBackup);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = validateShopStateBackup(String(reader.result || ""));
      if (result.state) {
        setState(result.state);
        if (result.warnings.length > 0) {
          showToast(
            lang === "bn"
              ? `${t.toasts.restoredBackup} (${result.warnings.length}টি সতর্কতা: অবৈধ রেকর্ড বাদ)`
              : `${t.toasts.restoredBackup} (${result.warnings[0]})`
          );
        } else {
          showToast(t.toasts.restoredBackup);
        }
      } else {
        showToast(
          result.error
            ? `${t.toasts.invalidBackup}: ${result.error}`
            : t.toasts.invalidBackup
        );
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleConfirmResetDemo = () => {
    const fresh = resetShopState();
    setState(fresh);
    setMessages([]);
    clearChatHistoryStorage();
    setShowResetConfirm(false);
    showToast(t.toasts.resetSample);
  };

  const currentNavLabel = navItems.find((n) => n.id === activeView)?.label || t.nav.overview;

  const lowStockAlertCount = state.inventory.filter(
    (g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0
  ).length;

  const renderPrimaryHeaderAction = () => {
    if (activeView === "employees") {
      return (
        <button
          type="button"
          onClick={() => setShowAddEmployee(true)}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-4 py-2 text-xs font-medium text-white bg-[#0f213d] rounded-xl hover:bg-[#162d50] apple-press whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{t.header.addEmployee}</span>
        </button>
      );
    }
    if (activeView === "inventory") {
      return (
        <button
          type="button"
          onClick={() => setShowAddGarment(true)}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-4 py-2 text-xs font-medium text-white bg-[#0f213d] rounded-xl hover:bg-[#162d50] apple-press whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{t.header.addGarment}</span>
        </button>
      );
    }
    return null;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      <div className="relative min-h-[100dvh] flex text-[#0f213d] overflow-x-clip">
        {/* Ambient Slate-Mist Backdrop */}
        <div
          aria-hidden="true"
          className={`no-print fixed inset-0 -z-10 overflow-hidden pointer-events-none transition-colors duration-500 ${
            appearance.backdrop === "ocean"
              ? "bg-[#e3f1f8]"
              : appearance.backdrop === "linen"
                ? "bg-[#f0ebe3]"
                : appearance.backdrop === "atelier"
                  ? "bg-[#e8edf3]"
                  : "bg-[#eef3f8]"
          }`}
        >
          {appearance.backdrop === "atelier" && (
            <img
              src={HERO_BANNER_IMAGE}
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-20 blur-2xl scale-105 transition-opacity duration-500"
            />
          )}
          <div
            className={`absolute -top-32 -left-24 w-[40rem] h-[40rem] rounded-full blur-3xl transition-colors duration-500 ${
              appearance.backdrop === "ocean"
                ? "bg-cyan-300/25"
                : appearance.backdrop === "linen"
                  ? "bg-amber-200/30"
                  : appearance.backdrop === "atelier"
                    ? "bg-slate-300/25"
                    : "bg-sky-200/30"
            }`}
          />
          <div
            className={`absolute top-1/3 -right-28 w-[36rem] h-[36rem] rounded-full blur-3xl transition-colors duration-500 ${
              appearance.backdrop === "ocean"
                ? "bg-teal-200/25"
                : appearance.backdrop === "linen"
                  ? "bg-rose-200/20"
                  : appearance.backdrop === "atelier"
                    ? "bg-indigo-200/20"
                    : "bg-indigo-200/20"
            }`}
          />
        </div>

        {/* Mobile Sidebar Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-900/35 lg:hidden no-print animate-backdrop-fade"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Hidden backup file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleImportJson}
          className="hidden"
        />

        {/* Left Sidebar (260px on PC Desktop, slide-over drawer on Mobile/Tablet) */}
        <aside
          className={`no-print fixed inset-y-0 left-0 z-50 w-[260px] lucent-sidebar flex flex-col transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:h-[100dvh] lg:w-[260px] lg:shrink-0 lg:translate-x-0 ${
            mobileMenuOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          <div className="h-16 px-4 border-b border-[rgba(15,33,61,0.08)] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveView("overview");
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer apple-press min-h-[44px]"
            >
              <svg
                width="34"
                height="34"
                viewBox="0 0 36 36"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect width="36" height="36" rx="10" fill="#0f213d" />
                <path
                  d="M11.5 25.5L18 9.5L24.5 25.5"
                  stroke="#FFFFFF"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M13.5 20.5H22.5"
                  stroke="#059669"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeDasharray="2.5 2.5"
                />
              </svg>
              <div className="min-w-0">
                <div className="text-[15px] font-bold tracking-tight text-[#0f213d] leading-tight">
                  {t.brandName}
                </div>
                <div className="text-[10.5px] font-medium text-slate-500 leading-tight">
                  {lang === "bn" ? "গার্মেন্টস অপারেশনস" : "Garment Operations"}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label={t.sidebar.closeNav}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-[#0f213d] rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1 overflow-y-auto flex-1 touch-scroll-y safe-pb" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 min-h-[44px] py-2.5 text-sm font-medium rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer apple-press ${
                    active
                      ? "bg-[#0f213d] text-white shadow-sm"
                      : "text-slate-700 hover:bg-slate-100 hover:text-[#0f213d]"
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? "text-emerald-300" : "text-slate-500"}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-3.5 border-t border-[rgba(15,33,61,0.08)] bg-slate-50/60 shrink-0 hidden lg:block">
            <div className="text-[11px] font-semibold text-[#0f213d] truncate">{state.location.split(",")[0]}</div>
            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">{state.currentPeriod}</div>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="no-print sticky top-0 z-30 min-h-[60px] py-2 px-3 sm:px-6 lucent-topbar flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={t.sidebar.openNav}
                className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center text-slate-600 hover:text-[#0f213d] hover:bg-slate-100 rounded-xl cursor-pointer shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-semibold text-[#0f213d] truncate leading-tight">
                  {currentNavLabel}
                </h1>
                <p className="text-[11px] text-slate-500 truncate leading-tight hidden sm:block">
                  {state.location} · <span className="tabular-nums">{state.currentPeriod}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                aria-label={lang === "bn" ? "দ্রুত অনুসন্ধান" : "Quick search"}
                className="inline-flex items-center justify-center gap-2 min-w-[40px] min-h-[40px] sm:min-w-0 px-2 sm:px-3 py-1.5 text-xs text-slate-600 bg-slate-100/80 hover:bg-slate-200/70 border border-[rgba(15,33,61,0.08)] rounded-xl transition-colors apple-press cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500" />
                <span className="hidden md:inline text-slate-600">
                  {lang === "bn" ? "খুঁজুন" : "Quick search"}
                </span>
                <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-500">
                  ⌘K
                </kbd>
              </button>

              {/* Segmented EN / বাংলা Toggle */}
              <label
                className="relative inline-grid grid-cols-2 items-center p-0.5 bg-slate-200/75 rounded-xl border border-[rgba(15,33,61,0.06)] cursor-pointer select-none shrink-0 min-h-[40px]"
                title={lang === "bn" ? "Switch to English" : "বাংলা ভাষায় পরিবর্তন করুন"}
              >
                <input
                  type="checkbox"
                  checked={lang === "bn"}
                  onChange={(e) => setLang(e.target.checked ? "bn" : "en")}
                  aria-label="বাংলা"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1 bottom-1 left-0.5 w-[calc(50%-2px)] bg-white rounded-[9px] shadow-xs transition-transform duration-200 ease-out ${
                    lang === "bn" ? "translate-x-full" : "translate-x-0"
                  }`}
                />
                <span
                  className={`relative z-10 px-2 sm:px-2.5 py-1 text-[11px] font-semibold text-center transition-colors ${
                    lang === "en" ? "text-[#0f213d]" : "text-slate-500"
                  }`}
                >
                  EN
                </span>
                <span
                  className={`relative z-10 px-2 sm:px-2.5 py-1 text-[11px] font-semibold text-center transition-colors ${
                    lang === "bn" ? "text-[#0f213d]" : "text-slate-500"
                  }`}
                >
                  বাংলা
                </span>
              </label>

              <button
                type="button"
                onClick={() => setShowSettings(true)}
                aria-label={t.sidebar.shopSettings}
                title={t.sidebar.shopSettings}
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] text-slate-600 hover:text-[#0f213d] bg-slate-100/80 hover:bg-slate-200/70 border border-[rgba(15,33,61,0.08)] rounded-xl transition-colors apple-press cursor-pointer shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              {renderPrimaryHeaderAction()}
            </div>
          </header>

          <main className="flex-1 p-3 sm:p-6 pb-28 lg:pb-24 max-w-[1440px] w-full mx-auto space-y-4 sm:space-y-5 min-w-0">
            <div key={activeView} className="animate-view-enter">
              {activeView === "overview" && (
                <OverviewView
                  state={state}
                  assistantEnabled={assistantSettings.enabled}
                  onNavigate={setActiveView}
                  onOpenQuickSale={() => setShowQuickSale(true)}
                  onQuickRestock={(item) => {
                    setAdjustingGarment(item);
                    setActiveView("inventory");
                  }}
                />
              )}

              {activeView === "growth" && (
                <GrowthView
                  state={state}
                  glass={appearance.glass}
                  onNavigate={setActiveView}
                  onOpenAppearance={() => setShowAppearance(true)}
                  weather={weatherMode}
                  onChangeWeather={setWeatherMode}
                  onApplyToPos={(seed, label, pct) => {
                    handleSendToPos(seed);
                    showToast(
                      lang === "bn"
                        ? `POS-এ পাঠানো হয়েছে: ${label}${pct > 0 ? ` (-${pct}%)` : ""}`
                        : `Applied to POS: ${label}${pct > 0 ? ` (-${pct}%)` : ""}`
                    );
                  }}
                />
              )}

              {activeView === "employees" && (
                <EmployeesView
                  employees={state.employees}
                  currency={state.currency}
                  showAddModal={showAddEmployee}
                  onCloseAddModal={() => setShowAddEmployee(false)}
                  onOpenAddModal={() => setShowAddEmployee(true)}
                  onSaveEmployee={handleSaveEmployee}
                  onDeleteEmployee={handleDeleteEmployee}
                  onUpdateAttendance={handleUpdateAttendance}
                  onMarkAllPresent={handleMarkAllPresent}
                  onUpdateWorkStats={handleUpdateWorkStats}
                />
              )}

              {activeView === "payroll" && (
                <PayrollView
                  shopName={state.shopName}
                  location={state.location}
                  currency={state.currency}
                  currentPeriod={state.currentPeriod}
                  employees={state.employees}
                  payroll={state.payroll}
                  onChangePeriod={(period) =>
                    setState((prev) => ({ ...prev, currentPeriod: period }))
                  }
                  onRecalculatePeriod={handleRecalculatePeriod}
                  onUpdateRecord={handleUpdatePayrollRecord}
                  onBulkStatus={handleBulkPayrollStatus}
                />
              )}

              {activeView === "inventory" && (
                <InventoryView
                  shopName={state.shopName}
                  currency={state.currency}
                  inventory={state.inventory}
                  movements={state.movements}
                  suppliers={state.suppliers}
                  purchaseOrders={state.purchaseOrders}
                  showAddModal={showAddGarment}
                  adjustingTarget={adjustingGarment}
                  onOpenAddModal={() => setShowAddGarment(true)}
                  onCloseAddModal={() => setShowAddGarment(false)}
                  onSetAdjustingTarget={setAdjustingGarment}
                  onSaveGarment={handleSaveGarment}
                  onDeleteGarment={handleDeleteGarment}
                  onAdjustStock={handleAdjustStock}
                  onCreatePO={handleCreatePO}
                  onReceivePO={handleReceivePO}
                  onDeletePO={handleDeletePO}
                  onSaveSupplier={handleSaveSupplier}
                  fullState={state}
                  weather={weatherMode}
                  onChangeWeather={setWeatherMode}
                  onApplyToPos={(seed, label, pct) => {
                    handleSendToPos(seed);
                    showToast(
                      lang === "bn"
                        ? `POS-এ পাঠানো হয়েছে: ${label}${pct > 0 ? ` (-${pct}%)` : ""}`
                        : `Applied to POS: ${label}${pct > 0 ? ` (-${pct}%)` : ""}`
                    );
                  }}
                />
              )}

              {activeView === "photo-studio" && (
                <PhotoStudioView
                  currency={state.currency}
                  inventory={state.inventory}
                  suppliers={state.suppliers}
                  onSaveGarment={handleSaveGarment}
                  onNavigateInventory={() => setActiveView("inventory")}
                  onAddOutfitToCart={(seed) => {
                    handleSendToPos(seed);
                    showToast(
                      lang === "bn"
                        ? "পুরো আউটফিট POS কার্টে যোগ হয়েছে"
                        : "Full outfit bundle added to POS cart"
                    );
                  }}
                />
              )}

              {activeView === "sales" && (
                <SalesView
                  shopName={state.shopName}
                  location={state.location}
                  currency={state.currency}
                  inventory={state.inventory}
                  customers={state.customers || []}
                  sales={state.sales || []}
                  orders={state.orders || []}
                  onRecordSale={handleRecordSale}
                  onReturnSale={handleReturnSale}
                  onSaveCustomer={handleSaveCustomer}
                  onSaveOrder={handleSaveOrder}
                  onUpdateOrderStatus={handleUpdateOrderStatus}
                  fullState={state}
                  pendingCartSeed={pendingCartSeed}
                  onClearCartSeed={() => setPendingCartSeed(null)}
                  onUpdateAttendance={(empId, status) => {
                    handleUpdateAttendance(empId, status);
                    showToast(lang === "bn" ? "হাজিরা আপডেট হয়েছে" : "Attendance updated");
                  }}
                  onToast={showToast}
                />
              )}

              {activeView === "expenses" && (
                <ExpensesView
                  currency={state.currency}
                  currentPeriod={state.currentPeriod}
                  sales={state.sales || []}
                  inventory={state.inventory}
                  payroll={state.payroll}
                  expenses={state.expenses || []}
                  onSaveExpense={handleSaveExpense}
                  onDeleteExpense={handleDeleteExpense}
                />
              )}

              {activeView === "customers" && (
                <CustomersView
                  shopName={state.shopName}
                  currency={state.currency}
                  customers={state.customers || []}
                  sales={state.sales || []}
                  orders={state.orders || []}
                  inventory={state.inventory}
                  onSaveCustomer={handleSaveCustomer}
                  onDeleteCustomer={handleDeleteCustomer}
                  onSendToPos={(seed) => {
                    handleSendToPos(seed);
                    showToast(lang === "bn" ? "POS কার্টে যোগ হয়েছে" : "Sent pick to POS cart");
                  }}
                />
              )}

              {activeView === "agent" && (
                <AgentView
                  state={state}
                  messages={messages}
                  assistantSettings={assistantSettings}
                  onUpdateAssistantSettings={(next) => {
                    setAssistantSettings(next);
                    showToast(t.toasts.savedSettings);
                  }}
                  onAddMessage={(msg) => setMessages((prev) => [...prev, msg])}
                  onApplyAction={handleApplyAgentAction}
                  onDismissAction={handleDismissAgentAction}
                  onClearChat={() => {
                    setMessages([]);
                    clearChatHistoryStorage();
                  }}
                  onDownloadStandaloneHtml={handleDownloadStandaloneHtml}
                />
              )}
              {activeView === "mobile-app" && <MobileAppView />}
            </div>
          </main>
        </div>

        {/* Mobile Bottom Tab Bar (Thumb-friendly navigation for Android/iOS) */}
        <nav
          aria-label={lang === "bn" ? "মোবাইল নেভিগেশন" : "Mobile navigation"}
          className="no-print lg:hidden fixed inset-x-0 bottom-0 z-30 lucent-topbar border-t border-[rgba(15,33,61,0.1)] border-b-0 safe-pb"
        >
          <div className="grid grid-cols-5 h-[60px] px-1">
            {(
              [
                { id: "overview", label: lang === "bn" ? "সারাংশ" : "Home", icon: LayoutDashboard },
                { id: "sales", label: lang === "bn" ? "POS" : "POS", icon: ShoppingCart },
                { id: "inventory", label: lang === "bn" ? "মজুদ" : "Stock", icon: Package },
                { id: "photo-studio", label: lang === "bn" ? "স্টুডিও" : "Studio", icon: Camera },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveView(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer apple-press ${
                    active ? "text-[#0f213d] font-semibold" : "text-slate-500"
                  }`}
                >
                  <span
                    className={`flex items-center justify-center w-9 h-6 rounded-full transition-colors ${
                      active ? "bg-[#0f213d] text-white" : ""
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] leading-tight truncate max-w-full">{tab.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={lang === "bn" ? "আরও মেনু" : "More menu"}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-xl transition-colors cursor-pointer apple-press ${
                mobileMenuOpen ||
                !["overview", "sales", "inventory", "photo-studio"].includes(activeView)
                  ? "text-[#0f213d] font-semibold"
                  : "text-slate-500"
              }`}
            >
              <span
                className={`flex items-center justify-center w-9 h-6 rounded-full transition-colors ${
                  !["overview", "sales", "inventory", "photo-studio"].includes(activeView)
                    ? "bg-[#0f213d] text-white"
                    : ""
                }`}
              >
                <Menu className="w-4 h-4" />
              </span>
              <span className="text-[10px] leading-tight">{lang === "bn" ? "আরও" : "More"}</span>
            </button>
          </div>
        </nav>

        {/* Floating AI Store Agent FAB (Bottom-Right Corner, elevated above mobile tab bar) */}
        {assistantSettings.enabled && activeView !== "agent" && !rightAgentOpen && (
          <button
            type="button"
            onClick={() => setRightAgentOpen(true)}
            aria-label={lang === "bn" ? "AI এজেন্ট খুলুন" : "Open AI Agent"}
            className="no-print fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 lg:right-5 z-40 inline-flex items-center justify-center gap-1.5 min-w-[46px] min-h-[46px] sm:min-w-0 sm:min-h-[42px] px-3 sm:px-3.5 rounded-full bg-[#0f213d] hover:bg-[#162d50] text-white shadow-lg shadow-[#0f213d]/25 border border-white/10 transition-all duration-150 apple-press cursor-pointer"
          >
            <span className="relative flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-indigo-300" />
              {lowStockAlertCount > 0 && (
                <span
                  aria-label={`${lowStockAlertCount} stock alerts`}
                  className="absolute -top-2 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums ring-2 ring-[#0f213d]"
                >
                  {lowStockAlertCount}
                </span>
              )}
            </span>
            <span className="hidden sm:inline text-xs font-semibold tracking-tight whitespace-nowrap">
              {lang === "bn" ? "AI এজেন্ট" : "AI Agent"}
            </span>
          </button>
        )}

        {/* Floating Slide-Over AI Store Agent Drawer */}
        {assistantSettings.enabled && activeView !== "agent" && (
          <RightAgentRail
            open={rightAgentOpen}
            activeView={activeView}
            state={state}
            messages={messages}
            assistantSettings={assistantSettings}
            onClose={() => setRightAgentOpen(false)}
            onExpandFull={() => {
              setRightAgentOpen(false);
              setActiveView("agent");
            }}
            onAddMessage={(msg) => setMessages((prev) => [...prev, msg])}
            onApplyAction={handleApplyAgentAction}
            onDismissAction={handleDismissAgentAction}
            onClearChat={() => {
              setMessages([]);
              clearChatHistoryStorage();
            }}
            onCartSeed={(seed) => {
              handleSendToPos(seed);
              setRightAgentOpen(false);
            }}
            onUpdateAttendance={(empId, status) => {
              handleUpdateAttendance(empId, status);
              showToast(lang === "bn" ? "হাজিরা আপডেট হয়েছে" : "Attendance updated");
            }}
            onToast={showToast}
          />
        )}

        {/* Apple Spotlight-style Command Palette */}
        <CommandPalette
          open={commandPaletteOpen}
          state={state}
          assistantEnabled={assistantSettings.enabled}
          onClose={() => setCommandPaletteOpen(false)}
          onNavigate={setActiveView}
          onToggleLanguage={setLang}
          onOpenQuickSale={() => setShowQuickSale(true)}
          onOpenAddEmployee={() => setShowAddEmployee(true)}
          onOpenAddGarment={() => setShowAddGarment(true)}
          onExportBackup={handleBackupJson}
          onOpenAppearance={() => setShowAppearance(true)}
        />

        {/* Lucent Glass & Backdrop Appearance Modal */}
        <AppearanceModal
          open={showAppearance}
          appearance={appearance}
          onChange={setAppearance}
          onClose={() => setShowAppearance(false)}
        />

        {/* Quick Floor Sale Modal */}
        {showQuickSale && (
          <QuickSaleModal
            inventory={state.inventory}
            currency={state.currency}
            onClose={() => setShowQuickSale(false)}
            onSubmit={(garmentId, size, qty, note) => {
              handleAdjustStock(garmentId, size, -qty, "Sale", note);
              setShowQuickSale(false);
            }}
          />
        )}

        {/* Shop Settings Modal */}
        {showSettings && (
          <ShopSettingsModal
            state={state}
            assistantSettings={assistantSettings}
            onClose={() => setShowSettings(false)}
            onOpenAppearance={() => {
              setShowSettings(false);
              setShowAppearance(true);
            }}
            onBackupJson={handleBackupJson}
            onImportJson={() => fileInputRef.current?.click()}
            onResetSample={() => {
              setShowSettings(false);
              setShowResetConfirm(true);
            }}
            onSave={(updates, nextAssistant) => {
              setState((prev) => ({ ...prev, ...updates }));
              setAssistantSettings(nextAssistant);
              if (!nextAssistant.enabled && activeView === "agent") {
                setActiveView("overview");
              }
              setShowSettings(false);
              showToast(t.toasts.savedSettings);
            }}
          />
        )}

        {/* Safe Reset Confirmation Modal */}
        {showResetConfirm && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
            <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4 animate-modal-enter">
              <h3 className="text-base font-semibold text-slate-900">
                {t.settings.resetConfirmTitle}
              </h3>
              <p className="text-sm text-slate-600">{t.settings.resetConfirmBody}</p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  {t.employees.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmResetDemo}
                  className="px-4 py-2 text-xs font-medium text-white bg-red-700 rounded-xl hover:bg-red-800 cursor-pointer"
                >
                  {t.settings.resetConfirmBtn}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Subtle Transient Toast (positioned cleanly above FAB & mobile tab bar) */}
        {toast && (
          <div
            role="status"
            className="no-print fixed bottom-[calc(8.75rem+env(safe-area-inset-bottom))] lg:bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 lg:right-5 z-50 px-4 py-2.5 text-xs font-medium text-white bg-[#0f213d] rounded-xl shadow-lg animate-toast-enter max-w-[calc(100vw-2rem)]"
          >
            {toast}
          </div>
        )}
      </div>
    </I18nContext.Provider>
  );
}

function QuickSaleModal({
  inventory,
  currency,
  onClose,
  onSubmit,
}: {
  inventory: GarmentItem[];
  currency: string;
  onClose: () => void;
  onSubmit: (garmentId: string, size: string, qty: number, note: string) => void;
}) {
  const { t } = useI18n();
  const [garmentId, setGarmentId] = useState(inventory[0]?.id || "");
  const garment = inventory.find((g) => g.id === garmentId) || inventory[0];
  const [size, setSize] = useState(Object.keys(garment?.sizes || { Free: 0 })[0] || "Free");
  const [qty, setQty] = useState("1");
  const [note, setNote] = useState("");

  const handleGarmentChange = (id: string) => {
    setGarmentId(id);
    const next = inventory.find((g) => g.id === id);
    if (next) {
      setSize(Object.keys(next.sizes)[0] || "Free");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!garment) return;
    const count = Math.max(1, Math.round(Number(qty) || 1));
    onSubmit(garment.id, size, count, note.trim() || "Counter floor sale");
  };

  const avail = garment?.sizes[size] ?? 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl animate-modal-enter">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {t.inventory.quickSaleTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{t.inventory.quickSaleSub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.payroll.close}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.inventory.garmentSkuLabel}
            </label>
            <select
              value={garmentId}
              onChange={(e) => handleGarmentChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f213d]"
            >
              {inventory.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.sku} — {g.name} ({formatCurrency(g.retailPrice, currency)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.sizeLabel}
              </label>
              <select
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f213d]"
              >
                {Object.keys(garment?.sizes || { Free: 0 }).map((s) => (
                  <option key={s} value={s}>
                    {s} ({garment?.sizes[s] ?? 0})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.quantityLabel}
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, avail)}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f213d]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.inventory.noteLabel}
            </label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.inventory.notePlaceholder}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f213d]"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t.employees.cancel}
            </button>
            <button
              type="submit"
              disabled={avail <= 0}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0f213d] rounded-lg hover:bg-[#162d50] disabled:opacity-50 cursor-pointer"
            >
              {t.inventory.confirmSale}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ShopSettingsModal({
  state,
  assistantSettings,
  onClose,
  onOpenAppearance,
  onBackupJson,
  onImportJson,
  onResetSample,
  onSave,
}: {
  state: ShopState;
  assistantSettings: AssistantSettings;
  onClose: () => void;
  onOpenAppearance: () => void;
  onBackupJson: () => void;
  onImportJson: () => void;
  onResetSample: () => void;
  onSave: (updates: Partial<ShopState>, nextAssistant: AssistantSettings) => void;
}) {
  const { lang, t } = useI18n();
  const [shopName, setShopName] = useState(state.shopName);
  const [location, setLocation] = useState(state.location);
  const [currency, setCurrency] = useState(state.currency);
  const [currentPeriod, setCurrentPeriod] = useState(state.currentPeriod);

  const [enabled, setEnabled] = useState(assistantSettings.enabled);
  const [ollamaEnabled, setOllamaEnabled] = useState(assistantSettings.ollamaEnabled);
  const [ollamaUrl, setOllamaUrl] = useState(assistantSettings.ollamaUrl);
  const [ollamaModel, setOllamaModel] = useState(assistantSettings.ollamaModel);
  const [testingOllama, setTestingOllama] = useState(false);
  const [ollamaResult, setOllamaResult] = useState<OllamaConnectionResult | null>(null);

  const handleTest = async () => {
    setTestingOllama(true);
    setOllamaResult(null);
    const res = await testOllamaConnection(ollamaUrl);
    setOllamaResult(res);
    setTestingOllama(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(
      {
        shopName: shopName.trim() || state.shopName,
        location: location.trim() || state.location,
        currency,
        currentPeriod: currentPeriod.trim() || state.currentPeriod,
      },
      {
        enabled,
        ollamaEnabled,
        ollamaUrl: ollamaUrl.trim().replace(/\/+$/, "") || "http://localhost:11434",
        ollamaModel: ollamaModel.trim() || "llama3.2",
      }
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto shadow-2xl animate-modal-enter">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">{t.settings.title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.payroll.close}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.settings.shopName}
            </label>
            <input
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f213d]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.settings.location}
            </label>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f213d]"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.settings.currency}
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f213d]"
              >
                <option value="BDT">BDT (৳)</option>
                <option value="USD">USD ($)</option>
                <option value="INR">INR (₹)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.settings.period}
              </label>
              <input
                value={currentPeriod}
                onChange={(e) => setCurrentPeriod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f213d]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <h4 className="text-xs font-semibold text-slate-800">
              {t.settings.assistantSectionTitle}
            </h4>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#0f213d] rounded cursor-pointer"
              />
              <span>{t.settings.assistantEnabled}</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={ollamaEnabled}
                onChange={(e) => setOllamaEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#0f213d] rounded cursor-pointer"
              />
              <span>{t.settings.ollamaEnabled}</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.settings.ollamaUrl}
                </label>
                <input
                  value={ollamaUrl}
                  onChange={(e) => setOllamaUrl(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f213d]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.settings.ollamaModel}
                </label>
                <input
                  value={ollamaModel}
                  onChange={(e) => setOllamaModel(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f213d]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={testingOllama}
                onClick={() => void handleTest()}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer disabled:opacity-60"
              >
                {testingOllama ? t.settings.testingConnection : t.settings.testConnection}
              </button>
              {ollamaResult && (
                <span
                  className={`text-xs font-medium ${
                    ollamaResult.ok ? "text-emerald-700" : "text-amber-700"
                  }`}
                >
                  {ollamaResult.ok
                    ? `${t.settings.ollamaConnected}: ${
                        ollamaResult.models.slice(0, 3).join(", ") || "0 models"
                      }`
                    : ollamaResult.error || t.settings.ollamaFailed}
                </span>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-800">
              {t.sidebar.backupHeading} &amp; {lang === "bn" ? "থিম" : "Theme"}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={onOpenAppearance}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0f213d]" />
                <span>{lang === "bn" ? "গ্লাস থিম" : "Theme"}</span>
              </button>
              <button
                type="button"
                onClick={onBackupJson}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
              >
                <DatabaseBackup className="w-3.5 h-3.5" />
                <span>{t.sidebar.save}</span>
              </button>
              <button
                type="button"
                onClick={onImportJson}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t.sidebar.load}</span>
              </button>
              <button
                type="button"
                onClick={onResetSample}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === "bn" ? "রিসেট" : "Reset"}</span>
              </button>
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t.employees.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#0f213d] rounded-lg hover:bg-[#162d50] cursor-pointer"
            >
              {t.settings.saveSettings}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
