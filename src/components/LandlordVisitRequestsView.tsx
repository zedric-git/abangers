"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Mail,
  Phone,
  Search,
  Settings,
  UserX,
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
  { value: "all", label: "All Requests" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "no_show", label: "No-Show" },
  { value: "declined", label: "Declined" },
  { value: "cancelled", label: "Cancelled" },
] as const;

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

const AVATAR_COLORS = [
  "bg-purple-600",
  "bg-blue-600",
  "bg-emerald-600",
  "bg-indigo-600",
  "bg-pink-600",
  "bg-teal-600",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "R";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAvatarColor(id: string): string {
  let sum = 0;
  for (let i = 0; i < id.length; i++) sum += id.charCodeAt(i);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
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

  const currentTabObj =
    VISIT_TABS.find((t) => t.value === activeTab) ?? VISIT_TABS[0];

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

  return (
    <div className="w-full space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium">
            <span className="text-zinc-400 dark:text-zinc-500">Landlord</span>
            <span className="text-zinc-400 dark:text-zinc-500">/</span>
            <span className="font-semibold text-purple-600 dark:text-purple-400">
              Visit Requests
            </span>
          </div>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Visit Requests
            </h1>
            {!loadError && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400"></span>
                {tabCounts.pending} Pending
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleAvailabilityToggle}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-800 shadow-2xs transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          {showAvailability ? (
            <ArrowLeft className="h-4 w-4 text-purple-600 dark:text-purple-400" />
          ) : (
            <Settings className="h-4 w-4 text-purple-600 dark:text-purple-400" />
          )}
          <span>
            {showAvailability ? "Back to Requests" : "Configure Visit Slots"}
          </span>
          {!showAvailability &&
            !initialAvailability &&
            !availabilityLoadError && (
              <span className="ml-0.5 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500"></span>
                Needs setup
              </span>
            )}
        </button>
      </div>

      {showAvailability ? (
        <VisitAvailabilityForm
          initialAvailability={initialAvailability}
          loadError={availabilityLoadError}
          onDirtyChange={setIsAvailabilityDirty}
        />
      ) : (
        <>
          {actionError && (
            <div
              role="alert"
              className="sticky top-3 z-30 flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 shadow-md dark:border-rose-900/50 dark:bg-rose-950/90 dark:text-rose-200"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{actionError}</p>
              </div>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label="Dismiss error"
                className="rounded-lg p-1 hover:bg-rose-100 dark:hover:bg-rose-900/40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* FILTER BY STATUS / METRIC & Search */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
                FILTER BY STATUS / METRIC
              </span>
              {!loadError && (
                <span className="text-xs font-semibold text-purple-600 dark:text-purple-400">
                  Viewing: {currentTabObj.label} ({tabCounts[activeTab]})
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
              {VISIT_TABS.map((tab) => {
                const isSelected = activeTab === tab.value;
                const count = tabCounts[tab.value];

                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setActiveTab(tab.value)}
                    className={`flex h-11 items-center justify-center gap-2 rounded-2xl px-3 text-xs font-semibold transition-all ${
                      isSelected
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "border-2 border-purple-500/30 bg-white text-purple-700 hover:border-purple-500/50 hover:bg-purple-50/50 dark:border-purple-500/30 dark:bg-zinc-900 dark:text-purple-300 dark:hover:bg-zinc-800/60"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {!loadError && (
                      <span
                        className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold transition-all ${
                          isSelected
                            ? "bg-white text-purple-700 shadow-2xs"
                            : "bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search by renter name, property, or date..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-11 w-full rounded-xl border border-zinc-200 bg-white pr-9 pl-10 text-xs shadow-xs focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus-visible:ring-purple-400"
                />
                {searchQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <Select value={propertyFilter} onValueChange={setPropertyFilter}>
                <SelectTrigger className="h-11! w-full shrink-0 rounded-xl border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 shadow-xs focus-visible:ring-2 focus-visible:ring-purple-600 sm:w-[240px] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:focus-visible:ring-purple-400">
                  <SelectValue placeholder="All Properties" />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-zinc-200 bg-white text-xs font-medium text-zinc-700 shadow-lg dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                  <SelectItem
                    value="all"
                    className="rounded-lg text-xs focus:bg-purple-50 focus:text-purple-700 dark:focus:bg-purple-950/60 dark:focus:text-purple-300"
                  >
                    All Properties
                  </SelectItem>
                  {propertyOptions.map(([id, title]) => (
                    <SelectItem
                      key={id}
                      value={id}
                      className="rounded-lg text-xs focus:bg-purple-50 focus:text-purple-700 dark:focus:bg-purple-950/60 dark:focus:text-purple-300"
                    >
                      {title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Main Visit Requests List */}
          <div className="space-y-4">
            {loadError ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Couldn&apos;t load visit requests
                  </p>
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    Please refresh the page to try again.
                  </p>
                </div>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 bg-white p-12 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400">
                  <Clock className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  No visit requests found
                </h3>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {searchQuery
                    ? "No appointments match your search criteria."
                    : `There are currently no ${activeTab === "all" ? "" : activeTab} visit requests.`}
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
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

                  return (
                    <div
                      key={req.id}
                      onClick={() => setSelectedRequestId(req.id)}
                      className={`cursor-pointer rounded-2xl border bg-white p-5 shadow-2xs transition-all hover:border-purple-200 dark:bg-zinc-900 dark:hover:border-zinc-700 ${
                        selectedRequestId === req.id
                          ? "border-purple-500 ring-2 ring-purple-500/20 dark:border-purple-500"
                          : "border-zinc-200 dark:border-zinc-800"
                      }`}
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        {/* Renter & Property Details */}
                        <div className="flex items-start gap-4">
                          <div
                            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-xs ${getAvatarColor(req.renterId)}`}
                          >
                            {getInitials(req.renterName)}
                          </div>

                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                                {req.renterName}
                              </h3>
                              {req.renterOccupation && (
                                <span className="text-xs text-zinc-400">
                                  • {req.renterOccupation}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                              <span className="flex items-center gap-1">
                                <Building2 className="h-3.5 w-3.5 text-purple-500" />
                                {req.listingTitle}
                              </span>
                              <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                                ₱{req.monthlyRent.toLocaleString()} / mo
                              </span>
                            </div>

                            <div className="flex items-center gap-2 pt-1 text-xs font-semibold text-purple-700 dark:text-purple-300">
                              <Clock className="h-3.5 w-3.5" />
                              <span>
                                {formatVisitDate(req.visitDate)} •{" "}
                                {formatTime12h(req.startTime)} –{" "}
                                {formatTime12h(req.endTime)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Actions and Status */}
                        <div
                          className="flex flex-wrap items-center gap-2.5 self-end lg:self-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {req.status === "pending" && (
                            <>
                              {noResponse ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                                  No response
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => setConfirmingRequest(req)}
                                  className="bg-primary text-primary-foreground hover:bg-primary-hover inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
                                >
                                  {isSaving ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  Confirm Slot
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
                                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 shadow-2xs hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                              >
                                <XCircle className="h-3.5 w-3.5 text-rose-500" />
                                Decline
                              </button>
                            </>
                          )}

                          {req.status === "confirmed" && (
                            <>
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs font-bold text-purple-600 dark:text-purple-400">
                                Confirmed
                              </span>
                              {allowMarkCompleted ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => setCompletingRequest(req)}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-zinc-700 shadow-2xs hover:bg-zinc-50 hover:text-purple-700 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:text-purple-300"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    Mark Completed
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => setNoShowRequest(req)}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-zinc-700 shadow-2xs hover:bg-zinc-50 hover:text-amber-700 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:text-amber-300"
                                  >
                                    <UserX className="h-3.5 w-3.5 text-amber-600" />
                                    Mark No-Show
                                  </button>
                                </>
                              ) : (
                                <span
                                  title="Mark as Completed becomes available once the scheduled visit starts."
                                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-[11px] font-semibold text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-zinc-400"
                                >
                                  Scheduled (Future)
                                </span>
                              )}
                            </>
                          )}

                          {req.status === "completed" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Completed
                            </span>
                          )}

                          {req.status === "no_show" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                              <UserX className="h-3.5 w-3.5" />
                              No-Show
                            </span>
                          )}

                          {req.status === "declined" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-bold text-rose-600 dark:text-rose-400">
                              <XCircle className="h-3.5 w-3.5" />
                              Declined
                            </span>
                          )}

                          {req.status === "cancelled" && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-zinc-100 px-3 py-1 text-xs font-bold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
                              <XCircle className="h-3.5 w-3.5 text-zinc-400" />
                              Cancelled by Renter
                            </span>
                          )}
                        </div>
                      </div>

                      {req.message && (
                        <div className="mt-3.5 rounded-xl bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-800/50 dark:text-zinc-300">
                          <strong className="text-zinc-800 dark:text-zinc-200">
                            Renter Note:
                          </strong>{" "}
                          &ldquo;{req.message}&rdquo;
                        </div>
                      )}

                      {req.declineReason && (
                        <div className="mt-2.5 rounded-xl border border-rose-200/60 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
                          <strong className="font-bold">Decline Reason:</strong>{" "}
                          {req.declineReason}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Slide-Over Dossier Drawer */}
      {selectedRequest && (
        <>
          <div
            className="backdrop-blur-2xs fixed inset-0 z-40 bg-black/40 transition-opacity"
            onClick={() => setSelectedRequestId(null)}
          />

          <aside
            aria-label="Visit request details"
            className="fixed top-0 right-0 z-50 flex h-full w-full max-w-md flex-col justify-between border-l border-zinc-200 bg-white shadow-2xl transition-transform duration-200 ease-in-out dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-800/50">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => navigateRenter(-1)}
                  title="Previous Renter (←)"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 bg-white text-xs font-bold text-zinc-700 shadow-2xs hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  {currentFilteredIndex + 1} of {filtered.length}
                </span>
                <button
                  type="button"
                  onClick={() => navigateRenter(1)}
                  title="Next Renter (→)"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-200 bg-white text-xs font-bold text-zinc-700 shadow-2xs hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="rounded-md bg-purple-50 px-2 py-0.5 text-[11px] font-bold text-purple-700 uppercase dark:bg-purple-950/60 dark:text-purple-300">
                  Visit Dossier
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedRequestId(null)}
                  title="Close (Esc)"
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              <div className="flex items-start gap-3.5 rounded-2xl border border-purple-200/50 bg-purple-50/60 p-4 dark:border-purple-800/40 dark:bg-purple-950/40">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-xs ${getAvatarColor(selectedRequest.renterId)}`}
                >
                  {getInitials(selectedRequest.renterName)}
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                    {selectedRequest.renterName}
                  </h3>
                  {selectedRequest.renterOccupation && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-300">
                      {selectedRequest.renterOccupation}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {selectedRequest.renterPhone && (
                      <a
                        href={`tel:${selectedRequest.renterPhone}`}
                        className="flex items-center gap-1 font-semibold text-zinc-800 hover:underline dark:text-zinc-200"
                      >
                        <Phone className="h-3 w-3 text-purple-600 dark:text-purple-400" />
                        {selectedRequest.renterPhone}
                      </a>
                    )}
                    {selectedRequest.renterEmail && (
                      <a
                        href={`mailto:${selectedRequest.renterEmail}`}
                        className="flex items-center gap-1 hover:underline"
                      >
                        <Mail className="h-3 w-3 text-zinc-400" />
                        {selectedRequest.renterEmail}
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1 rounded-xl bg-zinc-100/70 p-3 dark:bg-zinc-800/60">
                  <span className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                    Scheduled Visit
                  </span>
                  <p className="text-xs font-bold text-purple-700 dark:text-purple-300">
                    {formatVisitDate(selectedRequest.visitDate)}
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                    {formatTime12h(selectedRequest.startTime)} –{" "}
                    {formatTime12h(selectedRequest.endTime)}
                  </p>
                </div>

                <div className="space-y-1 rounded-xl bg-zinc-100/70 p-3 dark:bg-zinc-800/60">
                  <span className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                    Attendees
                  </span>
                  <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {selectedRequest.attendees}{" "}
                    {selectedRequest.attendees > 1 ? "Persons" : "Person"}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <span className="text-[10px] font-bold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
                  Target Property
                </span>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {selectedRequest.listingTitle}
                    </h4>
                    <p className="text-[11px] text-zinc-400">
                      {selectedRequest.listingAddress}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-purple-600 dark:text-purple-400">
                    ₱{selectedRequest.monthlyRent.toLocaleString()}
                    <span className="text-[11px] font-normal text-zinc-400">
                      /mo
                    </span>
                  </span>
                </div>
              </div>

              {selectedRequest.message && (
                <div className="space-y-1 rounded-xl border border-amber-200/60 bg-amber-50/70 p-3.5 text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200">
                  <span className="text-[10px] font-bold tracking-wider uppercase">
                    Message from Renter
                  </span>
                  <p className="text-xs leading-relaxed italic">
                    &ldquo;{selectedRequest.message}&rdquo;
                  </p>
                </div>
              )}

              {selectedRequest.declineReason && (
                <div className="space-y-1 rounded-xl border border-rose-200/60 bg-rose-50/70 p-3.5 text-rose-900 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-200">
                  <span className="text-[10px] font-bold tracking-wider uppercase">
                    Reason for Declining
                  </span>
                  <p className="text-xs leading-relaxed">
                    {selectedRequest.declineReason}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200 bg-zinc-50/90 p-4 dark:border-zinc-800 dark:bg-zinc-800/80">
              {selectedRequest.status === "pending" && (
                <>
                  {isUnansweredPassedVisit(
                    selectedRequest.status,
                    selectedRequest.visitDate,
                    selectedRequest.startTime,
                  ) ? (
                    <div className="flex h-10 flex-1 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-bold text-amber-700 dark:text-amber-300">
                      No response (visit passed)
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={savingId === selectedRequest.id}
                      onClick={() => {
                        setConfirmingRequest(selectedRequest);
                        setSelectedRequestId(null);
                      }}
                      className="bg-primary text-primary-foreground hover:bg-primary-hover flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Confirm Slot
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
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 shadow-2xs hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                    >
                      <XCircle className="h-4 w-4 text-rose-500" />
                      Decline
                    </button>
                  )}
                </>
              )}

              {selectedRequest.status === "confirmed" &&
                (canMarkCompleted(
                  selectedRequest.status,
                  selectedRequest.visitDate,
                  selectedRequest.startTime,
                ) ? (
                  <>
                    <button
                      type="button"
                      disabled={savingId === selectedRequest.id}
                      onClick={() => {
                        setCompletingRequest(selectedRequest);
                        setSelectedRequestId(null);
                      }}
                      className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold whitespace-nowrap text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      disabled={savingId === selectedRequest.id}
                      onClick={() => {
                        setNoShowRequest(selectedRequest);
                        setSelectedRequestId(null);
                      }}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-bold whitespace-nowrap text-amber-800 shadow-2xs transition-colors hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                    >
                      <UserX className="h-4 w-4" />
                      Mark No-Show
                    </button>
                  </>
                ) : (
                  <div className="flex h-10 flex-1 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 text-xs font-semibold text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-400">
                    Scheduled for {formatVisitDate(selectedRequest.visitDate)}
                  </div>
                ))}

              {selectedRequest.status === "completed" && (
                <div className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Visit Completed
                </div>
              )}

              {selectedRequest.status === "no_show" && (
                <div className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <UserX className="h-4 w-4" />
                  Marked No-Show
                </div>
              )}

              {selectedRequest.status === "declined" && (
                <div className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-bold text-rose-700 dark:text-rose-400">
                  <XCircle className="h-4 w-4" />
                  Request Declined
                </div>
              )}

              {selectedRequest.status === "cancelled" && (
                <div className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-zinc-100 text-xs font-bold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
                  <XCircle className="h-4 w-4" />
                  Visit Cancelled by Renter
                </div>
              )}
            </div>
          </aside>
        </>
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
          className="gap-0 rounded-2xl border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/50 dark:text-purple-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <AlertDialogTitle className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Confirm Visit Slot?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                Approve the visit request from{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {confirmingRequest?.renterName}
                </strong>{" "}
                for{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {confirmingRequest?.listingTitle}
                </strong>
                ? Confirmed visits cannot be moved back to pending.
              </AlertDialogDescription>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              ref={confirmCancelRef}
              type="button"
              disabled={savingId !== null}
              onClick={() => setConfirmingRequest(null)}
              className="h-9 rounded-xl px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingId !== null}
              onClick={handleConfirmSlot}
              className="bg-primary text-primary-foreground hover:bg-primary-hover inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold shadow-xs disabled:opacity-50"
            >
              {savingId ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Yes, Confirm Slot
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
          className="gap-0 rounded-2xl border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <AlertDialogTitle className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Mark Visit as Completed?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                Confirm that the property tour with{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {completingRequest?.renterName}
                </strong>{" "}
                for{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {completingRequest?.listingTitle}
                </strong>{" "}
                has concluded. Completed appointments cannot be reverted.
              </AlertDialogDescription>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              ref={completeCancelRef}
              type="button"
              disabled={savingId !== null}
              onClick={() => setCompletingRequest(null)}
              className="h-9 rounded-xl px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingId !== null}
              onClick={handleConfirmCompleted}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
            >
              {savingId ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Yes, Mark Completed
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
          className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl sm:max-w-md dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <UserX className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <AlertDialogTitle className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Mark Visit as No-Show?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                Record that{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {noShowRequest?.renterName}
                </strong>{" "}
                did not attend the scheduled visit for{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {noShowRequest?.listingTitle}
                </strong>
                . No-show visits cannot be reverted.
              </AlertDialogDescription>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              ref={noShowCancelRef}
              type="button"
              disabled={savingId !== null}
              onClick={() => setNoShowRequest(null)}
              className="h-9 rounded-xl px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingId !== null}
              onClick={handleConfirmNoShow}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 disabled:opacity-50"
            >
              {savingId ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserX className="h-3.5 w-3.5" />
              )}
              Yes, Mark No-Show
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
          className="gap-0 rounded-3xl border-zinc-200 bg-white p-6 shadow-2xl sm:p-7 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <AlertDialogTitle className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Decline Visit Request
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                Optionally provide a reason for declining the visit appointment
                with{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {decliningRequest?.renterName}
                </strong>
                .
              </AlertDialogDescription>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <label
              htmlFor="decline-reason"
              className="block text-xs font-bold text-zinc-700 dark:text-zinc-300"
            >
              Reason for declining (optional)
            </label>
            <textarea
              id="decline-reason"
              rows={3}
              value={declineReason}
              disabled={savingId !== null}
              onChange={(e) => {
                setDeclineReason(e.target.value);
                if (declineError) setDeclineError(null);
              }}
              maxLength={MAX_DECLINE_REASON_LENGTH}
              placeholder="e.g., The requested time slot is no longer available."
              className="w-full rounded-xl border border-zinc-200 p-3 text-xs placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:outline-none dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <div className="flex items-center justify-between text-[11px]">
              {declineError ? (
                <span className="font-semibold text-rose-600 dark:text-rose-400">
                  {declineError}
                </span>
              ) : (
                <span className="text-zinc-400">Optional</span>
              )}
              <span className="text-zinc-400">
                {declineReason.length} / {MAX_DECLINE_REASON_LENGTH}
              </span>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              ref={declineCancelRef}
              type="button"
              disabled={savingId !== null}
              onClick={() => {
                setDecliningRequest(null);
                setDeclineReason("");
                setDeclineError(null);
              }}
              className="h-10 rounded-xl px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingId !== null}
              onClick={handleConfirmDecline}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-rose-700 disabled:opacity-50"
            >
              {savingId ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Confirm Decline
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
          className="gap-0 rounded-2xl border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <AlertDialogTitle className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Discard unsaved changes?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                You have unsaved changes to your visiting days and hours. If you
                leave now, your edits will be discarded.
              </AlertDialogDescription>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              ref={discardCancelRef}
              type="button"
              onClick={() => setDiscardAvailabilityOpen(false)}
              className="h-9 rounded-xl px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              Keep Editing
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscardAvailabilityOpen(false);
                setIsAvailabilityDirty(false);
                setShowAvailability(false);
              }}
              className="inline-flex h-9 items-center justify-center rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white shadow-2xs hover:bg-rose-700"
            >
              Discard Changes
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
