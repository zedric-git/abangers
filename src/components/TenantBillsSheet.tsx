"use client";

import { useState } from "react";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { BillList } from "@/components/BillList";
import {
  BILL_CATEGORY_LABELS,
  formatPeso,
  PAYMENT_METHOD_LABELS,
  summarizeBills,
  toManilaDateString,
  type BillRecord,
} from "@/lib/bills";
import {
  BILL_CATEGORIES,
  billSchema,
  markBillPaidSchema,
  PAYMENT_METHODS,
  type BillCategory,
  type BillInput,
  type MarkBillPaidInput,
  type PaymentMethod,
} from "@/lib/validations/bill";

export type BillMutationResult = { ok: true } | { ok: false; error: string };

interface TenantBillsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  renterName: string;
  listingTitle: string;
  canAddBills: boolean;
  bills: readonly BillRecord[];
  isLoading?: boolean;
  onAddBill: (
    input: BillInput & { bookingId: string },
  ) => Promise<BillMutationResult>;
  onEditBill: (
    input: BillInput & { billId: string },
  ) => Promise<BillMutationResult>;
  onMarkPaid: (input: MarkBillPaidInput) => Promise<BillMutationResult>;
  onUndoBill: (billId: string) => Promise<BillMutationResult>;
  onVoidBill: (billId: string) => Promise<BillMutationResult>;
}

const DEFAULT_BILL_LABELS: Record<BillCategory, string> = {
  rent: "Monthly Rent",
  electricity: "Electricity (Sub-meter)",
  water: "Water Utility",
  internet: "Internet Share",
  deposit: "Security Deposit",
  advance: "Advance Rent",
  other: "Other Charge",
};

const secondaryBtn =
  "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:opacity-50";

const primaryBtn =
  "border-brand bg-brand text-on-brand hover:bg-brand-hover focus-visible:outline-ring inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:opacity-50";

const dangerBtn =
  "border-divider bg-danger-bg text-danger hover:opacity-90 focus-visible:outline-ring inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Landlord slide-over panel for viewing and managing a booking's bills (#384).
 */
export function TenantBillsSheet({
  open,
  onOpenChange,
  bookingId,
  renterName,
  listingTitle,
  canAddBills,
  bills,
  isLoading = false,
  onAddBill,
  onEditBill,
  onMarkPaid,
  onUndoBill,
  onVoidBill,
}: TenantBillsSheetProps) {
  const summary = summarizeBills(bills);

  // Shared Add / Edit dialog state
  const [formOpen, setFormOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<BillRecord | null>(null);
  const [category, setCategory] = useState<BillCategory>("electricity");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(() => toManilaDateString(new Date()));
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);

  // Mark as paid dialog state
  const [payingBill, setPayingBill] = useState<BillRecord | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("gcash");
  const [paymentReference, setPaymentReference] = useState("");
  const [payError, setPayError] = useState<string | null>(null);
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);

  // Undo / Void confirmation state
  const [confirmKind, setConfirmKind] = useState<"undo" | "void" | null>(null);
  const [confirmBill, setConfirmBill] = useState<BillRecord | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [isSubmittingConfirm, setIsSubmittingConfirm] = useState(false);

  const openAddDialog = () => {
    setEditingBill(null);
    setCategory("electricity");
    setLabel(DEFAULT_BILL_LABELS.electricity);
    setAmount("");
    setDueDate(toManilaDateString(new Date()));
    setNote("");
    setFormError(null);
    setFormOpen(true);
  };

  const openEditDialog = (bill: BillRecord) => {
    setEditingBill(bill);
    setCategory(bill.category);
    setLabel(bill.label);
    setAmount(String(bill.amount));
    setDueDate(bill.dueDate);
    setNote(bill.note ?? "");
    setFormError(null);
    setFormOpen(true);
  };

  const handleCategoryChange = (nextCategory: BillCategory) => {
    const prevDefault = DEFAULT_BILL_LABELS[category];
    setCategory(nextCategory);
    if (!editingBill && (label.trim() === "" || label === prevDefault)) {
      setLabel(DEFAULT_BILL_LABELS[nextCategory]);
    }
  };

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingForm) return;

    const parsed = billSchema.safeParse({
      category,
      label,
      amount,
      dueDate,
      note,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check bill details.");
      return;
    }

    setIsSubmittingForm(true);
    setFormError(null);
    try {
      const result = editingBill
        ? await onEditBill({ ...parsed.data, billId: editingBill.id })
        : await onAddBill({ ...parsed.data, bookingId });

      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      setFormOpen(false);
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const openPayDialog = (bill: BillRecord) => {
    setPayingBill(bill);
    setPaymentMethod("gcash");
    setPaymentReference("");
    setPayError(null);
  };

  const handleMarkPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBill || isSubmittingPay) return;

    const parsed = markBillPaidSchema.safeParse({
      billId: payingBill.id,
      paymentMethod,
      paymentReference,
    });
    if (!parsed.success) {
      setPayError(parsed.error.issues[0]?.message ?? "Check payment details.");
      return;
    }

    setIsSubmittingPay(true);
    setPayError(null);
    try {
      const result = await onMarkPaid(parsed.data);
      if (!result.ok) {
        setPayError(result.error);
        return;
      }
      setPayingBill(null);
    } finally {
      setIsSubmittingPay(false);
    }
  };

  const openConfirm = (kind: "undo" | "void", bill: BillRecord) => {
    setConfirmKind(kind);
    setConfirmBill(bill);
    setConfirmError(null);
  };

  const handleConfirmAction = async () => {
    if (!confirmKind || !confirmBill || isSubmittingConfirm) return;
    setIsSubmittingConfirm(true);
    setConfirmError(null);
    try {
      const result =
        confirmKind === "undo"
          ? await onUndoBill(confirmBill.id)
          : await onVoidBill(confirmBill.id);
      if (!result.ok) {
        setConfirmError(result.error);
        return;
      }
      setConfirmKind(null);
      setConfirmBill(null);
    } finally {
      setIsSubmittingConfirm(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="surface-elevated bg-surface border-divider flex w-full flex-col gap-0 p-0 sm:max-w-lg"
        >
          <SheetHeader className="border-divider bg-subtle/40 border-b px-5 py-4 pr-12">
            <SheetTitle className="text-foreground text-base font-extrabold">
              {renterName}&apos;s Bills
            </SheetTitle>
            <SheetDescription className="text-muted-foreground text-xs">
              {listingTitle}
            </SheetDescription>

            {/* Totals Summary Strip */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="surface-depth border-divider bg-surface rounded-xl border p-2.5">
                <span className="text-muted-foreground block text-xs font-medium">
                  Outstanding
                </span>
                <span className="text-foreground text-sm font-extrabold tabular-nums">
                  {formatPeso(summary.outstanding)}
                </span>
              </div>
              <div className="surface-depth rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 dark:border-rose-900/60 dark:bg-rose-950/40">
                <span className="block text-xs font-medium text-rose-700 dark:text-rose-300">
                  Overdue
                </span>
                <span className="text-sm font-extrabold text-rose-700 tabular-nums dark:text-rose-300">
                  {formatPeso(summary.overdue)}
                </span>
              </div>
              <div className="surface-depth border-divider bg-surface rounded-xl border p-2.5">
                <span className="text-muted-foreground block text-xs font-medium">
                  Paid this month
                </span>
                <span className="text-sm font-extrabold text-emerald-700 tabular-nums dark:text-emerald-300">
                  {formatPeso(summary.paidThisMonth)}
                </span>
              </div>
            </div>
          </SheetHeader>

          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground text-xs font-bold tracking-wider uppercase">
                Itemized Bills
              </span>
              {canAddBills ? (
                <button
                  type="button"
                  onClick={openAddDialog}
                  className={primaryBtn}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>Add bill</span>
                </button>
              ) : (
                <span className="text-muted-foreground text-xs">
                  Stay ended — existing bills can still be settled
                </span>
              )}
            </div>

            {isLoading ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-xs">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>Loading bills…</span>
              </div>
            ) : (
              <BillList
                bills={bills}
                renderActions={(bill) => {
                  if (bill.status === "unpaid") {
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditDialog(bill)}
                          className={secondaryBtn}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openPayDialog(bill)}
                          className={primaryBtn}
                        >
                          <CheckCircle2
                            className="size-3.5"
                            aria-hidden="true"
                          />
                          <span>Mark as paid</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openConfirm("void", bill)}
                          className={dangerBtn}
                        >
                          <Ban className="size-3.5" aria-hidden="true" />
                          <span>Void</span>
                        </button>
                      </>
                    );
                  }
                  if (bill.status === "paid") {
                    return (
                      <button
                        type="button"
                        onClick={() => openConfirm("undo", bill)}
                        className={secondaryBtn}
                      >
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        <span>Undo paid</span>
                      </button>
                    );
                  }
                  return null;
                }}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Shared Add / Edit Bill Dialog */}
      <Dialog
        open={formOpen}
        onOpenChange={(next) => {
          if (!isSubmittingForm) setFormOpen(next);
        }}
      >
        <DialogContent className="bg-surface border-divider rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground text-base font-extrabold">
              {editingBill ? "Edit bill" : "Add bill"}
            </DialogTitle>
            <DialogDescription className="text-muted-foreground text-xs">
              {editingBill
                ? `Update details for ${renterName}.`
                : `Add a new bill for ${renterName}.`}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveBill} className="space-y-3 text-xs">
            {formError && (
              <div
                role="alert"
                className="bg-danger-bg text-danger flex items-start gap-2 rounded-xl p-3 text-xs font-medium"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="bill-category"
                className="text-foreground block font-bold"
              >
                Category
              </label>
              <Select
                value={category}
                onValueChange={(val) =>
                  handleCategoryChange(val as BillCategory)
                }
              >
                <SelectTrigger
                  id="bill-category"
                  className="border-divider bg-surface h-10 w-full rounded-xl text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BILL_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {BILL_CATEGORY_LABELS[cat]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="bill-label"
                className="text-foreground block font-bold"
              >
                Label
              </label>
              <input
                id="bill-label"
                type="text"
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Rent – December"
                className="border-divider bg-surface text-foreground h-10 w-full rounded-xl border px-3 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="bill-amount"
                  className="text-foreground block font-bold"
                >
                  Amount (₱)
                </label>
                <input
                  id="bill-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="1000000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="border-divider bg-surface text-foreground h-10 w-full rounded-xl border px-3 text-xs font-bold focus:ring-2 focus:ring-purple-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="bill-due-date"
                  className="text-foreground block font-bold"
                >
                  Due date
                </label>
                <input
                  id="bill-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="border-divider bg-surface text-foreground h-10 w-full rounded-xl border px-3 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="bill-note"
                className="text-foreground block font-bold"
              >
                Note (optional)
              </label>
              <input
                id="bill-note"
                type="text"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. 71 kWh @ ₱12/kWh"
                className="border-divider bg-surface text-foreground h-10 w-full rounded-xl border px-3 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
            </div>

            <DialogFooter className="pt-2">
              <button
                type="button"
                disabled={isSubmittingForm}
                onClick={() => setFormOpen(false)}
                className={secondaryBtn}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingForm}
                className={primaryBtn}
              >
                {isSubmittingForm && (
                  <Loader2
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>{editingBill ? "Save changes" : "Add bill"}</span>
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Mark as Paid Dialog */}
      <Dialog
        open={payingBill !== null}
        onOpenChange={(next) => {
          if (!next && !isSubmittingPay) setPayingBill(null);
        }}
      >
        <DialogContent className="bg-surface border-divider rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground text-base font-extrabold">
              Mark as paid
            </DialogTitle>
            <DialogDescription className="text-muted-foreground text-xs">
              {payingBill
                ? `${payingBill.label} (${formatPeso(payingBill.amount)})`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleMarkPaid} className="space-y-3 text-xs">
            {payError && (
              <div
                role="alert"
                className="bg-danger-bg text-danger flex items-start gap-2 rounded-xl p-3 text-xs font-medium"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{payError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="pay-method"
                className="text-foreground block font-bold"
              >
                Payment method
              </label>
              <Select
                value={paymentMethod}
                onValueChange={(val) => setPaymentMethod(val as PaymentMethod)}
              >
                <SelectTrigger
                  id="pay-method"
                  className="border-divider bg-surface h-10 w-full rounded-xl text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((method) => (
                    <SelectItem key={method} value={method}>
                      {PAYMENT_METHOD_LABELS[method]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="pay-reference"
                className="text-foreground block font-bold"
              >
                Reference number (optional)
              </label>
              <input
                id="pay-reference"
                type="text"
                maxLength={60}
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="e.g. GCash Ref #9028144"
                className="border-divider bg-surface text-foreground h-10 w-full rounded-xl border px-3 text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
            </div>

            <DialogFooter className="pt-2">
              <button
                type="button"
                disabled={isSubmittingPay}
                onClick={() => setPayingBill(null)}
                className={secondaryBtn}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingPay}
                className={primaryBtn}
              >
                {isSubmittingPay && (
                  <Loader2
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>Confirm paid</span>
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Undo / Void Confirmation AlertDialog */}
      <AlertDialog
        open={confirmKind !== null && confirmBill !== null}
        onOpenChange={(next) => {
          if (!next && !isSubmittingConfirm) {
            setConfirmKind(null);
            setConfirmBill(null);
            setConfirmError(null);
          }
        }}
      >
        <AlertDialogContent className="bg-surface border-divider rounded-2xl sm:max-w-md">
          <AlertDialogTitle className="text-foreground text-base font-extrabold">
            {confirmKind === "undo" ? "Undo paid mark?" : "Void this bill?"}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground text-xs">
            {confirmKind === "undo" && confirmBill
              ? `Move "${confirmBill.label}" (${formatPeso(confirmBill.amount)}) back to unpaid and clear its recorded payment details?`
              : confirmBill
                ? `Mark "${confirmBill.label}" (${formatPeso(confirmBill.amount)}) as void? Voided bills stay in the list for record-keeping and cannot be reopened.`
                : ""}
          </AlertDialogDescription>

          {confirmError && (
            <div
              role="alert"
              className="bg-danger-bg text-danger flex items-start gap-2 rounded-xl p-3 text-xs font-medium"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{confirmError}</span>
            </div>
          )}

          <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialogCancel
              disabled={isSubmittingConfirm}
              className={secondaryBtn}
            >
              Cancel
            </AlertDialogCancel>
            <button
              type="button"
              disabled={isSubmittingConfirm}
              onClick={handleConfirmAction}
              className={confirmKind === "void" ? dangerBtn : primaryBtn}
            >
              {isSubmittingConfirm && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>{confirmKind === "undo" ? "Undo paid" : "Void bill"}</span>
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
