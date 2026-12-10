"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mail,
  Phone,
  Search,
  X,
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
  completeVisitRequestAction,
  confirmVisitRequestAction,
  declineVisitRequestAction,
  markVisitNoShowAction,
} from "@/app/dashboard/landlord/visit-requests/actions";
import {
  canMarkCompleted,
  canTransitionVisitStatus,
  isUnansweredPassedVisit,
} from "@/lib/visit-status";
import {
  MAX_DECLINE_REASON_LENGTH,
  declineVisitSchema,
} from "@/lib/validations/visit-request";
import type { LandlordVisitAvailability } from "@/lib/visit-availability";
import type { LandlordVisitRequest } from "@/types/visit-request";
import { VisitAvailabilityForm } from "./VisitAvailabilityForm";

const VISIT_TABS = [
  { value: "all", label: "All requests" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "no_show", label: "No-show" },
  { value: "declined", label: "Declined" },
  { value: "cancelled", label: "Cancelled" },
] as const;

const STATUS_BADGE: Record<
  LandlordVisitRequest["status"],
  { label: string; className: string }
> = {
  pending: { label: "Pending", className: "bg-warn-bg text-warn" },
  confirmed: { label: "Confirmed", className: "bg-good-bg text-good" },
  completed: { label: "Completed", className: "bg-good-bg text-good" },
  no_show: { label: "No-show", className: "bg-subtle text-muted-foreground" },
  declined: { label: "Declined", className: "bg-warn-bg text-warn" },
  cancelled: {
    label: "Cancelled",
    className: "bg-subtle text-muted-foreground",
  },
};

type VisitTab = (typeof VISIT_TABS)[number]["value"];

interface LandlordVisitRequestsViewProps {
  initialRequests: LandlordVisitRequest[];
  /** When true, renders an error alert banner instead of empty state. */
  loadError?: boolean;
  /** Saved visiting hours from landlord_visit_availability, or null if not set. */
  initialAvailability?: LandlordVisitAvailability | null;
  /** When true, renders a load error state inside the availability form. */
  availabilityLoadError?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "R";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatShortVisitDate(visitDate: string): string {
  const parsed = new Date(`${visitDate}T00:00:00+08:00`);
  if (Number.isNaN(parsed.getTime())) return visitDate;
  return parsed.toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
  });
}

function formatVisitDate(visitDate: string): string {
  const parsed = new Date(`${visitDate}T00:00:00+08:00`);
  if (Number.isNaN(parsed.getTime())) return visitDate;
  return parsed.toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    weekday: "short",
  });
}

function formatTime12h(time: string): string {
  const [hStr, mStr] = time.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}

export default function LandlordVisitRequestsView({
  initialRequests,
  loadError = false,
  initialAvailability = null,
  availabilityLoadError = false,
}: LandlordVisitRequestsViewProps) {
  const router = useRouter();
  const requests = initialRequests;

  const [activeTab, setActiveTab] = useState<VisitTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("all");
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
    null,
  );
  const [showAvailability, setShowAvailability] = useState(false);
  const [isAvailabilityDirty, setIsAvailabilityDirty] = useState(false);
  const [discardAvailabilityOpen, setDiscardAvailabilityOpen] = useState(false);
  const discardCancelRef = useRef<HTMLButtonElement>(null);

  // Action state (#111 / #123)
  const [savingId, setSavingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmingRequest, setConfirmingRequest] =
    useState<LandlordVisitRequest | null>(null);
  const [completingRequest, setCompletingRequest] =
    useState<LandlordVisitRequest | null>(null);
  const [noShowRequest, setNoShowRequest] =
    useState<LandlordVisitRequest | null>(null);
  const [decliningRequest, setDecliningRequest] =
    useState<LandlordVisitRequest | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [declineError, setDeclineError] = useState<string | null>(null);

  const confirmCancelRef = useRef<HTMLButtonElement>(null);
  const completeCancelRef = useRef<HTMLButtonElement>(null);
  const noShowCancelRef = useRef<HTMLButtonElement>(null);
  const declineCancelRef = useRef<HTMLButtonElement>(null);

  const tabCounts: Record<VisitTab, number> = {
    all: requests.length,
    pending: requests.filter((r) => r.status === "pending").length,
    confirmed: requests.filter((r) => r.status === "confirmed").length,
    completed: requests.filter((r) => r.status === "completed").length,
    no_show: requests.filter((r) => r.status === "no_show").length,
    declined: requests.filter((r) => r.status === "declined").length,
    cancelled: requests.filter((r) => r.status === "cancelled").length,
  };

  const propertyOptions = Array.from(
    new Map(
      requests.map((r) => [r.listingId, r.listingTitle] as const),
    ).entries(),
  );

  const handleConfirmSlot = async () => {
    if (!confirmingRequest) return;
    setSavingId(confirmingRequest.id);
    setActionError(null);
    try {
      const result = await confirmVisitRequestAction({
        visitId: confirmingRequest.id,
      });
      if (result.ok) {
        setConfirmingRequest(null);
        setSelectedRequestId(null);
        router.refresh();
      } else {
        setConfirmingRequest(null);
        setSelectedRequestId(null);
        setActionError(result.message);
        if (result.reason === "already_answered") {
          router.refresh();
        }
      }
    } catch {
      setConfirmingRequest(null);
      setActionError(
        "We couldn't confirm this visit request. Please try again.",
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmCompleted = async () => {
    if (!completingRequest) return;
    setSavingId(completingRequest.id);
    setActionError(null);
    try {
      const result = await completeVisitRequestAction({
        visitId: completingRequest.id,
      });
      if (result.ok) {
        setCompletingRequest(null);
        router.refresh();
      } else {
        setActionError(result.message);
        setCompletingRequest(null);
        if (result.reason === "already_answered") {
          router.refresh();
        }
      }
    } catch {
      setActionError(
        "We couldn't mark this visit completed. Please try again.",
      );
      setCompletingRequest(null);
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmNoShow = async () => {
    if (!noShowRequest) return;
    setSavingId(noShowRequest.id);
    setActionError(null);
    try {
      const result = await markVisitNoShowAction({
        visitId: noShowRequest.id,
      });
      if (result.ok) {
        setNoShowRequest(null);
        router.refresh();
      } else {
        setActionError(result.message);
        setNoShowRequest(null);
        if (result.reason === "already_answered") {
          router.refresh();
        }
      }
    } catch {
      setActionError(
        "We couldn't mark this visit as no-show. Please try again.",
      );
      setNoShowRequest(null);
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmDecline = async () => {
    if (!decliningRequest) return;
    const validation = declineVisitSchema.safeParse({
      visitId: decliningRequest.id,
      reason: declineReason,
    });
    if (!validation.success) {
      setDeclineError(
        validation.error.issues[0]?.message ?? "Please check your reason.",
      );
      return;
    }

    setSavingId(decliningRequest.id);
    setDeclineError(null);
    setActionError(null);
    try {
      const result = await declineVisitRequestAction(validation.data);
      if (result.ok) {
        setDecliningRequest(null);
        setDeclineReason("");
        router.refresh();
      } else if (result.reason === "already_answered") {
        setDecliningRequest(null);
        setDeclineReason("");
        setActionError(result.message);
        router.refresh();
      } else {
        setDeclineError(result.message);
      }
    } catch {
      setDeclineError(
        "We couldn't decline this visit request. Please try again.",
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleAvailabilityToggle = () => {
    if (showAvailability && isAvailabilityDirty) {
      setDiscardAvailabilityOpen(true);
      return;
    }
    setShowAvailability((prev) => !prev);
  };

  const filtered = requests
    .filter((r) => {
      const matchesTab = activeTab === "all" ? true : r.status === activeTab;
      const matchesProp =
        propertyFilter === "all" || r.listingId === propertyFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        r.renterName.toLowerCase().includes(q) ||
        r.listingTitle.toLowerCase().includes(q) ||
        r.visitDate.includes(q) ||
        formatVisitDate(r.visitDate).toLowerCase().includes(q);
      return matchesTab && matchesProp && matchesSearch;
    })
    .sort((a, b) => {
      if (activeTab === "confirmed") {
        const dateCmp = a.visitDate.localeCompare(b.visitDate);
        return dateCmp !== 0 ? dateCmp : a.startTime.localeCompare(b.startTime);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

  const selectedRequest =
    requests.find((r) => r.id === selectedRequestId) ?? null;
  const currentFilteredIndex = selectedRequest
    ? filtered.findIndex((r) => r.id === selectedRequest.id)
    : -1;

  const navigateRenter = (direction: number) => {
    if (filtered.length === 0 || currentFilteredIndex === -1) return;
    let nextIndex = currentFilteredIndex + direction;
    if (nextIndex < 0) nextIndex = filtered.length - 1;
    if (nextIndex >= filtered.length) nextIndex = 0;
    setSelectedRequestId(filtered[nextIndex].id);
  };

  useEffect(() => {
    if (!selectedRequestId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedRequestId(null);
      } else if (e.key === "ArrowLeft") {
        navigateRenter(-1);
      } else if (e.key === "ArrowRight") {
        navigateRenter(1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const secondaryBtn =
    "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11";
  const primaryBtn =
    "border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11";
  const dialogContentClass =
    "border-divider bg-surface text-foreground gap-0 rounded-[13px] border p-5 shadow-2xl";

  const clearFilters = () => {
    setActiveTab("all");
    setSearchQuery("");
    setPropertyFilter("all");
  };

  return (
    <div className="grid w-full min-w-0 gap-4">
      <h1 className="sr-only">Visit requests</h1>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={handleAvailabilityToggle}
          className={secondaryBtn}
        >
          <CalendarDays className="size-4" aria-hidden="true" />
          <span>Manage availability</span>
          {!showAvailability &&
            !initialAvailability &&
            !availabilityLoadError && (
              <span className="bg-warn-bg text-warn ml-0.5 inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11px] font-bold">
                Needs setup
              </span>
            )}
        </button>
      </div>

      {showAvailability && (
        <VisitAvailabilityForm
          initialAvailability={initialAvailability}
          loadError={availabilityLoadError}
          onDirtyChange={setIsAvailabilityDirty}
          onClose={handleAvailabilityToggle}
        />
      )}

      {actionError && (
        <div
          role="alert"
          className="bg-danger-bg text-danger flex items-start justify-between gap-3 rounded-lg px-4 py-3 text-sm"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p>{actionError}</p>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="hover:bg-surface/40 cursor-pointer rounded-md p-1"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <section
        aria-label="Visit requests"
        className="border-divider bg-surface rounded-xl border"
      >
        <div
          role="group"
          aria-label="Filter visit requests by status"
          className="flex flex-wrap items-center gap-1.5 px-4 pt-3.5"
        >
          {VISIT_TABS.map((tab) => {
            const isActive = activeTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setActiveTab(tab.value)}
                aria-pressed={isActive}
                className={`focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[0.81rem] font-bold whitespace-nowrap transition-colors focus-visible:outline-2 pointer-coarse:min-h-11 ${
                  isActive
                    ? "border-brand bg-brand text-on-brand"
                    : "border-divider bg-surface text-foreground hover:bg-subtle"
                }`}
              >
                <span>{tab.label}</span>
                {!loadError && (
                  <span className="text-[0.72rem] tabular-nums opacity-80">
                    {tabCounts[tab.value]}
                  </span>
                )}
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
              aria-label="Search visit requests"
              placeholder="Search renter, property, or date"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-foreground placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent py-2 text-sm focus:outline-none pointer-coarse:text-base"
            />
            {searchQuery.length > 0 && (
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

          <Select value={propertyFilter} onValueChange={setPropertyFilter}>
            <SelectTrigger className="bg-surface min-h-[42px] w-full shrink-0 sm:w-[220px]">
              <SelectValue placeholder="All properties" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All properties</SelectItem>
              {propertyOptions.map(([id, title]) => (
                <SelectItem key={id} value={id}>
                  {title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {loadError ? (
          <div
            role="alert"
            className="bg-danger-bg text-danger m-4 flex items-start gap-2.5 rounded-lg px-4 py-3.5 text-sm"
          >
            <AlertCircle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold">Couldn&apos;t load visit requests</p>
              <p className="mt-0.5 text-xs opacity-90">
                Please refresh the page to try again.
              </p>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="border-divider grid justify-items-center gap-1.5 border-t px-4 py-10 text-center">
            <h3 className="text-base font-bold">No visit requests</h3>
            <p className="text-muted-foreground text-sm">
              {searchQuery || propertyFilter !== "all" || activeTab !== "all"
                ? "Try a different search or property."
                : "Visit requests from renters will appear here."}
            </p>
            {(searchQuery ||
              propertyFilter !== "all" ||
              activeTab !== "all") && (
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
          <div>
            <div
              aria-hidden="true"
              className="border-divider bg-background text-muted-foreground hidden grid-cols-[minmax(0,1fr)_minmax(0,1.33fr)_minmax(90px,0.6fr)_292px] items-center gap-2.5 border-t px-4 py-2 text-xs font-bold lg:grid"
            >
              <span>Renter</span>
              <span>Property and schedule</span>
              <span>Status</span>
              <span className="text-right">Actions</span>
            </div>
            <ul className="divide-divider border-divider divide-y border-t">
              {filtered.map((req) => {
                const allowMarkCompleted = canMarkCompleted(
                  req.status,
                  req.visitDate,
                  req.startTime,
                );
                const noResponse = isUnansweredPassedVisit(
                  req.status,
                  req.visitDate,
                  req.startTime,
                );
                const isSaving = savingId === req.id;
                const badge = STATUS_BADGE[req.status];

                return (
                  <li
                    key={req.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2.5 px-4 py-3.5 sm:grid-cols-[minmax(120px,0.75fr)_minmax(120px,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.33fr)_minmax(90px,0.6fr)_292px]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="bg-accent text-accent-foreground grid size-[34px] shrink-0 place-items-center rounded-full text-xs font-bold"
                        aria-hidden="true"
                      >
                        {getInitials(req.renterName)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold wrap-anywhere">
                          {req.renterName}
                        </div>
                        {req.renterOccupation && (
                          <div className="text-muted-foreground text-xs wrap-anywhere">
                            {req.renterOccupation}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="col-span-2 min-w-0 sm:col-span-1">
                      <div className="text-sm font-bold wrap-anywhere">
                        {req.listingTitle}
                      </div>
                      <div className="text-muted-foreground text-xs tabular-nums">
                        {formatShortVisitDate(req.visitDate)} ·{" "}
                        {formatTime12h(req.startTime)}–
                        {formatTime12h(req.endTime)}
                      </div>
                    </div>

                    <span
                      className={`col-start-2 row-start-1 inline-flex w-max items-center rounded-[5px] px-2 py-0.5 text-[0.74rem] font-bold sm:col-start-auto sm:row-start-auto ${badge.className}`}
                    >
                      {badge.label}
                    </span>

                    <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-3 lg:col-span-1 lg:justify-end">
                      {req.status === "pending" && (
                        <>
                          {noResponse ? (
                            <span className="text-muted-foreground text-xs">
                              Visit time passed
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => setConfirmingRequest(req)}
                              className={primaryBtn}
                            >
                              {isSaving && (
                                <Loader2 className="size-3.5 animate-spin" />
                              )}
                              Confirm
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => {
                              setDecliningRequest(req);
                              setDeclineReason("");
                              setDeclineError(null);
                            }}
                            className={secondaryBtn}
                          >
                            Decline
                          </button>
                        </>
                      )}

                      {req.status === "confirmed" && allowMarkCompleted && (
                        <>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => setCompletingRequest(req)}
                            className={primaryBtn}
                          >
                            Complete
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => setNoShowRequest(req)}
                            className={secondaryBtn}
                          >
                            No-show
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setSelectedRequestId(req.id)}
                        aria-label={"Details for " + req.renterName}
                        className={secondaryBtn}
                      >
                        Details
                        <ChevronRight className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Visit Details Dialog (matches prototype centered .app-dialog) */}
      {selectedRequest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="visit-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3"
        >
          <div
            className="fixed inset-0"
            onClick={() => setSelectedRequestId(null)}
            aria-hidden="true"
          />
          <div className="border-divider bg-surface text-foreground relative z-10 max-h-[calc(100dvh-32px)] w-full max-w-[520px] overflow-y-auto rounded-[13px] border p-5 shadow-2xl">
            <header className="mb-3 flex items-center justify-between gap-2">
              <h2 id="visit-detail-title" className="text-lg font-bold">
                Visit details
              </h2>
              <button
                type="button"
                onClick={() => setSelectedRequestId(null)}
                aria-label="Close dialog"
                className="border-divider hover:bg-subtle focus-visible:outline-ring grid size-9 cursor-pointer place-items-center rounded-lg border focus-visible:outline-2"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </header>

            <div className="grid gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="bg-accent text-accent-foreground grid size-[34px] shrink-0 place-items-center rounded-full text-xs font-bold"
                  aria-hidden="true"
                >
                  {getInitials(selectedRequest.renterName)}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold">
                    {selectedRequest.renterName}
                  </div>
                  {selectedRequest.renterOccupation && (
                    <div className="text-muted-foreground text-xs">
                      {selectedRequest.renterOccupation}
                    </div>
                  )}
                </div>
              </div>

              {(selectedRequest.renterPhone || selectedRequest.renterEmail) && (
                <div className="flex flex-wrap gap-2">
                  {selectedRequest.renterPhone && (
                    <a
                      href={`tel:${selectedRequest.renterPhone}`}
                      className={secondaryBtn}
                    >
                      <Phone className="size-3.5" aria-hidden="true" />
                      {selectedRequest.renterPhone}
                    </a>
                  )}
                  {selectedRequest.renterEmail && (
                    <a
                      href={`mailto:${selectedRequest.renterEmail}`}
                      className={secondaryBtn}
                    >
                      <Mail className="size-3.5" aria-hidden="true" />
                      {selectedRequest.renterEmail}
                    </a>
                  )}
                </div>
              )}

              <dl className="grid grid-cols-2 gap-2.5">
                <div className="border-divider rounded-[7px] border px-3 py-2.5">
                  <dt className="text-muted-foreground text-xs">
                    Visit schedule
                  </dt>
                  <dd className="mt-0.5 text-sm font-bold tabular-nums">
                    {formatVisitDate(selectedRequest.visitDate)}
                    <br />
                    {formatTime12h(selectedRequest.startTime)}–
                    {formatTime12h(selectedRequest.endTime)}
                  </dd>
                </div>
                <div className="border-divider rounded-[7px] border px-3 py-2.5">
                  <dt className="text-muted-foreground text-xs">Attendees</dt>
                  <dd className="mt-0.5 text-sm font-bold tabular-nums">
                    {selectedRequest.attendees}{" "}
                    {selectedRequest.attendees === 1 ? "person" : "people"}
                  </dd>
                </div>
                <div className="border-divider rounded-[7px] border px-3 py-2.5">
                  <dt className="text-muted-foreground text-xs">Property</dt>
                  <dd className="mt-0.5 text-sm font-bold">
                    {selectedRequest.listingTitle}
                  </dd>
                  {selectedRequest.listingAddress && (
                    <span className="text-muted-foreground text-xs">
                      {selectedRequest.listingAddress}
                    </span>
                  )}
                </div>
                <div className="border-divider rounded-[7px] border px-3 py-2.5">
                  <dt className="text-muted-foreground text-xs">
                    Monthly rent
                  </dt>
                  <dd className="mt-0.5 text-sm font-bold tabular-nums">
                    ₱{selectedRequest.monthlyRent.toLocaleString("en-PH")}
                  </dd>
                </div>
              </dl>

              {selectedRequest.message && (
                <div className="bg-subtle rounded-[7px] px-3 py-2.5 text-sm">
                  <strong className="block text-xs font-bold">
                    Renter message
                  </strong>
                  <p className="mt-1">{selectedRequest.message}</p>
                </div>
              )}

              {selectedRequest.declineReason && (
                <div className="bg-subtle rounded-[7px] px-3 py-2.5 text-sm">
                  <strong className="block text-xs font-bold">
                    Reason for declining
                  </strong>
                  <p className="mt-1">{selectedRequest.declineReason}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span
                  className={`inline-flex items-center rounded-[5px] px-2 py-0.5 text-[0.74rem] font-bold ${STATUS_BADGE[selectedRequest.status].className}`}
                >
                  {STATUS_BADGE[selectedRequest.status].label}
                </span>

                {selectedRequest.status === "pending" && (
                  <>
                    {isUnansweredPassedVisit(
                      selectedRequest.status,
                      selectedRequest.visitDate,
                      selectedRequest.startTime,
                    ) ? (
                      <span className="text-muted-foreground text-xs">
                        Visit time passed
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={savingId === selectedRequest.id}
                        onClick={() => {
                          setConfirmingRequest(selectedRequest);
                          setSelectedRequestId(null);
                        }}
                        className={primaryBtn}
                      >
                        Confirm
                      </button>
                    )}
                    {canTransitionVisitStatus(
                      selectedRequest.status,
                      "declined",
                      "landlord",
                    ) && (
                      <button
                        type="button"
                        disabled={savingId === selectedRequest.id}
                        onClick={() => {
                          setDecliningRequest(selectedRequest);
                          setSelectedRequestId(null);
                          setDeclineReason("");
                          setDeclineError(null);
                        }}
                        className={secondaryBtn}
                      >
                        Decline
                      </button>
                    )}
                  </>
                )}

                {selectedRequest.status === "confirmed" &&
                  canMarkCompleted(
                    selectedRequest.status,
                    selectedRequest.visitDate,
                    selectedRequest.startTime,
                  ) && (
                    <>
                      <button
                        type="button"
                        disabled={savingId === selectedRequest.id}
                        onClick={() => {
                          setCompletingRequest(selectedRequest);
                          setSelectedRequestId(null);
                        }}
                        className={primaryBtn}
                      >
                        Complete
                      </button>
                      <button
                        type="button"
                        disabled={savingId === selectedRequest.id}
                        onClick={() => {
                          setNoShowRequest(selectedRequest);
                          setSelectedRequestId(null);
                        }}
                        className={secondaryBtn}
                      >
                        No-show
                      </button>
                    </>
                  )}
              </div>

              <div className="border-divider flex items-center justify-between gap-2 border-t pt-3">
                {filtered.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => navigateRenter(-1)}
                    title="Previous (←)"
                    className={secondaryBtn}
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                    Previous
                  </button>
                ) : (
                  <span />
                )}
                <span className="text-muted-foreground text-xs tabular-nums">
                  {currentFilteredIndex + 1} of {filtered.length}
                </span>
                {filtered.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => navigateRenter(1)}
                    title="Next (→)"
                    className={secondaryBtn}
                  >
                    Next
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                ) : (
                  <span />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Slot AlertDialog (#111) */}
      <AlertDialog
        open={confirmingRequest !== null}
        onOpenChange={(next) => {
          if (!next && !savingId) setConfirmingRequest(null);
        }}
      >
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            confirmCancelRef.current?.focus();
          }}
          className={dialogContentClass}
        >
          <AlertDialogTitle className="text-lg font-bold">
            Confirm visit
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground mt-2 text-sm">
            Confirm this slot for{" "}
            <strong className="text-foreground">
              {confirmingRequest?.renterName}
            </strong>{" "}
            on{" "}
            {confirmingRequest
              ? formatVisitDate(confirmingRequest.visitDate)
              : ""}
            ? Confirmed visits cannot be moved back to pending.
          </AlertDialogDescription>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <button
              ref={confirmCancelRef}
              type="button"
              disabled={savingId !== null}
              onClick={() => setConfirmingRequest(null)}
              className={secondaryBtn}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingId !== null}
              onClick={handleConfirmSlot}
              className={primaryBtn}
            >
              {savingId && <Loader2 className="size-4 animate-spin" />}
              Confirm visit
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Completed AlertDialog (#123) */}
      <AlertDialog
        open={completingRequest !== null}
        onOpenChange={(next) => {
          if (!next && !savingId) setCompletingRequest(null);
        }}
      >
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            completeCancelRef.current?.focus();
          }}
          className={dialogContentClass}
        >
          <AlertDialogTitle className="text-lg font-bold">
            Mark as completed
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground mt-2 text-sm">
            Confirm that the visit happened for{" "}
            <strong className="text-foreground">
              {completingRequest?.renterName}
            </strong>{" "}
            on{" "}
            {completingRequest
              ? formatVisitDate(completingRequest.visitDate)
              : ""}
            ? Completed appointments cannot be reverted.
          </AlertDialogDescription>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <button
              ref={completeCancelRef}
              type="button"
              disabled={savingId !== null}
              onClick={() => setCompletingRequest(null)}
              className={secondaryBtn}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingId !== null}
              onClick={handleConfirmCompleted}
              className={primaryBtn}
            >
              {savingId && <Loader2 className="size-4 animate-spin" />}
              Mark as completed
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Mark No-Show AlertDialog (#327) */}
      <AlertDialog
        open={noShowRequest !== null}
        onOpenChange={(next) => !next && !savingId && setNoShowRequest(null)}
      >
        <AlertDialogContent
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            noShowCancelRef.current?.focus();
          }}
          className={dialogContentClass}
        >
          <AlertDialogTitle className="text-lg font-bold">
            Mark as no-show
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground mt-2 text-sm">
            Confirm that{" "}
            <strong className="text-foreground">
              {noShowRequest?.renterName}
            </strong>{" "}
            did not attend the visit on{" "}
            {noShowRequest ? formatVisitDate(noShowRequest.visitDate) : ""}?
            No-show visits cannot be reverted.
          </AlertDialogDescription>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <button
              ref={noShowCancelRef}
              type="button"
              disabled={savingId !== null}
              onClick={() => setNoShowRequest(null)}
              className={secondaryBtn}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingId !== null}
              onClick={handleConfirmNoShow}
              className={primaryBtn}
            >
              {savingId && <Loader2 className="size-4 animate-spin" />}
              Mark as no-show
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Decline Reason AlertDialog (#111) */}
      <AlertDialog
        open={decliningRequest !== null}
        onOpenChange={(next) => {
          if (!next && !savingId) {
            setDecliningRequest(null);
            setDeclineReason("");
            setDeclineError(null);
          }
        }}
      >
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            declineCancelRef.current?.focus();
          }}
          className={dialogContentClass}
        >
          <AlertDialogTitle className="text-lg font-bold">
            Decline visit
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground mt-2 text-sm">
            Decline the requested visit for{" "}
            <strong className="text-foreground">
              {decliningRequest?.renterName}
            </strong>{" "}
            on{" "}
            {decliningRequest
              ? formatVisitDate(decliningRequest.visitDate)
              : ""}
            ?
          </AlertDialogDescription>

          <div className="mt-4 grid gap-1.5">
            <label htmlFor="decline-reason" className="text-sm font-semibold">
              Reason for declining (optional)
            </label>
            <textarea
              id="decline-reason"
              rows={4}
              value={declineReason}
              disabled={savingId !== null}
              onChange={(e) => {
                setDeclineReason(e.target.value);
                if (declineError) setDeclineError(null);
              }}
              maxLength={MAX_DECLINE_REASON_LENGTH}
              placeholder="Enter a short reason"
              className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring w-full rounded-[7px] border p-2.5 text-sm focus-visible:outline-2"
            />
            <div className="flex items-center justify-between text-xs">
              {declineError ? (
                <span className="text-danger font-medium">{declineError}</span>
              ) : (
                <span className="text-muted-foreground">Optional</span>
              )}
              <span className="text-muted-foreground tabular-nums">
                {declineReason.length} / {MAX_DECLINE_REASON_LENGTH}
              </span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <button
              ref={declineCancelRef}
              type="button"
              disabled={savingId !== null}
              onClick={() => {
                setDecliningRequest(null);
                setDeclineReason("");
                setDeclineError(null);
              }}
              className={secondaryBtn}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingId !== null}
              onClick={handleConfirmDecline}
              className={primaryBtn}
            >
              {savingId && <Loader2 className="size-4 animate-spin" />}
              Decline visit
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Discard Unsaved Availability Changes AlertDialog */}
      <AlertDialog
        open={discardAvailabilityOpen}
        onOpenChange={setDiscardAvailabilityOpen}
      >
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            discardCancelRef.current?.focus();
          }}
          className={dialogContentClass}
        >
          <AlertDialogTitle className="text-lg font-bold">
            Discard availability changes?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground mt-2 text-sm">
            Your saved visiting days and hours will stay in effect.
          </AlertDialogDescription>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            <button
              ref={discardCancelRef}
              type="button"
              onClick={() => setDiscardAvailabilityOpen(false)}
              className={secondaryBtn}
            >
              Keep editing
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscardAvailabilityOpen(false);
                setIsAvailabilityDirty(false);
                setShowAvailability(false);
              }}
              className={primaryBtn}
            >
              Discard changes
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
