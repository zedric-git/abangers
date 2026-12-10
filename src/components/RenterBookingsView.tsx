"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckSquare,
  Loader2,
  MessageSquare,
  Receipt,
  Search,
  XCircle,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RenterBillsSheet } from "@/components/RenterBillsSheet";
import { cancelRenterBookingAction } from "@/app/dashboard/renter/bookings/actions";
import { formatPeso, summarizeBills } from "@/lib/bills";
import {
  filterRenterBookingsByTab,
  RENTER_BOOKING_TABS,
  type RenterBookingItem,
  type RenterBookingTab,
} from "@/lib/renter-bookings";

interface RenterBookingsViewProps {
  initialBookings: RenterBookingItem[];
  loadError?: boolean;
}

const TAB_EMPTY_COPY: Record<
  RenterBookingTab,
  { title: string; description: string }
> = {
  active: {
    title: "No active bookings",
    description: "Choose another status to see your other reservations.",
  },
  completed: {
    title: "No completed bookings",
    description: "Choose another status to see your other reservations.",
  },
  cancelled: {
    title: "No cancelled bookings",
    description: "Choose another status to see your other reservations.",
  },
};

function formatBookedDate(createdAt: string): string {
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return createdAt;
  return parsed.toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function statusBadgeClasses(status: string): string {
  if (status === "active" || status === "completed") {
    return "bg-good-bg text-good";
  }
  if (status === "cancelled") {
    return "bg-subtle text-muted-foreground";
  }
  return "bg-accent text-accent-foreground";
}

export default function RenterBookingsView({
  initialBookings,
  loadError = false,
}: RenterBookingsViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<RenterBookingTab>("active");
  const [selectedBillsBookingId, setSelectedBillsBookingId] = useState<
    string | null
  >(null);
  const [pendingCancel, setPendingCancel] = useState<RenterBookingItem | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const tabCounts = useMemo(
    () => ({
      active: filterRenterBookingsByTab(initialBookings, "active").length,
      completed: filterRenterBookingsByTab(initialBookings, "completed").length,
      cancelled: filterRenterBookingsByTab(initialBookings, "cancelled").length,
    }),
    [initialBookings],
  );

  const filteredBookings = useMemo(
    () => filterRenterBookingsByTab(initialBookings, activeTab),
    [initialBookings, activeTab],
  );

  const selectedBillsBooking = useMemo(() => {
    if (!selectedBillsBookingId) return null;
    return initialBookings.find((b) => b.id === selectedBillsBookingId) ?? null;
  }, [initialBookings, selectedBillsBookingId]);

  async function handleConfirmCancel() {
    if (!pendingCancel) return;

    setSaving(true);
    setActionError(null);
    try {
      const res = await cancelRenterBookingAction({
        bookingId: pendingCancel.id,
      });
      if (res.ok) {
        setPendingCancel(null);
        router.refresh();
        return;
      }
      setActionError(res.message);
      if (res.reason === "already_changed") {
        router.refresh();
      }
    } catch {
      setActionError("We couldn't cancel this reservation. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-full">
      <h1 className="sr-only">My Bookings</h1>

      {/* Status Filter Tabs (matching prototypes/renter/workflows.css) */}
      {!loadError && (
        <div className="mb-[18px] flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Filter by booking status"
            className="flex flex-wrap gap-1.5 max-[530px]:w-full"
          >
            {RENTER_BOOKING_TABS.map((tab) => {
              const isSelected = activeTab === tab.id;
              const count = tabCounts[tab.id];

              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`btn-surface-depth focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center gap-[7px] rounded-[9px] border px-[11px] py-1 text-[0.82rem] font-[650] whitespace-nowrap focus-visible:outline-2 max-[530px]:min-h-10 max-[530px]:flex-1 max-[530px]:justify-center max-[530px]:gap-1 max-[530px]:px-1 ${
                    isSelected
                      ? "border-ring bg-accent text-accent-foreground"
                      : "border-divider bg-surface text-foreground hover:bg-subtle"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`min-w-5 rounded-full px-1 py-px text-center text-xs tabular-nums max-[530px]:min-w-4 ${
                      isSelected
                        ? "bg-surface text-accent-foreground"
                        : "bg-accent text-accent-foreground"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bookings List */}
      <div aria-live="polite">
        {loadError ? (
          <div
            role="alert"
            className="border-divider bg-error-bg text-error-text flex items-start gap-3 rounded-xl border p-5 text-sm"
          >
            <AlertCircle className="mt-0.5 size-5 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">Couldn&apos;t load your bookings</p>
              <p className="text-xs">Please refresh the page to try again.</p>
            </div>
          </div>
        ) : initialBookings.length === 0 ? (
          <div className="surface-depth border-divider bg-surface grid justify-items-center gap-2 rounded-xl border px-6 py-12 text-center">
            <CheckSquare
              className="text-accent-foreground size-7"
              aria-hidden="true"
            />
            <h2 className="text-base font-bold">No bookings yet</h2>
            <p className="text-muted-foreground max-w-sm text-sm">
              Confirm a room reservation from a listing and it will appear here.
            </p>
            <Link
              href="/dashboard/renter"
              className="btn-lime-depth border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-[0.82rem] font-[710]"
            >
              <Search className="size-4" aria-hidden="true" />
              Find a Place
            </Link>
          </div>
        ) : filteredBookings.length > 0 ? (
          <section className="workflow-list" aria-label="Room reservations">
            {filteredBookings.map((booking) => {
              const listing = booking.listing;
              const fullLocation = listing
                ? [listing.address, listing.city].filter(Boolean).join(", ")
                : "";
              const canCancel = booking.status === "reserved";
              const billSummary = summarizeBills(booking.bills);

              return (
                <article
                  key={booking.id}
                  className="hover:bg-subtle/35 grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-[18px] px-5 py-[18px] transition-colors duration-150 max-[1050px]:grid-cols-[auto_minmax(0,1fr)] max-[1050px]:items-start max-[530px]:gap-2.5 max-[530px]:px-3 max-[530px]:py-3.5"
                >
                  {/* Compact 4:3 Cover Photo */}
                  <div className="bg-accent text-accent-foreground relative grid aspect-[4/3] w-[112px] shrink-0 place-items-center overflow-hidden rounded-lg max-[530px]:w-[78px]">
                    {listing?.coverPhoto ? (
                      <Image
                        src={listing.coverPhoto}
                        alt=""
                        fill
                        sizes="112px"
                        className="object-cover"
                      />
                    ) : (
                      <Building2 className="size-7" strokeWidth={1.5} />
                    )}
                  </div>

                  {/* Booking Copy */}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                      <h2 className="text-[1.05rem] leading-snug font-bold wrap-anywhere">
                        {listing ? (
                          <Link
                            href={`/dashboard/renter/listings/${listing.id}`}
                            className="hover:text-accent-foreground hover:underline"
                          >
                            {listing.title}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">
                            Listing unavailable
                          </span>
                        )}
                      </h2>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-[3px] text-[0.72rem] font-bold whitespace-nowrap ${statusBadgeClasses(
                          booking.status,
                        )}`}
                      >
                        {booking.statusLabel}
                      </span>
                    </div>

                    {fullLocation && (
                      <p className="text-muted-foreground mt-[5px] text-[0.86rem]">
                        {fullLocation}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.82rem] tabular-nums max-[530px]:gap-x-[9px] max-[530px]:gap-y-[5px]">
                      {listing && (
                        <div className="whitespace-nowrap">
                          <strong className="text-accent-foreground text-[1.06rem] font-bold">
                            ₱{listing.monthlyRent.toLocaleString("en-PH")}
                          </strong>{" "}
                          <span className="text-muted-foreground">/ month</span>
                        </div>
                      )}
                      <span className="inline-flex items-center gap-[5px]">
                        <CalendarDays
                          className="text-accent-foreground size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        Booked {formatBookedDate(booking.bookedAt)}
                      </span>
                      {billSummary.unpaidCount > 0 && (
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <span>
                            {formatPeso(billSummary.outstanding)} owed
                          </span>
                          {billSummary.overdue > 0 && (
                            <span className="text-error-text">
                              ({formatPeso(billSummary.overdue)} overdue)
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex min-w-0 flex-wrap justify-end gap-[5px] max-[1050px]:col-start-2 max-[1050px]:-mt-2 max-[1050px]:justify-start max-[530px]:col-span-full max-[530px]:mt-0">
                    <button
                      type="button"
                      onClick={() => setSelectedBillsBookingId(booking.id)}
                      className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 pointer-coarse:min-h-11"
                    >
                      <Receipt
                        className="text-accent-foreground size-4"
                        aria-hidden="true"
                      />
                      <span>Bills</span>
                      {billSummary.overdueCount > 0 ? (
                        <span className="bg-error-bg text-error-text rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
                          {billSummary.overdueCount} overdue
                        </span>
                      ) : (
                        billSummary.unpaidCount > 0 && (
                          <span className="bg-subtle text-muted-foreground rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
                            {billSummary.unpaidCount}
                          </span>
                        )
                      )}
                    </button>
                    {listing && (
                      <>
                        <Link
                          href={`/dashboard/renter/listings/${listing.id}`}
                          className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2"
                        >
                          <ArrowUpRight
                            className="text-accent-foreground size-4"
                            aria-hidden="true"
                          />
                          View Listing
                        </Link>
                        <Link
                          href={`/dashboard/renter/messages?listing=${listing.id}`}
                          className="text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2"
                        >
                          <MessageSquare
                            className="text-accent-foreground size-4"
                            aria-hidden="true"
                          />
                          Chat Landlord
                        </Link>
                      </>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionError(null);
                          setPendingCancel(booking);
                        }}
                        className="border-divider bg-surface text-error-text hover:bg-error-bg focus-visible:outline-ring inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2"
                      >
                        <XCircle className="size-4" aria-hidden="true" />
                        Cancel Reservation
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <div className="border-divider bg-surface grid justify-items-center gap-2 rounded-xl border px-6 py-12 text-center">
            <CheckSquare
              className="text-accent-foreground size-7"
              aria-hidden="true"
            />
            <h2 className="text-base font-bold">
              {TAB_EMPTY_COPY[activeTab].title}
            </h2>
            <p className="text-muted-foreground max-w-sm text-sm">
              {TAB_EMPTY_COPY[activeTab].description}
            </p>
            {activeTab === "active" && (
              <Link
                href="/dashboard/renter"
                className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-[0.82rem] font-[710] transition-colors"
              >
                <Search className="size-4" aria-hidden="true" />
                Find a Place
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Single shared confirmation dialog rendered outside cards (#359) */}
      <AlertDialog
        open={pendingCancel !== null}
        onOpenChange={(open) => {
          if (!open && !saving) {
            setPendingCancel(null);
            setActionError(null);
          }
        }}
      >
        <AlertDialogContent className="border-divider bg-surface rounded-xl border p-5 shadow-2xl sm:max-w-md">
          {pendingCancel && (
            <>
              <div className="space-y-1.5">
                <AlertDialogTitle className="text-base font-bold">
                  Cancel Reservation?
                </AlertDialogTitle>
                <AlertDialogDescription className="text-muted-foreground text-sm">
                  Cancel your reservation for{" "}
                  <strong className="text-foreground">
                    {pendingCancel.listing?.title ?? "this listing"}
                  </strong>
                  ? Cancelling before move-in gives 1 room back to the listing,
                  and you can reserve it again later if rooms are available.
                </AlertDialogDescription>
              </div>

              {actionError && (
                <div
                  role="alert"
                  className="border-divider bg-error-bg text-error-text mt-3 flex items-start gap-2 rounded-lg border p-3 text-xs"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <p>{actionError}</p>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                <AlertDialogCancel
                  variant="ghost"
                  disabled={saving}
                  className="border-divider bg-surface text-foreground hover:bg-subtle min-h-10 rounded-lg border px-3.5 text-[0.82rem] font-[710] disabled:opacity-50"
                >
                  Keep Reservation
                </AlertDialogCancel>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleConfirmCancel}
                  className="bg-error-bg text-error-text border-divider inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-[0.82rem] font-[710] hover:opacity-90 disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <XCircle className="size-4" />
                  )}
                  Cancel Reservation
                </button>
              </div>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
      {/* Read-only Renter Bills Sheet (#385) */}
      {selectedBillsBooking && (
        <RenterBillsSheet
          open={true}
          onOpenChange={(next) => {
            if (!next) setSelectedBillsBookingId(null);
          }}
          listingId={selectedBillsBooking.listing?.id ?? null}
          listingTitle={
            selectedBillsBooking.listing?.title ?? "Listing unavailable"
          }
          bookingStatusLabel={selectedBillsBooking.statusLabel}
          bills={selectedBillsBooking.bills}
        />
      )}
    </div>
  );
}
