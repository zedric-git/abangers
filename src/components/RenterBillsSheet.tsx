"use client";

import Link from "next/link";
import { Info, MessageSquare, X } from "lucide-react";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { BillList } from "@/components/BillList";
import {
  formatPeso,
  summarizeBills,
  sumPaidBills,
  type BillRecord,
} from "@/lib/bills";

interface RenterBillsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listingId: string | null;
  listingTitle: string;
  bookingStatusLabel: string;
  bills: readonly BillRecord[];
}

/**
 * Read-only slide-over panel showing a renter's bills for a booking (#385).
 */
export function RenterBillsSheet({
  open,
  onOpenChange,
  listingId,
  listingTitle,
  bookingStatusLabel,
  bills,
}: RenterBillsSheetProps) {
  const summary = summarizeBills(bills);
  const totalPaid = sumPaidBills(bills);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="surface-elevated bg-surface border-divider flex w-full flex-col gap-0 p-0 sm:max-w-lg"
      >
        <SheetHeader className="border-divider bg-subtle/40 border-b px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <SheetTitle className="text-foreground text-base font-extrabold">
                Bills &amp; Payments
              </SheetTitle>
              <SheetDescription className="text-muted-foreground text-xs">
                {listingTitle} · {bookingStatusLabel}
              </SheetDescription>
            </div>
            <SheetClose
              aria-label="Close bills panel"
              className="text-muted-foreground hover:bg-subtle hover:text-foreground focus-visible:outline-ring -mt-1 -mr-1 inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors focus-visible:outline-2 pointer-coarse:size-11"
            >
              <X className="size-4" aria-hidden="true" />
            </SheetClose>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="surface-depth border-divider bg-surface rounded-xl border p-2.5">
              <span className="text-muted-foreground block text-xs font-medium">
                Total owed
              </span>
              <span className="text-foreground text-sm font-extrabold tabular-nums">
                {formatPeso(summary.outstanding)}
              </span>
            </div>
            <div className="surface-depth border-divider bg-error-bg rounded-xl border p-2.5">
              <span className="text-error-text block text-xs font-medium">
                Overdue
              </span>
              <span className="text-error-text text-sm font-extrabold tabular-nums">
                {formatPeso(summary.overdue)}
              </span>
            </div>
            <div className="surface-depth border-divider bg-surface rounded-xl border p-2.5">
              <span className="text-muted-foreground block text-xs font-medium">
                Paid
              </span>
              <span className="text-good text-sm font-extrabold tabular-nums">
                {formatPeso(totalPaid)}
              </span>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <div className="border-divider bg-subtle/50 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs">
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <Info
                className="text-accent-foreground mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p className="text-muted-foreground">
                Payments are settled directly with your landlord outside the
                app.
              </p>
            </div>
            {listingId && (
              <Link
                href={`/dashboard/renter/messages?listing=${listingId}`}
                className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11"
              >
                <MessageSquare
                  className="text-accent-foreground size-3.5"
                  aria-hidden="true"
                />
                <span>Chat Landlord</span>
              </Link>
            )}
          </div>

          <BillList
            bills={bills}
            emptyTitle="No bills recorded for this booking yet"
            emptyDescription="When your landlord records rent, utilities, or deposit bills, they will appear here."
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
