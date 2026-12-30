import { AppearanceSettings, AssistantSettings, ChatMessage, Employee, GarmentItem, PayrollRecord, ShopState, WeatherMode } from "../types";
import { resolveAssetUrl, SEED_SHOP_STATE } from "../data/seed";

export const STORAGE_KEY = "amishghor_shop_state_v2";
const LEGACY_STORAGE_KEY = "loomledger_shop_state_v1";
export const LANG_STORAGE_KEY = "amishghor_lang_v1";
const LEGACY_LANG_KEY = "loomledger_lang_v1";
export const CHAT_HISTORY_KEY = "amishghor_chat_history_v1";
export const ASSISTANT_SETTINGS_KEY = "amishghor_assistant_settings_v1";
export const APPEARANCE_SETTINGS_KEY = "amishghor_lucent_appearance_v1";
export const WEATHER_MODE_KEY = "amishghor_weather_mode_v1";
const APPLIED_PROMOS_KEY = "amishghor_applied_promos_v1";

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  glass: "frost",
  backdrop: "mist",
};

export function loadAppearanceSettings(): AppearanceSettings {
  try {
    const raw = localStorage.getItem(APPEARANCE_SETTINGS_KEY);
    if (!raw) return DEFAULT_APPEARANCE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppearanceSettings>;
    const validGlass = ["frost", "milk", "prism", "ocean"];
    const validBackdrop = ["mist", "ocean", "atelier", "linen"];
    return {
      glass: validGlass.includes(String(parsed.glass))
        ? (parsed.glass as AppearanceSettings["glass"])
        : DEFAULT_APPEARANCE_SETTINGS.glass,
      backdrop: validBackdrop.includes(String(parsed.backdrop))
        ? (parsed.backdrop as AppearanceSettings["backdrop"])
        : DEFAULT_APPEARANCE_SETTINGS.backdrop,
    };
  } catch {
    return DEFAULT_APPEARANCE_SETTINGS;
  }
}

export function saveAppearanceSettings(settings: AppearanceSettings): void {
  try {
    localStorage.setItem(APPEARANCE_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export const DEFAULT_ASSISTANT_SETTINGS: AssistantSettings = {
  enabled: true,
  ollamaEnabled: false,
  ollamaUrl: "http://localhost:11434",
  ollamaModel: "llama3.2",
};

export function loadAssistantSettings(): AssistantSettings {
  try {
    const raw = localStorage.getItem(ASSISTANT_SETTINGS_KEY);
    if (!raw) return DEFAULT_ASSISTANT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AssistantSettings>;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : true,
      ollamaEnabled: typeof parsed.ollamaEnabled === "boolean" ? parsed.ollamaEnabled : false,
      ollamaUrl:
        typeof parsed.ollamaUrl === "string" && parsed.ollamaUrl.trim()
          ? parsed.ollamaUrl.trim().replace(/\/+$/, "")
          : DEFAULT_ASSISTANT_SETTINGS.ollamaUrl,
      ollamaModel:
        typeof parsed.ollamaModel === "string" && parsed.ollamaModel.trim()
          ? parsed.ollamaModel.trim()
          : DEFAULT_ASSISTANT_SETTINGS.ollamaModel,
    };
  } catch {
    return DEFAULT_ASSISTANT_SETTINGS;
  }
}

export function saveAssistantSettings(settings: AssistantSettings): void {
  try {
    localStorage.setItem(ASSISTANT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadChatHistory(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveChatHistory(messages: ChatMessage[]): void {
  try {
    localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(messages.slice(-100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearChatHistoryStorage(): void {
  try {
    localStorage.removeItem(CHAT_HISTORY_KEY);
  } catch {
    // Ignore
  }
}

export function loadLanguage(): "en" | "bn" {
  try {
    const val = localStorage.getItem(LANG_STORAGE_KEY) ?? localStorage.getItem(LEGACY_LANG_KEY);
    return val === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}

export function saveLanguage(lang: "en" | "bn"): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage quota errors
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isValidSizesMap(value: unknown): value is Record<string, number> {
  if (!isRecord(value)) return false;
  return Object.entries(value).every(([k, v]) => k.trim().length > 0 && isFiniteNonNeg(v));
}

export interface BackupValidationResult {
  state: ShopState | null;
  error?: string;
  warnings: string[];
}

export function validateShopStateBackup(raw: string): BackupValidationResult {
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { state: null, error: "File is not valid JSON.", warnings };
  }
  if (!isRecord(parsed)) {
    return { state: null, error: "Backup root must be a JSON object.", warnings };
  }

  const requiredArrays = [
    "employees",
    "inventory",
    "payroll",
    "movements",
    "suppliers",
    "purchaseOrders",
  ] as const;
  for (const key of requiredArrays) {
    if (!Array.isArray(parsed[key])) {
      return { state: null, error: `Missing or invalid "${key}" list.`, warnings };
    }
  }
  if (typeof parsed.shopName !== "string" || typeof parsed.currency !== "string") {
    return { state: null, error: "Missing shop name or currency.", warnings };
  }
  if (typeof parsed.location !== "string" || typeof parsed.currentPeriod !== "string") {
    return { state: null, error: "Missing shop location or period.", warnings };
  }

  const filterRecords = <T>(
    arr: unknown,
    label: string,
    validator: (item: Record<string, unknown>) => boolean
  ): T[] => {
    if (!Array.isArray(arr)) return [];
    const valid: T[] = [];
    let dropped = 0;
    for (const item of arr) {
      if (isRecord(item) && validator(item)) {
        valid.push(item as T);
      } else {
        dropped += 1;
      }
    }
    if (dropped > 0) {
      warnings.push(`Skipped ${dropped} invalid ${label} record(s).`);
    }
    return valid;
  };

  const employees = filterRecords<ShopState["employees"][number]>(
    parsed.employees,
    "employee",
    (e) =>
      isNonEmptyString(e.id) &&
      isNonEmptyString(e.name) &&
      isNonEmptyString(e.code) &&
      isFiniteNonNeg(e.baseRate)
  ).map((emp) =>
    emp.avatarUrl ? { ...emp, avatarUrl: resolveAssetUrl(emp.avatarUrl) } : emp
  );
  const inventory = filterRecords<ShopState["inventory"][number]>(
    parsed.inventory,
    "inventory",
    (g) =>
      isNonEmptyString(g.id) &&
      isNonEmptyString(g.sku) &&
      isNonEmptyString(g.name) &&
      isFiniteNonNeg(g.costPrice) &&
      isFiniteNonNeg(g.retailPrice) &&
      isValidSizesMap(g.sizes)
  ).map((g) =>
    g.imageUrl ? { ...g, imageUrl: resolveAssetUrl(g.imageUrl) } : g
  );
  const payroll = filterRecords<ShopState["payroll"][number]>(
    parsed.payroll,
    "payroll",
    (p) =>
      isNonEmptyString(p.id) &&
      isNonEmptyString(p.employeeId) &&
      isNonEmptyString(p.period) &&
      typeof p.netPay === "number" &&
      Number.isFinite(p.netPay)
  );
  const movements = filterRecords<ShopState["movements"][number]>(
    parsed.movements,
    "movement",
    (m) =>
      isNonEmptyString(m.id) &&
      isNonEmptyString(m.garmentId) &&
      typeof m.delta === "number" &&
      Number.isFinite(m.delta)
  );
  const suppliers = filterRecords<ShopState["suppliers"][number]>(
    parsed.suppliers,
    "supplier",
    (s) => isNonEmptyString(s.id) && isNonEmptyString(s.name)
  );
  const purchaseOrders = filterRecords<ShopState["purchaseOrders"][number]>(
    parsed.purchaseOrders,
    "purchase order",
    (p) =>
      isNonEmptyString(p.id) &&
      isNonEmptyString(p.poNumber) &&
      isFiniteNonNeg(p.quantity)
  );
  const customers = filterRecords<NonNullable<ShopState["customers"]>[number]>(
    parsed.customers,
    "customer",
    (c) => isNonEmptyString(c.id) && isNonEmptyString(c.name) && isNonEmptyString(c.phone)
  );
  const sales = filterRecords<NonNullable<ShopState["sales"]>[number]>(
    parsed.sales,
    "sale",
    (s) =>
      isNonEmptyString(s.id) &&
      isNonEmptyString(s.invoiceNumber) &&
      Array.isArray(s.items) &&
      isFiniteNonNeg(s.total)
  );
  const orders = filterRecords<NonNullable<ShopState["orders"]>[number]>(
    parsed.orders,
    "order",
    (o) =>
      isNonEmptyString(o.id) &&
      isNonEmptyString(o.orderNumber) &&
      Array.isArray(o.items) &&
      isFiniteNonNeg(o.total)
  );
  const expenses = filterRecords<NonNullable<ShopState["expenses"]>[number]>(
    parsed.expenses,
    "expense",
    (e) =>
      isNonEmptyString(e.id) &&
      isNonEmptyString(e.date) &&
      isNonEmptyString(e.description) &&
      isFiniteNonNeg(e.amount)
  );

  // Reject backups where a non-empty core list became entirely invalid
  if ((parsed.employees as unknown[]).length > 0 && employees.length === 0) {
    return { state: null, error: "All employee records were invalid.", warnings };
  }
  if ((parsed.inventory as unknown[]).length > 0 && inventory.length === 0) {
    return { state: null, error: "All inventory records were invalid.", warnings };
  }

  const shopName =
    parsed.shopName === "LoomLedger Atelier" || !parsed.shopName
      ? "AmishGhor IT"
      : parsed.shopName;

  return {
    state: {
      shopName,
      location: parsed.location || SEED_SHOP_STATE.location,
      currency: parsed.currency || SEED_SHOP_STATE.currency,
      currentPeriod: parsed.currentPeriod || SEED_SHOP_STATE.currentPeriod,
      employees,
      payroll,
      inventory,
      movements,
      suppliers,
      purchaseOrders,
      customers,
      sales,
      orders,
      expenses,
    },
    warnings,
  };
}

export function parseShopStateBackup(raw: string): ShopState | null {
  return validateShopStateBackup(raw).state;
}

export function loadShopState(): ShopState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return SEED_SHOP_STATE;
    return parseShopStateBackup(raw) ?? SEED_SHOP_STATE;
  } catch {
    return SEED_SHOP_STATE;
  }
}

export function saveShopState(state: ShopState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function resetShopState(): ShopState {
  saveShopState(SEED_SHOP_STATE);
  return SEED_SHOP_STATE;
}

export function formatCurrency(amount: number, currency = "BDT"): string {
  if (currency === "BDT") {
    const formatted = new Intl.NumberFormat("en-BD", {
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
    return `৳${formatted}`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateTime(
  value: string,
  locale = "en-GB",
  options?: Intl.DateTimeFormatOptions
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...options,
  }).format(date);
}

export function getGarmentTotalUnits(item: GarmentItem): number {
  return Object.values(item.sizes).reduce((sum, qty) => sum + (Number(qty) || 0), 0);
}

export function getZeroStockSizes(item: GarmentItem): string[] {
  return Object.entries(item.sizes)
    .filter(([, qty]) => Number(qty) <= 0)
    .map(([size]) => size);
}

export function isLowStockGarment(item: GarmentItem): boolean {
  return getGarmentTotalUnits(item) <= item.reorderLevel;
}

export function getMarginPercent(costPrice: number, retailPrice: number): number {
  if (retailPrice <= 0) return 0;
  return Number((((retailPrice - costPrice) / retailPrice) * 100).toFixed(1));
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : (plural || `${singular}s`);
}

export interface PoSummaryTotals {
  orderedCount: number;
  partialCount: number;
  receivedCount: number;
  draftCount: number;
  openCount: number;
  orderedValue: number;
  receivedValue: number;
  draftValue: number;
}

export function computePoSummary(purchaseOrders: ShopState["purchaseOrders"]): PoSummaryTotals {
  const ordered = purchaseOrders.filter((p) => p.status === "Ordered");
  const partial = purchaseOrders.filter((p) => p.status === "Partially Received");
  const received = purchaseOrders.filter((p) => p.status === "Received");
  const draft = purchaseOrders.filter((p) => p.status === "Draft");
  const draftValue = draft.reduce((acc, p) => acc + (Number(p.totalCost) || 0), 0);
  const receivedValue = purchaseOrders.reduce(
    (acc, p) => acc + (Number(p.receivedQuantity) || 0) * (Number(p.unitCost) || 0),
    0
  );
  const orderedValue = purchaseOrders.reduce((acc, p) => {
    const remaining = Math.max(0, (Number(p.quantity) || 0) - (Number(p.receivedQuantity) || 0));
    return acc + remaining * (Number(p.unitCost) || 0);
  }, 0);
  return {
    orderedCount: ordered.length + partial.length,
    partialCount: partial.length,
    receivedCount: received.length,
    draftCount: draft.length,
    openCount: ordered.length + partial.length + draft.length,
    orderedValue,
    receivedValue,
    draftValue,
  };
}

export function computePayrollEntry(
  employee: Employee,
  period: string,
  existing?: PayrollRecord
): PayrollRecord {
  const standardDays = 25;
  const hourlyEquivalent =
    employee.payType === "hourly" ? employee.baseRate : employee.baseRate / (standardDays * 8);

  const basePay =
    employee.payType === "hourly"
      ? Number((employee.baseRate * employee.hoursWorkedMonth).toFixed(2))
      : Number(
          (
            employee.baseRate *
            Math.min(1, Math.max(0, employee.daysWorkedMonth / standardDays))
          ).toFixed(2)
        );

  const overtimeHours = existing ? existing.overtimeHours : 0;
  const overtimePay = Number((overtimeHours * hourlyEquivalent * 1.5).toFixed(2));
  const commission = Number(((employee.monthlySales * employee.commissionRate) / 100).toFixed(2));
  const bonus = existing ? existing.bonus : 0;
  const deductions = existing
    ? existing.deductions
    : Number(((basePay + commission) * 0.1).toFixed(2));
  const netPay = Number((basePay + overtimePay + commission + bonus - deductions).toFixed(2));

  return {
    id: existing?.id || `pay-${period.toLowerCase().replace(/\s+/g, "-")}-${employee.id}`,
    employeeId: employee.id,
    employeeName: employee.name,
    role: employee.role,
    department: employee.department,
    period,
    basePay,
    overtimeHours,
    overtimePay,
    commission,
    bonus,
    deductions,
    netPay,
    status: existing?.status || "Draft",
    paidAt: existing?.paidAt,
  };
}

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? "");
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string, mimeType = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const VALID_WEATHER_MODES: WeatherMode[] = [
  "Normal",
  "Cold Wave",
  "Heatwave",
  "Eid Peak",
  "Rainy Slow Day",
];

export function loadWeatherMode(): WeatherMode {
  try {
    const val = localStorage.getItem(WEATHER_MODE_KEY);
    return VALID_WEATHER_MODES.includes(val as WeatherMode) ? (val as WeatherMode) : "Normal";
  } catch {
    return "Normal";
  }
}

export function saveWeatherMode(mode: WeatherMode): void {
  try {
    localStorage.setItem(WEATHER_MODE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}

export interface AppliedPromoRecord {
  garmentId: string;
  discountPct: number;
  label: string;
  appliedAt: string;
}

export function loadAppliedPromos(): Record<string, AppliedPromoRecord> {
  try {
    const raw = localStorage.getItem(APPLIED_PROMOS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return isRecord(parsed) ? (parsed as Record<string, AppliedPromoRecord>) : {};
  } catch {
    return {};
  }
}

export function saveAppliedPromos(promos: Record<string, AppliedPromoRecord>): void {
  try {
    localStorage.setItem(APPLIED_PROMOS_KEY, JSON.stringify(promos));
  } catch {
    // Ignore storage quota errors
  }
}
