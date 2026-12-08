"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookmarkCheck,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  LayoutGrid,
  List,
  Loader2,
  LogOut,
  Mail,
  Phone,
  Search,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  AlertDialog,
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
  cancelReservationAction,
  confirmMoveInAction,
  endStayAction,
} from "@/app/dashboard/landlord/renter-management/actions";
import type {
  InterestedRenterRecord,
  LandlordTenantRecord,
} from "@/lib/renters/load-landlord-renters";
import type { UpdateBookingStatusResult } from "@/lib/update-booking-status";

interface LandlordRentersViewProps {
  reservedRenters: LandlordTenantRecord[];
  tenants: LandlordTenantRecord[];
  interestedRenters: InterestedRenterRecord[];
  loadError: boolean;
  verificationBanner?: ReactNode;
}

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
};

const ACTION_DIALOG_CONFIG: Record<
  BookingActionKind,
  {
    title: string;
    confirmLabel: string;
    closeLabel: string;
    confirmClassName: string;
    iconBgClassName: string;
    description: (renterName: string, listingTitle: string) => ReactNode;
    run: (bookingId: string) => Promise<UpdateBookingStatusResult>;
  }
> = {
  confirm_move_in: {
    title: "Confirm Move-In?",
    confirmLabel: "Confirm Move-In",
    closeLabel: "Cancel",
    confirmClassName: "bg-emerald-600 text-white hover:bg-emerald-700",
    iconBgClassName:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    description: (renterName, listingTitle) => (
      <>
        Confirm that{" "}
        <strong className="text-zinc-800 dark:text-zinc-200">
          {renterName}
        </strong>{" "}
        has moved into{" "}
        <strong className="text-zinc-800 dark:text-zinc-200">
          {listingTitle}
        </strong>
        . This moves them to Current Tenants and the listing&apos;s room count
        won&apos;t change.
      </>
    ),
    run: (bookingId) => confirmMoveInAction({ bookingId }),
  },
  cancel_reservation: {
    title: "Cancel Reservation?",
    confirmLabel: "Cancel Reservation",
    closeLabel: "Keep Reservation",
    confirmClassName: "bg-rose-600 text-white hover:bg-rose-700",
    iconBgClassName:
      "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
    description: (renterName, listingTitle) => (
      <>
        Cancel{" "}
        <strong className="text-zinc-800 dark:text-zinc-200">
          {renterName}
        </strong>
        &apos;s reservation for{" "}
        <strong className="text-zinc-800 dark:text-zinc-200">
          {listingTitle}
        </strong>
        ? 1 room will be given back to the listing, and this cannot be undone.
      </>
    ),
    run: (bookingId) => cancelReservationAction({ bookingId }),
  },
  end_stay: {
    title: "End Stay?",
    confirmLabel: "End Stay",
    closeLabel: "Cancel",
    confirmClassName: "bg-amber-600 text-white hover:bg-amber-700",
    iconBgClassName:
      "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    description: (renterName, listingTitle) => (
      <>
        End{" "}
        <strong className="text-zinc-800 dark:text-zinc-200">
          {renterName}
        </strong>
        &apos;s stay at{" "}
        <strong className="text-zinc-800 dark:text-zinc-200">
          {listingTitle}
        </strong>
        ? 1 room will be given back to the listing, and they will move out of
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
  interestedRenters,
  loadError,
  verificationBanner,
}: LandlordRentersViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>("reserved");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("all");
  const [pendingAction, setPendingAction] =
    useState<PendingBookingAction | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  const occupiedPropertyCount = useMemo(
    () => new Set(tenants.map((t) => t.listingId)).size,
    [tenants],
  );

  const propertyOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of reservedRenters) {
      map.set(r.listingId, r.listing.title);
    }
    for (const t of tenants) {
      map.set(t.listingId, t.listing.title);
    }
    for (const r of interestedRenters) {
      map.set(r.listingId, r.listing.title);
    }
    return Array.from(map.entries())
      .map(([id, title]) => ({ id, title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [reservedRenters, tenants, interestedRenters]);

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

  return (
    <div className="flex min-h-full flex-col gap-6">
      {/* Breadcrumbs & Header */}
      <div className="space-y-1.5">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400"
        >
          <Link
            href="/dashboard/landlord"
            className="hover:text-zinc-900 dark:hover:text-zinc-200"
          >
            Landlord
          </Link>
          <span>/</span>
          <span className="font-semibold text-purple-600 dark:text-purple-400">
            Renter Management
          </span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">
              Renter Management
            </h1>
            {!loadError && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700 dark:border-purple-900/60 dark:bg-purple-950/50 dark:text-purple-200">
                <span className="h-1.5 w-1.5 rounded-full bg-purple-600 dark:bg-purple-400" />
                {tenants.length} {tenants.length === 1 ? "Tenant" : "Tenants"}
              </span>
            )}
          </div>
          {!loadError && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              <Building2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {occupiedPropertyCount}{" "}
              {occupiedPropertyCount === 1
                ? "Occupied Property"
                : "Occupied Properties"}
            </span>
          )}
        </div>
      </div>

      {/* Verification Banner below header (for unverified/pending landlords) */}
      {verificationBanner}

      {/* Load Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            Couldn&apos;t load renter records. Please refresh the page to try
            again.
          </p>
        </div>
      )}

      {/* Pill Filter / Tab Bar + Search & View Toggle */}
      {!loadError && (
        <div className="flex flex-1 flex-col gap-4">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                Filter by Category / Metric
              </span>
              <span className="font-semibold text-purple-600 dark:text-purple-400">
                Viewing:{" "}
                {activeTab === "reserved"
                  ? `Reserved (${filteredReserved.length})`
                  : activeTab === "tenants"
                    ? `Current Tenants (${filteredTenants.length})`
                    : `Interested Renters (${filteredInterested.length})`}
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Renter categories"
              className="flex flex-wrap gap-2.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "reserved"}
                onClick={() => setActiveTab("reserved")}
                className={`inline-flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition-all ${
                  activeTab === "reserved"
                    ? "border-purple-600 bg-purple-600 text-white shadow-sm"
                    : "border-purple-200 bg-white text-purple-700 hover:border-purple-300 hover:bg-purple-50/50 dark:border-purple-900/60 dark:bg-zinc-900 dark:text-purple-300 dark:hover:bg-purple-950/30"
                }`}
              >
                <span>Reserved</span>
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold ${
                    activeTab === "reserved"
                      ? "bg-white text-purple-700"
                      : "bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-200"
                  }`}
                >
                  {reservedRenters.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "tenants"}
                onClick={() => setActiveTab("tenants")}
                className={`inline-flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition-all ${
                  activeTab === "tenants"
                    ? "border-purple-600 bg-purple-600 text-white shadow-sm"
                    : "border-purple-200 bg-white text-purple-700 hover:border-purple-300 hover:bg-purple-50/50 dark:border-purple-900/60 dark:bg-zinc-900 dark:text-purple-300 dark:hover:bg-purple-950/30"
                }`}
              >
                <span>Current Tenants</span>
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold ${
                    activeTab === "tenants"
                      ? "bg-white text-purple-700"
                      : "bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-200"
                  }`}
                >
                  {tenants.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "interested"}
                onClick={() => setActiveTab("interested")}
                className={`inline-flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition-all ${
                  activeTab === "interested"
                    ? "border-purple-600 bg-purple-600 text-white shadow-sm"
                    : "border-purple-200 bg-white text-purple-700 hover:border-purple-300 hover:bg-purple-50/50 dark:border-purple-900/60 dark:bg-zinc-900 dark:text-purple-300 dark:hover:bg-purple-950/30"
                }`}
              >
                <span>Interested Renters</span>
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold ${
                    activeTab === "interested"
                      ? "bg-white text-purple-700"
                      : "bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-200"
                  }`}
                >
                  {interestedRenters.length}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {/* Search */}
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by renter name or property title..."
                aria-label="Search by renter name or property title"
                className="h-10 w-full rounded-2xl border border-zinc-200 bg-white pr-9 pl-10 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-purple-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {propertyOptions.length > 0 && (
                <Select
                  value={selectedPropertyId}
                  onValueChange={setSelectedPropertyId}
                >
                  <SelectTrigger
                    aria-label="Filter by property"
                    className="h-10 w-full rounded-2xl sm:w-52"
                  >
                    <SelectValue placeholder="All Properties" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Properties</SelectItem>
                    {propertyOptions.map((prop) => (
                      <SelectItem key={prop.id} value={prop.id}>
                        {prop.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {/* Grid / List View Toggle */}
              <div
                role="group"
                aria-label="View mode"
                className="inline-flex shrink-0 rounded-2xl border border-zinc-200 bg-zinc-100/80 p-1 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === "grid"}
                  aria-label="Grid view"
                  onClick={() => setViewMode("grid")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === "grid"
                      ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Grid
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "list"}
                  aria-label="List view"
                  onClick={() => setViewMode("list")}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === "list"
                      ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  List
                </button>
              </div>
            </div>
          </div>

          {/* Tab 1: Reserved */}
          {activeTab === "reserved" && (
            <div
              role="tabpanel"
              aria-label="Reserved"
              className="flex flex-1 flex-col"
            >
              {reservedRenters.length === 0 ? (
                <div className="flex min-h-[340px] w-full flex-1 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-zinc-300 bg-zinc-50/50 p-12 text-center dark:border-zinc-700 dark:bg-zinc-900/30">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-100 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400">
                    <BookmarkCheck className="h-6 w-6" />
                  </div>
                  <p className="mt-4 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
                    No reserved rooms yet. When a renter clicks Confirm
                    Reservation on one of your properties, they will appear here
                    until they move in.
                  </p>
                </div>
              ) : filteredReserved.length === 0 ? (
                <div className="flex min-h-[340px] w-full flex-1 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-zinc-300 bg-zinc-50/50 p-12 text-center dark:border-zinc-700 dark:bg-zinc-900/30">
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    No reservations match your current search or property
                    filter.
                  </p>
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-3 inline-flex items-center rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className={
                    viewMode === "grid"
                      ? "grid grid-cols-1 gap-4 md:grid-cols-2"
                      : "flex flex-col gap-2.5"
                  }
                >
                  {filteredReserved.map((booking) => (
                    <BookingRenterCard
                      key={booking.id}
                      booking={booking}
                      viewMode={viewMode}
                      actions={
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              openBookingDialog("confirm_move_in", booking)
                            }
                            className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Confirm Move-In</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openBookingDialog("cancel_reservation", booking)
                            }
                            className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Cancel Reservation</span>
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
            <div
              role="tabpanel"
              aria-label="Current Tenants"
              className="flex flex-1 flex-col"
            >
              {tenants.length === 0 ? (
                <div className="flex min-h-[340px] w-full flex-1 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-zinc-300 bg-zinc-50/50 p-12 text-center dark:border-zinc-700 dark:bg-zinc-900/30">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-100 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400">
                    <Users className="h-6 w-6" />
                  </div>
                  <p className="mt-4 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
                    No active tenants yet. Once you confirm a reserved
                    renter&apos;s move-in, they will appear here.
                  </p>
                </div>
              ) : filteredTenants.length === 0 ? (
                <div className="flex min-h-[340px] w-full flex-1 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-zinc-300 bg-zinc-50/50 p-12 text-center dark:border-zinc-700 dark:bg-zinc-900/30">
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    No tenants match your current search or property filter.
                  </p>
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-3 inline-flex items-center rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className={
                    viewMode === "grid"
                      ? "grid grid-cols-1 gap-4 md:grid-cols-2"
                      : "flex flex-col gap-2.5"
                  }
                >
                  {filteredTenants.map((tenant) => (
                    <BookingRenterCard
                      key={tenant.id}
                      booking={tenant}
                      viewMode={viewMode}
                      actions={
                        <button
                          type="button"
                          onClick={() => openBookingDialog("end_stay", tenant)}
                          className="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>End Stay</span>
                        </button>
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Interested Renters */}
          {activeTab === "interested" && (
            <div
              role="tabpanel"
              aria-label="Interested Renters"
              className="flex flex-1 flex-col"
            >
              {interestedRenters.length === 0 ? (
                <div className="flex min-h-[340px] w-full flex-1 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-zinc-300 bg-zinc-50/50 p-12 text-center dark:border-zinc-700 dark:bg-zinc-900/30">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-100 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400">
                    <Calendar className="h-6 w-6" />
                  </div>
                  <p className="mt-4 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
                    No interested renters yet. Renters who have requested or
                    scheduled a visit will appear here.
                  </p>
                </div>
              ) : filteredInterested.length === 0 ? (
                <div className="flex min-h-[340px] w-full flex-1 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-zinc-300 bg-zinc-50/50 p-12 text-center dark:border-zinc-700 dark:bg-zinc-900/30">
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    No interested renters match your current search or property
                    filter.
                  </p>
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-3 inline-flex items-center rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className={
                    viewMode === "grid"
                      ? "grid grid-cols-1 gap-4 md:grid-cols-2"
                      : "flex flex-col gap-2.5"
                  }
                >
                  {filteredInterested.map((prospect) =>
                    viewMode === "list" ? (
                      <article
                        key={prospect.id}
                        className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-xs lg:flex-row lg:items-center lg:justify-between lg:gap-4 dark:border-zinc-800 dark:bg-zinc-900"
                      >
                        <div className="flex min-w-0 items-center gap-3 lg:flex-1">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                            {getInitials(prospect.renter.fullName)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                {prospect.renter.fullName}
                              </h2>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  prospect.status === "confirmed"
                                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                                }`}
                              >
                                {prospect.status === "confirmed"
                                  ? "Confirmed Visit"
                                  : "Pending Visit"}
                              </span>
                            </div>
                            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                              {prospect.listing.title}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {formatDate(prospect.visitDate)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-zinc-400" />
                            {formatTime12(prospect.startTime)} –{" "}
                            {formatTime12(prospect.endTime)} (
                            {prospect.attendees})
                          </span>
                        </div>

                        {(prospect.renter.contactNumber ||
                          prospect.renter.email) && (
                          <div className="flex flex-wrap items-center gap-2">
                            {prospect.renter.contactNumber && (
                              <a
                                href={`tel:${prospect.renter.contactNumber}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                              >
                                <Phone className="h-3.5 w-3.5 text-zinc-400" />
                                {prospect.renter.contactNumber}
                              </a>
                            )}
                            {prospect.renter.email && (
                              <a
                                href={`mailto:${prospect.renter.email}`}
                                className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                              >
                                <Mail className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                                <span className="truncate">
                                  {prospect.renter.email}
                                </span>
                              </a>
                            )}
                          </div>
                        )}
                      </article>
                    ) : (
                      <article
                        key={prospect.id}
                        className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                              {getInitials(prospect.renter.fullName)}
                            </div>
                            <div className="min-w-0">
                              <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                {prospect.renter.fullName}
                              </h2>
                              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                {prospect.listing.title}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              prospect.status === "confirmed"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                            }`}
                          >
                            {prospect.status === "confirmed"
                              ? "Confirmed Visit"
                              : "Pending Visit"}
                          </span>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-zinc-50 p-3 text-xs dark:bg-zinc-800/60">
                          <div>
                            <span className="text-zinc-500 dark:text-zinc-400">
                              Visit Date
                            </span>
                            <p className="mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
                              {formatDate(prospect.visitDate)}
                            </p>
                          </div>
                          <div>
                            <span className="text-zinc-500 dark:text-zinc-400">
                              Time &amp; Attendees
                            </span>
                            <p className="mt-0.5 flex items-center gap-1 font-semibold text-zinc-900 dark:text-zinc-100">
                              <Clock className="h-3 w-3 shrink-0 text-zinc-400" />
                              <span>
                                {formatTime12(prospect.startTime)} –{" "}
                                {formatTime12(prospect.endTime)} (
                                {prospect.attendees})
                              </span>
                            </p>
                          </div>
                        </div>

                        {prospect.message && (
                          <p className="mt-3 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
                            &ldquo;{prospect.message}&rdquo;
                          </p>
                        )}

                        {(prospect.renter.contactNumber ||
                          prospect.renter.email) && (
                          <div className="mt-4 flex flex-wrap gap-2">
                            {prospect.renter.contactNumber && (
                              <a
                                href={`tel:${prospect.renter.contactNumber}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                              >
                                <Phone className="h-3.5 w-3.5 text-zinc-400" />
                                {prospect.renter.contactNumber}
                              </a>
                            )}
                            {prospect.renter.email && (
                              <a
                                href={`mailto:${prospect.renter.email}`}
                                className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                              >
                                <Mail className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                                <span className="truncate">
                                  {prospect.renter.email}
                                </span>
                              </a>
                            )}
                          </div>
                        )}
                      </article>
                    ),
                  )}
                </div>
              )}
            </div>
          )}
        </div>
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
        <AlertDialogContent
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            cancelBtnRef.current?.focus();
          }}
          className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl sm:max-w-md dark:border-zinc-800 dark:bg-zinc-900"
        >
          {pendingAction &&
            (() => {
              const config = ACTION_DIALOG_CONFIG[pendingAction.kind];
              const ActionIcon =
                pendingAction.kind === "confirm_move_in"
                  ? CheckCircle2
                  : pendingAction.kind === "cancel_reservation"
                    ? XCircle
                    : LogOut;

              return (
                <>
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${config.iconBgClassName}`}
                    >
                      <ActionIcon className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <AlertDialogTitle className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                        {config.title}
                      </AlertDialogTitle>
                      <AlertDialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                        {config.description(
                          pendingAction.booking.renter.fullName,
                          pendingAction.booking.listing.title,
                        )}
                      </AlertDialogDescription>
                    </div>
                  </div>

                  {actionError && (
                    <div
                      role="alert"
                      className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <p>{actionError}</p>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      ref={cancelBtnRef}
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setPendingAction(null);
                        setActionError(null);
                      }}
                      className="h-9 rounded-xl px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    >
                      {config.closeLabel}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleConfirmBookingAction}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold shadow-xs disabled:opacity-50 ${config.confirmClassName}`}
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ActionIcon className="h-3.5 w-3.5" />
                      )}
                      <span>{config.confirmLabel}</span>
                    </button>
                  </div>
                </>
              );
            })()}
        </AlertDialogContent>
      </AlertDialog>
    </div>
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
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
      : "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-200";

  if (viewMode === "list") {
    return (
      <article className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-xs lg:flex-row lg:items-center lg:justify-between lg:gap-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex min-w-0 items-center gap-3 lg:flex-1">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-100 text-xs font-bold text-purple-700 dark:bg-purple-950/60 dark:text-purple-200">
            {getInitials(booking.renter.fullName)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {booking.renter.fullName}
              </h2>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeClasses}`}
              >
                {BOOKING_STATUS_LABELS[booking.status]}
              </span>
            </div>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
              {booking.listing.title}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {formatPeso(booking.listing.monthlyRent)}
          </span>
          <span>Booked {formatBookedDate(booking.bookedAt)}</span>
        </div>

        {(booking.renter.contactNumber || booking.renter.email) && (
          <div className="flex flex-wrap items-center gap-2">
            {booking.renter.contactNumber && (
              <a
                href={`tel:${booking.renter.contactNumber}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Phone className="h-3.5 w-3.5 text-zinc-400" />
                {booking.renter.contactNumber}
              </a>
            )}
            {booking.renter.email && (
              <a
                href={`mailto:${booking.renter.email}`}
                className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Mail className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                <span className="truncate">{booking.renter.email}</span>
              </a>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </article>
    );
  }

  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-100 text-xs font-bold text-purple-700 dark:bg-purple-950/60 dark:text-purple-200">
            {getInitials(booking.renter.fullName)}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {booking.renter.fullName}
            </h2>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
              {booking.listing.title}
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClasses}`}
        >
          {BOOKING_STATUS_LABELS[booking.status]}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-zinc-50 p-3 text-xs dark:bg-zinc-800/60">
        <div>
          <span className="text-zinc-500 dark:text-zinc-400">Monthly Rent</span>
          <p className="mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
            {formatPeso(booking.listing.monthlyRent)}
          </p>
        </div>
        <div>
          <span className="text-zinc-500 dark:text-zinc-400">Booked On</span>
          <p className="mt-0.5 font-semibold text-zinc-900 dark:text-zinc-100">
            {formatBookedDate(booking.bookedAt)}
          </p>
        </div>
      </div>

      {(booking.renter.contactNumber || booking.renter.email) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {booking.renter.contactNumber && (
            <a
              href={`tel:${booking.renter.contactNumber}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Phone className="h-3.5 w-3.5 text-zinc-400" />
              {booking.renter.contactNumber}
            </a>
          )}
          {booking.renter.email && (
            <a
              href={`mailto:${booking.renter.email}`}
              className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Mail className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span className="truncate">{booking.renter.email}</span>
            </a>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
        {actions}
      </div>
    </article>
  );
}
