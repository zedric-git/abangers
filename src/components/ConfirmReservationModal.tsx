"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookmarkCheck,
  CheckCircle2,
  Info,
  Loader2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createBookingAction } from "@/app/dashboard/renter/listings/[id]/actions";
import type { ActiveBookingSummary } from "@/lib/create-booking";

interface ConfirmReservationModalProps {
  listingId: string;
  listingTitle: string;
  monthlyRent: number;
  availableRooms: number;
  availabilityStatus: string;
  activeBooking: ActiveBookingSummary | null;
}

export default function ConfirmReservationModal({
  listingId,
  listingTitle,
  monthlyRent,
  availableRooms,
  availabilityStatus,
  activeBooking,
}: ConfirmReservationModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isFullyOccupied =
    availabilityStatus === "fully_occupied" || availableRooms <= 0;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setErrorMessage(null);
      setSucceeded(false);
    }
  };

  const handleConfirm = async () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const res = await createBookingAction({ listing_id: listingId });
      if (res.ok) {
        setSucceeded(true);
        router.refresh();
        return;
      }
      if (res.reason === "already_booked" || res.reason === "no_rooms") {
        router.refresh();
      }
      setErrorMessage(res.message);
    } catch {
      setErrorMessage(
        "We couldn't complete your reservation. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (activeBooking) {
    return (
      <span className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>Room Reserved</span>
      </span>
    );
  }

  if (isFullyOccupied) {
    return (
      <button
        type="button"
        disabled
        className="inline-flex h-8.5 cursor-not-allowed items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-100 px-3.5 text-xs font-bold text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500"
      >
        <BookmarkCheck className="h-3.5 w-3.5" />
        <span>Fully Occupied</span>
      </button>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-xl border border-purple-200 bg-white px-3.5 text-xs font-bold text-purple-700 shadow-2xs transition-colors hover:bg-purple-50 dark:border-purple-800 dark:bg-zinc-900 dark:text-purple-300 dark:hover:bg-purple-950/50"
        >
          <BookmarkCheck className="h-3.5 w-3.5" />
          <span>Confirm Reservation</span>
        </button>
      </DialogTrigger>

      <DialogContent className="rounded-3xl border-zinc-200 bg-white p-6 shadow-2xl sm:max-w-md dark:border-zinc-800 dark:bg-zinc-900">
        <DialogHeader className="space-y-1.5 text-left">
          <DialogTitle className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {succeeded ? "Reservation Secured!" : "Confirm Room Reservation"}
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
            {listingTitle}
          </DialogDescription>
        </DialogHeader>

        {succeeded ? (
          <div className="space-y-4 pt-2">
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="space-y-1">
                <p className="font-semibold">
                  1 room has been reserved under your renter account.
                </p>
                <p className="text-emerald-700 dark:text-emerald-300">
                  The room availability count has been updated. You can message
                  the landlord to coordinate move-in details.
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handleOpenChange(false)}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-xl bg-purple-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-purple-700"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 pt-2">
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <p>
                <strong>Simulated Reservation:</strong> No real payment or
                credit card is required. Confirming will reserve 1 room under
                your renter account.
              </p>
            </div>

            <div className="space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-950/40">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">
                  Monthly Rent
                </span>
                <span className="font-bold text-zinc-900 dark:text-zinc-100">
                  ₱{monthlyRent.toLocaleString("en-PH")}/mo
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">
                  Available Rooms
                </span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {availableRooms} {availableRooms === 1 ? "room" : "rooms"}
                </span>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleOpenChange(false)}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirm}
                className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-purple-700 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {submitting ? "Reserving..." : "Confirm Reservation"}
                </span>
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
