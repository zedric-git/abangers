"use client";

import { useState } from "react";
import Link from "next/link";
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
  const [confirmed, setConfirmed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isFullyOccupied =
    availabilityStatus === "fully_occupied" || availableRooms <= 0;

  const handleOpenChange = (nextOpen: boolean) => {
    if (submitting) return;
    if (!nextOpen) {
      setErrorMessage(null);
      setConfirmed(false);
    }
    setOpen(nextOpen);
  };

  const handleConfirm = async () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const res = await createBookingAction({ listing_id: listingId });
      if (res.ok) {
        setConfirmed(true);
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
  // router.refresh() never unmounts an open confirmation or error state.
  if (!open && activeBooking) {
    const label =
      activeBooking.status === "active" ? "You live here" : "Room Reserved";
    return (
      <Link
        href="/dashboard/renter/bookings"
        className="border-divider bg-good-bg text-good focus-visible:outline-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border px-4 text-sm font-bold hover:underline focus-visible:outline-2"
      >
        <CheckCircle2 className="size-4" aria-hidden="true" />
        <span>{label}</span>
      </Link>
    );
  }

  if (!open && isFullyOccupied) {
    return null;
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>
        <button
          type="button"
          className="btn-surface-depth border-accent-foreground/30 bg-surface text-accent-foreground hover:border-accent-foreground hover:bg-accent focus-visible:outline-ring inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-sm font-bold transition-colors focus-visible:outline-2"
        >
          <BookmarkCheck className="size-4" aria-hidden="true" />
          <span>Confirm Reservation</span>
        </button>
      </AlertDialogTrigger>

      <AlertDialogContent className="border-divider bg-surface rounded-xl border p-6 shadow-2xl sm:max-w-md">
        <AlertDialogHeader className="space-y-1.5 text-left">
          <AlertDialogTitle className="text-foreground text-lg font-bold">
            {confirmed ? "Room Reserved" : "Confirm Room Reservation"}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground text-xs">
            {listingTitle}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {confirmed ? (
          <div className="space-y-4 pt-2">
            <div className="border-divider bg-good-bg text-good flex items-start gap-2.5 rounded-xl border p-4 text-xs">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-bold">1 room is now reserved for you.</p>
                <p className="opacity-90">
                  Coordinate your move-in date and payment directly with the
                  landlord. You can track or cancel this reservation anytime in
                  My Bookings.
                </p>
              </div>
            </div>

            <AlertDialogFooter>
              <button
                type="button"
                onClick={() => handleOpenChange(false)}
                className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border px-4 text-xs font-semibold focus-visible:outline-2"
              >
                Done
              </button>
              <Link
                href="/dashboard/renter/bookings"
                onClick={() => handleOpenChange(false)}
                className="btn-lime-depth border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-10 items-center justify-center rounded-lg border px-4 text-xs font-bold focus-visible:outline-2"
              >
                View My Bookings
              </Link>
            </AlertDialogFooter>
          </div>
        ) : (
          <>
            <div className="space-y-4 pt-2">
              <div
                role="note"
                className="border-divider bg-accent text-accent-foreground flex items-start gap-2.5 rounded-xl border p-3.5 text-xs"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="leading-relaxed">
                  <strong>No online payment required.</strong> Confirming holds
                  1 room under your renter account while you coordinate move-in
                  and payment directly with the landlord.
                </p>
              </div>

              <div className="border-divider bg-background space-y-2 rounded-xl border p-3.5 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Monthly Rent</span>
                  <span className="text-foreground font-bold">
                    ₱{monthlyRent.toLocaleString("en-PH")}/mo
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Available Rooms</span>
                  <span className="text-foreground font-semibold">
                    {availableRooms} {availableRooms === 1 ? "room" : "rooms"}
                  </span>
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="border-divider bg-error-bg text-error-text flex items-start gap-2 rounded-xl border p-3 text-xs"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <p>{errorMessage}</p>
                </div>
              )}
            </div>

            <AlertDialogFooter className="pt-2">
              <AlertDialogCancel
                disabled={submitting}
                className="min-h-10 rounded-lg text-xs font-semibold"
              >
                Cancel
              </AlertDialogCancel>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirm}
                className="btn-lime-depth border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-4 text-xs font-bold transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {submitting ? "Reserving..." : "Confirm Reservation"}
                </span>
              </button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
