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
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { createBookingAction } from "@/app/dashboard/renter/listings/[id]/actions";
import type { ActiveBookingSummary } from "@/lib/create-booking";

interface ConfirmReservationDialogProps {
  listingId: string;
  listingTitle: string;
  monthlyRent: number;
  availableRooms: number;
  availabilityStatus: string;
  activeBooking: ActiveBookingSummary | null;
}

export default function ConfirmReservationDialog({
  listingId,
  listingTitle,
  monthlyRent,
  availableRooms,
  availabilityStatus,
  activeBooking,
}: ConfirmReservationDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [awaitingRefresh, setAwaitingRefresh] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const busy = submitting || (awaitingRefresh && !activeBooking);
  const isOpen = open && !(awaitingRefresh && Boolean(activeBooking));

  const isFullyOccupied =
    availabilityStatus === "fully_occupied" || availableRooms <= 0;

  const handleOpenChange = (nextOpen: boolean) => {
    if (busy) return;
    if (nextOpen) {
      setAwaitingRefresh(false);
    } else {
      setErrorMessage(null);
    }
    setOpen(nextOpen);
  };

  const handleConfirm = async () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const res = await createBookingAction({ listing_id: listingId });
      if (res.ok) {
        setAwaitingRefresh(true);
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

  // Only swap to the badge or hide the button when the dialog is closed so
  // router.refresh() never unmounts an open dialog (and its error state).
  // Once a successful booking's refresh brings back activeBooking, isOpen
  // flips to false on that render so the badge replaces "Reserving..." directly.
  if (!isOpen && activeBooking) {
    const label =
      activeBooking.status === "active" ? "You live here" : "Room Reserved";
    return (
      <span className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>{label}</span>
      </span>
    );
  }

  if (!isOpen && isFullyOccupied) {
    return null;
  }

  return (
    <AlertDialog open={isOpen} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>
        <button
          type="button"
          className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-xl border border-purple-200 bg-white px-3.5 text-xs font-bold text-purple-700 shadow-2xs transition-colors hover:bg-purple-50 dark:border-purple-800 dark:bg-zinc-900 dark:text-purple-300 dark:hover:bg-purple-950/50"
        >
          <BookmarkCheck className="h-3.5 w-3.5" />
          <span>Confirm Reservation</span>
        </button>
      </AlertDialogTrigger>

      <AlertDialogContent className="rounded-3xl border-zinc-200 bg-white p-6 shadow-2xl sm:max-w-md dark:border-zinc-800 dark:bg-zinc-900">
        <AlertDialogHeader className="space-y-1.5 text-left">
          <AlertDialogTitle className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Confirm Room Reservation
          </AlertDialogTitle>
          <AlertDialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
            {listingTitle}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-4 pt-2">
          <div
            role="note"
            className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p>
              <strong>Simulated Reservation:</strong> No real payment or credit
              card is required. Confirming will reserve 1 room under your renter
              account.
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
              className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{errorMessage}</p>
            </div>
          )}
        </div>

        <AlertDialogFooter className="pt-2">
          <AlertDialogCancel
            disabled={busy}
            className="h-9 rounded-xl text-xs font-semibold"
          >
            Cancel
          </AlertDialogCancel>
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirm}
            className="bg-primary text-primary-foreground hover:bg-primary-hover inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{busy ? "Reserving..." : "Confirm Reservation"}</span>
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
