"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronDown,
  Loader2,
  X,
  type LucideIcon,
} from "lucide-react";
import { updateListingStatusAction } from "@/app/dashboard/landlord/listings/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  LISTING_STATUSES,
  listingStatusView,
  type ListingStatus,
} from "@/lib/listing-status-view";

/** Each status's icon; its label and colours come from listingStatusView. */
const STATUS_ICONS: Record<ListingStatus, LucideIcon> = {
  available: CheckCircle2,
  almost_full: AlertTriangle,
  fully_occupied: XCircle,
};

/** Visual badge styling matching the prototype's warm status tokens. */
const STATUS_BADGE_CONFIG: Record<
  ListingStatus,
  { label: string; badgeClassName: string }
> = {
  available: {
    label: "Available",
    badgeClassName: "bg-good-bg text-good hover:opacity-90",
  },
  almost_full: {
    label: "Almost full",
    badgeClassName: "bg-warn-bg text-warn hover:opacity-90",
  },
  fully_occupied: {
    label: "Fully occupied",
    badgeClassName: "bg-danger-bg text-danger hover:opacity-90",
  },
};

/** When the action couldn't be reached at all (e.g. the connection dropped). */
const UNEXPECTED_ERROR =
  "We couldn't change the status. Check your connection and try again.";

interface ListingStatusToggleProps {
  listingId: string;
  /** For screen readers: which listing this badge changes. */
  listingTitle: string;
  /** The listing's availability_status, as saved. */
  currentStatus: string;
  availableRooms?: number;
}

/**
 * The status badge on a landlord's listing card (S1-12.1, #232). It shows
 * the saved status and opens a menu of the three statuses; picking one
 * saves it straight away, without a full edit. If saving fails, the badge
 * keeps the old status and the error shows under it.
 */
export default function ListingStatusToggle({
  listingId,
  listingTitle,
  currentStatus,
  availableRooms,
}: ListingStatusToggleProps) {
  const router = useRouter();

  // The status the badge shows. It starts as the saved one; the card
  // re-mounts this toggle when the saved status changes (see its `key`).
  const [status, setStatus] = useState<ListingStatus>(
    listingStatusView(currentStatus).status,
  );
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Warning Modal State when switching from Occupied to Available/Almost Full while rooms == 0
  const [pendingTargetStatus, setPendingTargetStatus] =
    useState<ListingStatus | null>(null);

  const badgeConfig = STATUS_BADGE_CONFIG[status];

  const executeStatusChange = async (targetStatus: ListingStatus) => {
    setUpdating(true);
    setPendingTargetStatus(null);
    setError(null);

    try {
      const res = await updateListingStatusAction(listingId, targetStatus);
      if (res.success) {
        setStatus(targetStatus);
        // Re-read the page so the counts and the tabs agree with the badge.
        router.refresh();
      } else {
        // Keep the old status; say why it didn't change.
        setError(res.error);
      }
    } catch (err) {
      console.error("Failed to update status:", err);
      setError(UNEXPECTED_ERROR);
    } finally {
      setUpdating(false);
    }
  };

  const handleSelectStatus = (newStatus: ListingStatus) => {
    if (newStatus === status || updating) {
      return;
    }

    // Intercept if availableRooms is 0 or less AND user selects Available or Almost Full
    if (
      availableRooms !== undefined &&
      availableRooms <= 0 &&
      (newStatus === "available" || newStatus === "almost_full")
    ) {
      setPendingTargetStatus(newStatus);
      return;
    }

    executeStatusChange(newStatus);
  };

  const pendingLabel = pendingTargetStatus
    ? listingStatusView(pendingTargetStatus).label
    : "";

  return (
    <div className="flex flex-col items-start gap-1">
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={updating}
            aria-label={`${badgeConfig.label}. Change the status of ${listingTitle}`}
            className={`focus-visible:outline-ring inline-flex cursor-pointer items-center justify-center gap-1 rounded-[5px] px-2 py-0.5 text-[0.72rem] font-bold whitespace-nowrap transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 ${badgeConfig.badgeClassName}`}
          >
            {updating && <Loader2 className="size-3 animate-spin" />}
            <span>{badgeConfig.label}</span>
            <ChevronDown className="size-3 shrink-0 opacity-70" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="start"
          className="border-divider bg-surface text-foreground w-48 rounded-lg border p-1.5 shadow-lg"
        >
          <DropdownMenuLabel className="text-muted-foreground px-2 py-1 text-[11px] font-bold">
            Update availability
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={status}
            onValueChange={(value) =>
              handleSelectStatus(listingStatusView(value).status)
            }
          >
            {LISTING_STATUSES.map((option) => {
              const view = listingStatusView(option);
              const Icon = STATUS_ICONS[option];
              return (
                <DropdownMenuRadioItem
                  key={option}
                  value={option}
                  className="focus:bg-subtle data-[state=checked]:bg-accent data-[state=checked]:text-accent-foreground cursor-pointer rounded-md text-xs font-semibold"
                >
                  <Icon className={`size-3.5 ${view.iconClassName}`} />
                  {view.label}
                </DropdownMenuRadioItem>
              );
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      {error && (
        <p
          role="alert"
          className="text-danger max-w-[14rem] text-xs font-medium"
        >
          {error}
        </p>
      )}

      {/* Warning Confirmation Modal when changing status while Available Rooms is 0 */}
      {pendingTargetStatus &&
        typeof window !== "undefined" &&
        createPortal(
          <div className="animate-in fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 duration-200">
            <div className="border-divider bg-surface text-foreground w-full max-w-[460px] rounded-[13px] border p-5 shadow-2xl">
              <header className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold">
                  Change status to {pendingLabel}?
                </h3>
                <button
                  type="button"
                  onClick={() => setPendingTargetStatus(null)}
                  aria-label="Close dialog"
                  className="border-divider hover:bg-subtle focus-visible:outline-ring grid size-9 cursor-pointer place-items-center rounded-lg border focus-visible:outline-2"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </header>

              <p className="text-muted-foreground text-sm">
                Currently, Available Rooms is set to 0. Are you sure you want to
                mark this listing as{" "}
                <strong className="text-foreground">{pendingLabel}</strong>?
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingTargetStatus(null)}
                  className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-2"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => executeStatusChange(pendingTargetStatus)}
                  disabled={updating}
                  className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-sm font-bold transition-colors focus-visible:outline-2 disabled:opacity-50"
                >
                  {updating ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Updating…
                    </>
                  ) : (
                    <>Save availability</>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
