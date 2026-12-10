"use client";

import type { ReactNode } from "react";
import {
  CalendarClock,
  Droplet,
  Home,
  Receipt,
  ShieldCheck,
  Wallet,
  Wifi,
  Zap,
} from "lucide-react";
import {
  BILL_CATEGORY_LABELS,
  formatBillDate,
  formatPeso,
  getBillDisplayStatus,
  PAYMENT_METHOD_LABELS,
  sortBillsByDueDateDesc,
  type BillDisplayStatus,
  type BillRecord,
} from "@/lib/bills";
import type { BillCategory } from "@/lib/validations/bill";

interface BillListProps {
  bills: readonly BillRecord[];
  emptyTitle?: string;
  emptyDescription?: string;
  renderActions?: (
    bill: BillRecord,
    displayStatus: BillDisplayStatus,
  ) => ReactNode;
  now?: Date;
}

const STATUS_CHIP_CONFIG: Record<
  BillDisplayStatus,
  { label: string; className: string }
> = {
  paid: {
    label: "Paid",
    className: "border-transparent bg-good-bg text-good",
  },
  unpaid: {
    label: "Unpaid",
    className: "border-transparent bg-warn-bg text-warn",
  },
  overdue: {
    label: "Overdue",
    className: "border-transparent bg-error-bg text-error-text",
  },
  void: {
    label: "Void",
    className: "border-divider bg-subtle text-muted-foreground",
  },
};

function CategoryIcon({ category }: { category: BillCategory }) {
  switch (category) {
    case "rent":
      return (
        <Home
          className="size-4 text-purple-600 dark:text-purple-400"
          aria-hidden="true"
        />
      );
    case "electricity":
      return (
        <Zap
          className="size-4 text-amber-600 dark:text-amber-400"
          aria-hidden="true"
        />
      );
    case "water":
      return (
        <Droplet
          className="size-4 text-blue-600 dark:text-blue-400"
          aria-hidden="true"
        />
      );
    case "internet":
      return (
        <Wifi
          className="size-4 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
      );
    case "deposit":
      return (
        <ShieldCheck
          className="size-4 text-indigo-600 dark:text-indigo-400"
          aria-hidden="true"
        />
      );
    case "advance":
      return (
        <Wallet
          className="size-4 text-teal-600 dark:text-teal-400"
          aria-hidden="true"
        />
      );
    default:
      return (
        <Receipt className="text-muted-foreground size-4" aria-hidden="true" />
      );
  }
}

/**
 * Shared itemized bill list used by both the landlord's TenantBillsSheet (#384)
 * and the renter's RenterBillsSheet (#385).
 */
export function BillList({
  bills,
  emptyTitle = "No bills yet",
  emptyDescription = "Bills added for this booking will appear here.",
  renderActions,
  now,
}: BillListProps) {
  const sortedBills = sortBillsByDueDateDesc(bills);

  if (sortedBills.length === 0) {
    return (
      <div className="border-divider bg-subtle/40 grid justify-items-center gap-1.5 rounded-xl border border-dashed px-4 py-8 text-center">
        <Receipt className="text-muted-foreground size-6" aria-hidden="true" />
        <p className="text-foreground text-sm font-bold">{emptyTitle}</p>
        <p className="text-muted-foreground max-w-xs text-xs">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-2.5">
      {sortedBills.map((bill) => {
        const displayStatus = getBillDisplayStatus(bill, now);
        const chip = STATUS_CHIP_CONFIG[displayStatus];
        const isVoid = displayStatus === "void";
        const actions = renderActions?.(bill, displayStatus);

        return (
          <li
            key={bill.id}
            className={`border-divider bg-surface rounded-xl border p-3.5 transition-opacity ${
              isVoid ? "opacity-60" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <div className="bg-subtle mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg">
                  <CategoryIcon category={bill.category} />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p
                      className={`text-foreground truncate text-sm font-bold ${
                        isVoid ? "line-through" : ""
                      }`}
                    >
                      {bill.label}
                    </p>
                    <span className="bg-subtle text-muted-foreground rounded-md px-1.5 py-0.5 text-[11px] font-medium">
                      {BILL_CATEGORY_LABELS[bill.category]}
                    </span>
                  </div>

                  <p className="text-muted-foreground flex items-center gap-1 text-xs">
                    <CalendarClock
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Due {formatBillDate(bill.dueDate)}</span>
                  </p>

                  {bill.note && (
                    <p className="text-muted-foreground text-xs break-words">
                      {bill.note}
                    </p>
                  )}

                  {bill.status === "paid" && bill.paymentMethod && (
                    <p className="text-good text-xs font-medium">
                      Paid via {PAYMENT_METHOD_LABELS[bill.paymentMethod]}
                      {bill.paymentReference
                        ? ` (${bill.paymentReference})`
                        : ""}
                      {bill.paidAt ? ` · ${formatBillDate(bill.paidAt)}` : ""}
                    </p>
                  )}
                </div>
              </div>

              <div className="shrink-0 space-y-1 text-right">
                <p
                  className={`text-foreground text-sm font-extrabold tabular-nums ${
                    isVoid ? "line-through" : ""
                  }`}
                >
                  {formatPeso(bill.amount)}
                </p>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-bold ${chip.className}`}
                >
                  {chip.label}
                </span>
              </div>
            </div>

            {actions && (
              <div className="border-divider mt-3 flex flex-wrap items-center justify-end gap-2 border-t pt-2.5">
                {actions}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
