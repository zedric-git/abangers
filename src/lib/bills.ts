import type {
  BillCategory,
  BillStatus,
  PaymentMethod,
} from "@/lib/validations/bill";

export interface BillRecord {
  id: string;
  bookingId: string;
  category: BillCategory;
  label: string;
  amount: number;
  dueDate: string;
  note: string | null;
  status: BillStatus;
  paidAt: string | null;
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BillDisplayStatus = "paid" | "unpaid" | "overdue" | "void";

export interface BillSummary {
  outstanding: number;
  overdue: number;
  paidThisMonth: number;
  overdueCount: number;
  unpaidCount: number;
}

export const BILL_CATEGORY_LABELS: Record<BillCategory, string> = {
  rent: "Rent",
  electricity: "Electricity",
  water: "Water",
  internet: "Internet",
  deposit: "Deposit",
  advance: "Advance",
  other: "Other",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  gcash: "GCash",
  bank_transfer: "Bank Transfer",
  other: "Other",
};

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Formats a Date as YYYY-MM-DD on the Philippine clock (`Asia/Manila`). */
export function toManilaDateString(date: Date): string {
  return new Date(date.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Formats a Date as YYYY-MM on the Philippine clock (`Asia/Manila`). */
export function toManilaMonthKey(date: Date): string {
  return toManilaDateString(date).slice(0, 7);
}

/**
 * Returns true when an `unpaid` bill's `dueDate` is strictly before today on
 * the Philippine clock (`Asia/Manila`), matching 0029's definition.
 */
export function isBillOverdue(
  bill: Pick<BillRecord, "status" | "dueDate">,
  now: Date = new Date(),
): boolean {
  if (bill.status !== "unpaid" || Number.isNaN(now.getTime())) return false;
  return bill.dueDate < toManilaDateString(now);
}

/** Derives the UI status chip for a bill (`paid`, `unpaid`, `overdue`, or `void`). */
export function getBillDisplayStatus(
  bill: Pick<BillRecord, "status" | "dueDate">,
  now: Date = new Date(),
): BillDisplayStatus {
  if (bill.status === "void") return "void";
  if (bill.status === "paid") return "paid";
  return isBillOverdue(bill, now) ? "overdue" : "unpaid";
}

/**
 * Returns true when a `paid` bill's `paidAt` timestamp falls in the current
 * calendar month on the Philippine clock (`Asia/Manila`).
 */
export function isBillPaidThisMonth(
  bill: Pick<BillRecord, "status" | "paidAt">,
  now: Date = new Date(),
): boolean {
  if (bill.status !== "paid" || !bill.paidAt || Number.isNaN(now.getTime())) {
    return false;
  }
  const paidDate = new Date(bill.paidAt);
  if (Number.isNaN(paidDate.getTime())) return false;
  return toManilaMonthKey(paidDate) === toManilaMonthKey(now);
}

/** Sorts bills newest `dueDate` first (tie-breaking by newest `createdAt`). */
export function sortBillsByDueDateDesc<
  T extends Pick<BillRecord, "dueDate" | "createdAt">,
>(bills: readonly T[]): T[] {
  return [...bills].sort((a, b) => {
    if (a.dueDate !== b.dueDate) {
      return a.dueDate > b.dueDate ? -1 : 1;
    }
    if (a.createdAt !== b.createdAt) {
      return a.createdAt > b.createdAt ? -1 : 1;
    }
    return 0;
  });
}

function roundPeso(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes Outstanding, Overdue, Paid this month, and unpaid/overdue counts.
 * Void bills are excluded from every total (#384, #385).
 */
export function summarizeBills(
  bills: readonly Pick<
    BillRecord,
    "status" | "amount" | "dueDate" | "paidAt"
  >[],
  now: Date = new Date(),
): BillSummary {
  let outstanding = 0;
  let overdue = 0;
  let paidThisMonth = 0;
  let overdueCount = 0;
  let unpaidCount = 0;

  for (const bill of bills) {
    if (bill.status === "void") continue;

    if (bill.status === "unpaid") {
      unpaidCount += 1;
      outstanding += bill.amount;
      if (isBillOverdue(bill, now)) {
        overdue += bill.amount;
        overdueCount += 1;
      }
      continue;
    }

    if (isBillPaidThisMonth(bill, now)) {
      paidThisMonth += bill.amount;
    }
  }

  return {
    outstanding: roundPeso(outstanding),
    overdue: roundPeso(overdue),
    paidThisMonth: roundPeso(paidThisMonth),
    overdueCount,
    unpaidCount,
  };
}

/** Formats a peso amount with up to 2 decimal places when fractional centavos exist. */
export function formatPeso(amount: number): string {
  const hasCentavos = Math.round(amount * 100) % 100 !== 0;
  return `₱${amount.toLocaleString("en-PH", {
    minimumFractionDigits: hasCentavos ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/** Formats a YYYY-MM-DD date string or ISO timestamp for display in Philippine time. */
export function formatBillDate(dateInput: string): string {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
    ? new Date(`${dateInput}T00:00:00+08:00`)
    : new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return dateInput;
  return parsed.toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
