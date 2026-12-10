"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  LayoutGrid,
  List,
  Loader2,
  Mail,
  Phone,
  Receipt,
  Search,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  TenantBillsSheet,
  type BillMutationResult as SheetBillMutationResult,
} from "@/components/TenantBillsSheet";
import {
  addBillAction,
  cancelReservationAction,
  confirmMoveInAction,
  editBillAction,
  endStayAction,
  markBillPaidAction,
  undoBillPaidAction,
  voidBillAction,
} from "@/app/dashboard/landlord/renter-management/actions";
import {
  formatPeso as formatBillsPeso,
  summarizeBills,
  type BillSummary,
} from "@/lib/bills";
import type {
  InterestedRenterRecord,
  LandlordTenantRecord,
} from "@/lib/renters/load-landlord-renters";
import type { UpdateBookingStatusResult } from "@/lib/update-booking-status";
import type { BillInput, MarkBillPaidInput } from "@/lib/validations/bill";

interface LandlordRentersViewProps {
  reservedRenters: LandlordTenantRecord[];
  tenants: LandlordTenantRecord[];
  endedWithUnpaidBills?: LandlordTenantRecord[];
  billSummary?: BillSummary;
  interestedRenters: InterestedRenterRecord[];
  loadError: boolean;
  verificationBanner?: ReactNode;
}

const EMPTY_BILL_SUMMARY: BillSummary = {
  outstanding: 0,
  overdue: 0,
  paidThisMonth: 0,
  overdueCount: 0,
  unpaidCount: 0,
};

type ActiveTab = "reserved" | "tenants" | "interested";
type ViewMode = "grid" | "list";
type BookingActionKind = "confirm_move_in" | "cancel_reservation" | "end_stay";

interface PendingBookingAction {
  kind: BookingActionKind;
  booking: LandlordTenantRecord;
}

const BOOKING_STATUS_LABELS: Record<LandlordTenantRecord["status"], string> = {
  reserved: "Reserved",
  active: "Active",
  completed: "Ended",
  cancelled: "Cancelled",
};

const ACTION_DIALOG_CONFIG: Record<
  BookingActionKind,
  {
    title: string;
    confirmLabel: string;
    closeLabel: string;
    confirmClassName: string;
    description: (renterName: string, listingTitle: string) => ReactNode;
    run: (bookingId: string) => Promise<UpdateBookingStatusResult>;
  }
> = {
  confirm_move_in: {
    title: "Confirm move-in?",
    confirmLabel: "Confirm move-in",
    closeLabel: "Cancel",
    confirmClassName:
      "border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover",
    description: (renterName, listingTitle) => (
      <>
        Confirm that <strong className="text-foreground">{renterName}</strong>{" "}
        has moved into{" "}
        <strong className="text-foreground">{listingTitle}</strong>. This moves
        them to Current Tenants and the listing&apos;s room count won&apos;t
        change.
      </>
    ),
    run: (bookingId) => confirmMoveInAction({ bookingId }),
  },
  cancel_reservation: {
    title: "Cancel reservation?",
    confirmLabel: "Cancel reservation",
    closeLabel: "Keep reservation",
    confirmClassName:
      "border-divider bg-danger-bg text-danger hover:opacity-90",
    description: (renterName, listingTitle) => (
      <>
        Cancel <strong className="text-foreground">{renterName}</strong>
        &apos;s reservation for{" "}
        <strong className="text-foreground">{listingTitle}</strong>? 1 room will
        be given back to the listing, and this cannot be undone.
      </>
    ),
    run: (bookingId) => cancelReservationAction({ bookingId }),
  },
  end_stay: {
    title: "End stay?",
    confirmLabel: "End stay",
    closeLabel: "Cancel",
    confirmClassName:
      "border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover",
    description: (renterName, listingTitle) => (
      <>
        End <strong className="text-foreground">{renterName}</strong>&apos;s
        stay at <strong className="text-foreground">{listingTitle}</strong>? 1
        room will be given back to the listing, and they will move out of
        Current Tenants.
      </>
    ),
    run: (bookingId) => endStayAction({ bookingId }),
  },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "R";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatPeso(amount: number): string {
  return `₱${amount.toLocaleString("en-PH")}/mo`;
}

function formatDate(dateOnly: string): string {
  const datePart = dateOnly.split("T")[0];
  const parsed = new Date(`${datePart}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateOnly;
  return parsed.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatBookedDate(createdAt: string): string {
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return createdAt;
  return parsed.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "Asia/Manila",
  });
}

function formatTime12(time24: string): string {
  const [hourStr, minuteStr = "00"] = time24.split(":");
  const hour = Number(hourStr);
  if (Number.isNaN(hour)) return time24;
  const period = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${minuteStr.slice(0, 2)} ${period}`;
}

export default function LandlordRentersView({
  reservedRenters,
  tenants,
  endedWithUnpaidBills = [],
  billSummary = EMPTY_BILL_SUMMARY,
  interestedRenters,
  loadError,
  verificationBanner,
}: LandlordRentersViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>("reserved");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("all");
  const [selectedBillsBookingId, setSelectedBillsBookingId] = useState<
    string | null
  >(null);
  const [pendingAction, setPendingAction] =
    useState<PendingBookingAction | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const propertyOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of reservedRenters) {
      map.set(r.listingId, r.listing.title);
    }
    for (const t of tenants) {
      map.set(t.listingId, t.listing.title);
    }
    for (const e of endedWithUnpaidBills) {
      map.set(e.listingId, e.listing.title);
    }
    for (const r of interestedRenters) {
      map.set(r.listingId, r.listing.title);
    }
    return Array.from(map.entries())
      .map(([id, title]) => ({ id, title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [reservedRenters, tenants, endedWithUnpaidBills, interestedRenters]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesBookingFilters = useMemo(() => {
    return (b: LandlordTenantRecord) => {
      if (selectedPropertyId !== "all" && b.listingId !== selectedPropertyId) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        b.renter.fullName.toLowerCase().includes(normalizedQuery) ||
        b.listing.title.toLowerCase().includes(normalizedQuery)
      );
    };
  }, [selectedPropertyId, normalizedQuery]);

  const filteredReserved = useMemo(
    () => reservedRenters.filter(matchesBookingFilters),
    [reservedRenters, matchesBookingFilters],
  );

  const filteredTenants = useMemo(
    () => tenants.filter(matchesBookingFilters),
    [tenants, matchesBookingFilters],
  );

  const filteredEndedWithUnpaidBills = useMemo(
    () => endedWithUnpaidBills.filter(matchesBookingFilters),
    [endedWithUnpaidBills, matchesBookingFilters],
  );

  const selectedBillsBooking = useMemo(() => {
    if (!selectedBillsBookingId) return null;
    return (
      [...reservedRenters, ...tenants, ...endedWithUnpaidBills].find(
        (b) => b.id === selectedBillsBookingId,
      ) ?? null
    );
  }, [selectedBillsBookingId, reservedRenters, tenants, endedWithUnpaidBills]);

  const filteredInterested = useMemo(() => {
    return interestedRenters.filter((r) => {
      if (selectedPropertyId !== "all" && r.listingId !== selectedPropertyId) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        r.renter.fullName.toLowerCase().includes(normalizedQuery) ||
        r.listing.title.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [interestedRenters, selectedPropertyId, normalizedQuery]);

  const hasFilters = normalizedQuery.length > 0 || selectedPropertyId !== "all";

  function clearFilters() {
    setSearchQuery("");
    setSelectedPropertyId("all");
  }

  function openBookingDialog(
    kind: BookingActionKind,
    booking: LandlordTenantRecord,
  ) {
    setActionError(null);
    setPendingAction({ kind, booking });
  }

  async function handleConfirmBookingAction() {
    if (!pendingAction) return;
    const config = ACTION_DIALOG_CONFIG[pendingAction.kind];

    setSaving(true);
    setActionError(null);
    try {
      const res = await config.run(pendingAction.booking.id);
      if (res.ok) {
        setPendingAction(null);
        router.refresh();
        return;
      }
      setActionError(res.message);
      if (res.reason === "already_changed") {
        router.refresh();
      }
    } catch {
      setActionError("We couldn't update this booking. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function runSheetMutation(
    run: () => Promise<
      { ok: true } | { ok: false; reason: string; error: string }
    >,
  ): Promise<SheetBillMutationResult> {
    try {
      const res = await run();
      if (res.ok) {
        router.refresh();
        return { ok: true };
      }
      if (res.reason === "already_changed") {
        router.refresh();
      }
      return { ok: false, error: res.error };
    } catch {
      return {
        ok: false,
        error: "We couldn't save this bill. Please try again.",
      };
    }
  }

  const handleAddBill = (input: BillInput & { bookingId: string }) =>
    runSheetMutation(() => addBillAction(input));

  const handleEditBill = (input: BillInput & { billId: string }) =>
    runSheetMutation(() => editBillAction(input));

  const handleMarkPaid = (input: MarkBillPaidInput) =>
    runSheetMutation(() => markBillPaidAction(input));

  const handleUndoBill = (billId: string) =>
    runSheetMutation(() => undoBillPaidAction({ billId }));

  const handleVoidBill = (billId: string) =>
    runSheetMutation(() => voidBillAction({ billId }));

  const secondaryBtn =
    "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-[0.81rem] font-bold transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11";
  const primaryBtn =
    "border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-[0.81rem] font-bold transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11";
  const dangerBtn =
    "border-divider bg-danger-bg text-danger hover:opacity-90 focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-[0.81rem] font-bold transition-opacity focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11";

  const tabs: { id: ActiveTab; label: string; count: number }[] = [
    { id: "reserved", label: "Reserved", count: reservedRenters.length },
    { id: "tenants", label: "Current Tenants", count: tenants.length },
    {
      id: "interested",
      label: "Interested",
      count: interestedRenters.length,
    },
  ];

  return (
    <div className="grid w-full min-w-0 gap-4">
      <h1 className="sr-only">Renter management</h1>
      {verificationBanner}

      {loadError && (
        <div
          role="alert"
          className="bg-danger-bg text-danger flex items-start gap-2.5 rounded-lg px-4 py-3.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Couldn&apos;t load renter records. Please refresh the page to try
            again.
          </p>
        </div>
      )}

      {!loadError && (
        <section
          aria-label="Bills summary"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <div className="border-divider bg-surface rounded-xl border px-4 py-3">
            <span className="text-muted-foreground block text-xs font-medium">
              Collected this month
            </span>
            <span className="text-lg font-extrabold text-emerald-700 tabular-nums dark:text-emerald-300">
              {formatBillsPeso(billSummary.paidThisMonth)}
            </span>
          </div>
          <div className="border-divider bg-surface rounded-xl border px-4 py-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-muted-foreground text-xs font-medium">
                Outstanding
              </span>
              {billSummary.overdue > 0 && (
                <span className="text-xs font-bold text-rose-700 tabular-nums dark:text-rose-300">
                  {formatBillsPeso(billSummary.overdue)} overdue
                </span>
              )}
            </div>
            <span className="text-foreground text-lg font-extrabold tabular-nums">
              {formatBillsPeso(billSummary.outstanding)}
            </span>
          </div>
        </section>
      )}

      {!loadError && (
        <section
          aria-label="Renters"
          className="border-divider bg-surface rounded-xl border"
        >
          <div
            role="tablist"
            aria-label="Renter categories"
            className="flex flex-wrap items-center gap-1.5 px-4 pt-3.5"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[0.81rem] font-bold whitespace-nowrap transition-colors focus-visible:outline-2 pointer-coarse:min-h-11 ${
                    isActive
                      ? "border-brand bg-brand text-on-brand"
                      : "border-divider bg-surface text-foreground hover:bg-subtle"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="text-[0.72rem] tabular-nums opacity-80">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 px-4 py-3.5">
            <div className="border-divider bg-surface focus-within:outline-ring relative flex min-h-[42px] min-w-[min(100%,200px)] flex-1 items-center gap-2 rounded-lg border px-2.5 focus-within:outline-2 focus-within:outline-offset-2">
              <Search
                className="text-muted-foreground size-4 shrink-0"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search renter or property"
                aria-label="Search by renter name or property title"
                className="text-foreground placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent py-2 text-sm focus:outline-none pointer-coarse:text-base"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="text-muted-foreground hover:bg-subtle hover:text-foreground cursor-pointer rounded-md p-1"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {propertyOptions.length > 0 && (
              <Select
                value={selectedPropertyId}
                onValueChange={setSelectedPropertyId}
              >
                <SelectTrigger
                  aria-label="Filter by property"
                  className="bg-surface min-h-[42px] w-full shrink-0 sm:w-[210px]"
                >
                  <SelectValue placeholder="All properties" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All properties</SelectItem>
                  {propertyOptions.map((prop) => (
                    <SelectItem key={prop.id} value={prop.id}>
                      {prop.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <div
              role="group"
              aria-label="Renter view mode"
              className="flex shrink-0 items-center gap-1.5"
            >
              {(
                [
                  ["grid", "Grid", LayoutGrid],
                  ["list", "List", List],
                ] as const
              ).map(([mode, label, Icon]) => {
                const active = viewMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${label} view`}
                    onClick={() => setViewMode(mode)}
                    className={`focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11 ${
                      active
                        ? "border-brand bg-brand text-on-brand"
                        : "border-divider bg-surface text-foreground hover:bg-subtle"
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab 1: Reserved */}
          {activeTab === "reserved" && (
            <div role="tabpanel" aria-label="Reserved">
              {reservedRenters.length === 0 ? (
                <div className="border-divider grid justify-items-center gap-1.5 border-t px-4 py-10 text-center">
                  <h3 className="text-base font-bold">No reserved rooms yet</h3>
                  <p className="text-muted-foreground max-w-md text-sm">
                    When a renter clicks Confirm Reservation on one of your
                    properties, they will appear here until they move in.
                  </p>
                </div>
              ) : filteredReserved.length === 0 ? (
                <div className="border-divider grid justify-items-center gap-1.5 border-t px-4 py-10 text-center">
                  <h3 className="text-base font-bold">No matching renters</h3>
                  <p className="text-muted-foreground text-sm">
                    Try a different name or property.
                  </p>
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className={secondaryBtn + " mt-2"}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className={
                    viewMode === "grid"
                      ? "grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-3 px-4 pb-4"
                      : "divide-divider border-divider grid divide-y border-t"
                  }
                >
                  {filteredReserved.map((booking) => (
                    <BookingRenterCard
                      key={booking.id}
                      booking={booking}
                      viewMode={viewMode}
                      actions={
                        <>
                          <BillsButton
                            booking={booking}
                            onOpen={() => setSelectedBillsBookingId(booking.id)}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              openBookingDialog("confirm_move_in", booking)
                            }
                            className={primaryBtn}
                          >
                            Confirm move-in
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openBookingDialog("cancel_reservation", booking)
                            }
                            className={dangerBtn}
                          >
                            Cancel
                          </button>
                        </>
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Current Tenants */}
          {activeTab === "tenants" && (
            <div role="tabpanel" aria-label="Current Tenants">
              {tenants.length === 0 && endedWithUnpaidBills.length === 0 ? (
                <div className="border-divider grid justify-items-center gap-1.5 border-t px-4 py-10 text-center">
                  <h3 className="text-base font-bold">No active tenants yet</h3>
                  <p className="text-muted-foreground max-w-md text-sm">
                    Once you confirm a reserved renter&apos;s move-in, they will
                    appear here.
                  </p>
                </div>
              ) : filteredTenants.length === 0 &&
                filteredEndedWithUnpaidBills.length === 0 ? (
                <div className="border-divider grid justify-items-center gap-1.5 border-t px-4 py-10 text-center">
                  <h3 className="text-base font-bold">No matching renters</h3>
                  <p className="text-muted-foreground text-sm">
                    Try a different name or property.
                  </p>
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className={secondaryBtn + " mt-2"}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {filteredTenants.length > 0 && (
                    <div
                      className={
                        viewMode === "grid"
                          ? "grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-3 px-4 pb-4"
                          : "divide-divider border-divider grid divide-y border-t"
                      }
                    >
                      {filteredTenants.map((tenant) => (
                        <BookingRenterCard
                          key={tenant.id}
                          booking={tenant}
                          viewMode={viewMode}
                          actions={
                            <>
                              <BillsButton
                                booking={tenant}
                                onOpen={() =>
                                  setSelectedBillsBookingId(tenant.id)
                                }
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  openBookingDialog("end_stay", tenant)
                                }
                                className={secondaryBtn}
                              >
                                End stay
                              </button>
                            </>
                          }
                        />
                      ))}
                    </div>
                  )}

                  {filteredEndedWithUnpaidBills.length > 0 && (
                    <div className="border-divider border-t px-4 py-4">
                      <div className="mb-3 space-y-0.5">
                        <h3 className="text-foreground text-sm font-bold">
                          Ended, still owes
                        </h3>
                        <p className="text-muted-foreground text-xs">
                          Completed or cancelled stays with unpaid bills — you
                          can still settle, edit, or void existing bills.
                        </p>
                      </div>
                      <div
                        className={
                          viewMode === "grid"
                            ? "grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-3"
                            : "divide-divider border-divider grid divide-y rounded-lg border"
                        }
                      >
                        {filteredEndedWithUnpaidBills.map((endedBooking) => (
                          <BookingRenterCard
                            key={endedBooking.id}
                            booking={endedBooking}
                            viewMode={viewMode}
                            actions={
                              <BillsButton
                                booking={endedBooking}
                                onOpen={() =>
                                  setSelectedBillsBookingId(endedBooking.id)
                                }
                              />
                            }
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Tab 3: Interested Renters */}
          {activeTab === "interested" && (
            <div role="tabpanel" aria-label="Interested">
              {interestedRenters.length === 0 ? (
                <div className="border-divider grid justify-items-center gap-1.5 border-t px-4 py-10 text-center">
                  <h3 className="text-base font-bold">
                    No interested renters yet
                  </h3>
                  <p className="text-muted-foreground max-w-md text-sm">
                    Renters who have requested or scheduled a visit will appear
                    here.
                  </p>
                </div>
              ) : filteredInterested.length === 0 ? (
                <div className="border-divider grid justify-items-center gap-1.5 border-t px-4 py-10 text-center">
                  <h3 className="text-base font-bold">No matching renters</h3>
                  <p className="text-muted-foreground text-sm">
                    Try a different name or property.
                  </p>
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className={secondaryBtn + " mt-2"}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className={
                    viewMode === "grid"
                      ? "grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-3 px-4 pb-4"
                      : "divide-divider border-divider grid divide-y border-t"
                  }
                >
                  {filteredInterested.map((prospect) => (
                    <article
                      key={prospect.id}
                      className={
                        viewMode === "grid"
                          ? "border-divider grid gap-2.5 rounded-[9px] border p-3.5"
                          : "grid grid-cols-1 items-center gap-3 px-4 py-3.5 md:grid-cols-[minmax(140px,1.1fr)_minmax(120px,0.9fr)_auto]"
                      }
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="bg-accent text-accent-foreground grid size-[34px] shrink-0 place-items-center rounded-full text-xs font-bold"
                          aria-hidden="true"
                        >
                          {getInitials(prospect.renter.fullName)}
                        </span>
                        <div className="min-w-0">
                          <h2 className="truncate text-sm font-bold">
                            {prospect.renter.fullName}
                          </h2>
                          <p className="text-muted-foreground truncate text-xs">
                            {prospect.listing.title}
                          </p>
                        </div>
                      </div>

                      <div className="grid gap-1 text-xs">
                        <span
                          className={`inline-flex w-max rounded-[5px] px-2 py-0.5 text-[0.74rem] font-bold ${
                            prospect.status === "confirmed"
                              ? "bg-good-bg text-good"
                              : "bg-warn-bg text-warn"
                          }`}
                        >
                          {prospect.status === "confirmed"
                            ? "Confirmed"
                            : "Pending"}
                        </span>
                        <div className="text-muted-foreground tabular-nums">
                          {formatDate(prospect.visitDate)} ·{" "}
                          {formatTime12(prospect.startTime)}–
                          {formatTime12(prospect.endTime)} ({prospect.attendees}
                          )
                        </div>
                      </div>

                      {(prospect.renter.contactNumber ||
                        prospect.renter.email) && (
                        <div className="flex flex-wrap items-center gap-2">
                          {prospect.renter.contactNumber && (
                            <a
                              href={`tel:${prospect.renter.contactNumber}`}
                              className={secondaryBtn}
                            >
                              <Phone className="size-3.5" aria-hidden="true" />
                              <span>Phone</span>
                            </a>
                          )}
                          {prospect.renter.email && (
                            <a
                              href={`mailto:${prospect.renter.email}`}
                              className={secondaryBtn}
                            >
                              <Mail className="size-3.5" aria-hidden="true" />
                              <span>Email</span>
                            </a>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Single shared confirmation dialog rendered outside cards (#363) */}
      <AlertDialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open && !saving) {
            setPendingAction(null);
            setActionError(null);
          }
        }}
      >
        <AlertDialogContent className="border-divider bg-surface text-foreground gap-0 rounded-[13px] border p-5 shadow-2xl sm:max-w-[480px]">
          {pendingAction &&
            (() => {
              const config = ACTION_DIALOG_CONFIG[pendingAction.kind];
              return (
                <>
                  <AlertDialogTitle className="text-lg font-bold">
                    {config.title}
                  </AlertDialogTitle>
                  <AlertDialogDescription className="text-muted-foreground mt-2 text-sm">
                    {config.description(
                      pendingAction.booking.renter.fullName,
                      pendingAction.booking.listing.title,
                    )}
                  </AlertDialogDescription>

                  {actionError && (
                    <div
                      role="alert"
                      className="bg-danger-bg text-danger mt-3 flex items-start gap-2 rounded-lg px-3 py-2.5 text-xs font-medium"
                    >
                      <AlertCircle
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <p>{actionError}</p>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                    <AlertDialogCancel
                      variant="ghost"
                      disabled={saving}
                      className={secondaryBtn}
                    >
                      {config.closeLabel}
                    </AlertDialogCancel>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleConfirmBookingAction}
                      className={`focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3.5 text-[0.81rem] font-bold transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11 ${config.confirmClassName}`}
                    >
                      {saving && <Loader2 className="size-3.5 animate-spin" />}
                      <span>{config.confirmLabel}</span>
                    </button>
                  </div>
                </>
              );
            })()}
        </AlertDialogContent>
      </AlertDialog>
      {/* Tenant Bills Slide-Over (#384) */}
      {selectedBillsBooking && (
        <TenantBillsSheet
          open={true}
          onOpenChange={(next) => {
            if (!next) setSelectedBillsBookingId(null);
          }}
          bookingId={selectedBillsBooking.id}
          renterName={selectedBillsBooking.renter.fullName}
          listingTitle={selectedBillsBooking.listing.title}
          canAddBills={
            selectedBillsBooking.status === "reserved" ||
            selectedBillsBooking.status === "active"
          }
          bills={selectedBillsBooking.bills}
          onAddBill={handleAddBill}
          onEditBill={handleEditBill}
          onMarkPaid={handleMarkPaid}
          onUndoBill={handleUndoBill}
          onVoidBill={handleVoidBill}
        />
      )}
    </div>
  );
}

function BillsButton({
  booking,
  onOpen,
}: {
  booking: LandlordTenantRecord;
  onOpen: () => void;
}) {
  const summary = summarizeBills(booking.bills);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-[0.81rem] font-bold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11"
    >
      <Receipt className="size-3.5" aria-hidden="true" />
      <span>Bills</span>
      {summary.overdueCount > 0 ? (
        <span className="rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[11px] font-bold text-rose-700 tabular-nums dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {summary.overdueCount} overdue
        </span>
      ) : (
        summary.unpaidCount > 0 && (
          <span className="bg-subtle text-muted-foreground rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
            {summary.unpaidCount}
          </span>
        )
      )}
    </button>
  );
}

function BookingRenterCard({
  booking,
  viewMode,
  actions,
}: {
  booking: LandlordTenantRecord;
  viewMode: ViewMode;
  actions: ReactNode;
}) {
  const badgeClasses =
    booking.status === "active"
      ? "bg-good-bg text-good"
      : booking.status === "reserved"
        ? "bg-accent text-accent-foreground"
        : "bg-subtle text-muted-foreground";
  const contactBtn =
    "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors focus-visible:outline-2";

  return (
    <article
      className={
        viewMode === "grid"
          ? "border-divider grid gap-2.5 rounded-[9px] border p-3.5"
          : "grid grid-cols-1 items-center gap-3 px-4 py-3.5 lg:grid-cols-[minmax(150px,1.1fr)_minmax(150px,0.9fr)_auto]"
      }
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className="bg-accent text-accent-foreground grid size-[34px] shrink-0 place-items-center rounded-full text-xs font-bold"
          aria-hidden="true"
        >
          {getInitials(booking.renter.fullName)}
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold">
            {booking.renter.fullName}
          </h2>
          <p className="text-muted-foreground truncate text-xs">
            {booking.listing.title}
          </p>
        </div>
      </div>

      <div className="grid gap-1 text-xs">
        <span
          className={`inline-flex w-max rounded-[5px] px-2 py-0.5 text-[0.74rem] font-bold ${badgeClasses}`}
        >
          {BOOKING_STATUS_LABELS[booking.status]}
        </span>
        <div className="text-muted-foreground tabular-nums">
          Booked {formatBookedDate(booking.bookedAt)} ·{" "}
          {formatPeso(booking.listing.monthlyRent)}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {booking.renter.contactNumber && (
          <a
            href={`tel:${booking.renter.contactNumber}`}
            className={contactBtn}
          >
            <Phone className="size-3.5" aria-hidden="true" />
            <span>Phone</span>
          </a>
        )}
        {booking.renter.email && (
          <a href={`mailto:${booking.renter.email}`} className={contactBtn}>
            <Mail className="size-3.5" aria-hidden="true" />
            <span>Email</span>
          </a>
        )}
        {actions}
      </div>
    </article>
  );
}
