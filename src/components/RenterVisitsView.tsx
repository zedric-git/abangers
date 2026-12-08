"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CalendarCheck,
  Clock,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Search,
  User,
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
import { cancelVisitRequestAction } from "@/app/dashboard/renter/visits/actions";
import { hasVisitStarted, isUnansweredPassedVisit } from "@/lib/visit-status";
import type { RenterVisitRequest } from "@/types/visit-request";

const VISIT_TABS = [
  { id: "all", label: "All Visits" },
  { id: "confirmed", label: "Confirmed" },
  { id: "pending", label: "Pending" },
  { id: "completed", label: "Completed" },
  { id: "no_show", label: "No-Show" },
  { id: "declined", label: "Declined" },
  { id: "cancelled", label: "Cancelled" },
] as const;

type VisitTab = (typeof VISIT_TABS)[number]["id"];

interface RenterVisitsViewProps {
  initialVisits: RenterVisitRequest[];
  loadError?: boolean;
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

export default function RenterVisitsView({
  initialVisits,
  loadError = false,
}: RenterVisitsViewProps) {
  const router = useRouter();
  const visits = initialVisits;

  const [activeTab, setActiveTab] = useState<VisitTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [cancellingVisit, setCancellingVisit] =
    useState<RenterVisitRequest | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const keepCancelRef = useRef<HTMLButtonElement>(null);

  const handleConfirmCancel = async () => {
    if (!cancellingVisit) return;
    if (
      cancellingVisit.status !== "pending" &&
      cancellingVisit.status !== "confirmed"
    ) {
      return;
    }

    setSaving(true);
    setActionError(null);
    try {
      const result = await cancelVisitRequestAction({
        visitId: cancellingVisit.id,
        expectedStatus: cancellingVisit.status,
      });
      if (result.ok) {
        setCancellingVisit(null);
        router.refresh();
      } else {
        setCancellingVisit(null);
        setActionError(result.message);
        if (result.reason === "already_changed") {
          router.refresh();
        }
      }
    } catch {
      setCancellingVisit(null);
      setActionError("We couldn't cancel this visit. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const currentTabObj =
    VISIT_TABS.find((t) => t.id === activeTab) ?? VISIT_TABS[0];
  const activeListingIds = new Set(
    visits
      .filter(
        (v) =>
          (v.status === "pending" || v.status === "confirmed") &&
          !hasVisitStarted(v.visitDate, v.startTime),
      )
      .map((v) => v.listingId),
  );

  const filtered = visits
    .filter((v) => {
      const matchesTab = activeTab === "all" ? true : v.status === activeTab;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        v.listingTitle.toLowerCase().includes(q) ||
        v.listingAddress.toLowerCase().includes(q) ||
        v.landlordName.toLowerCase().includes(q) ||
        v.visitDate.includes(q) ||
        formatVisitDate(v.visitDate).toLowerCase().includes(q);
      return matchesTab && matchesSearch;
    })
    .sort((a, b) => {
      if (activeTab === "confirmed") {
        const dateCmp = a.visitDate.localeCompare(b.visitDate);
        return dateCmp !== 0 ? dateCmp : a.startTime.localeCompare(b.startTime);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-medium">
          <span className="text-zinc-400 dark:text-zinc-500">Renter</span>
          <span className="text-zinc-400 dark:text-zinc-500">/</span>
          <span className="font-semibold text-purple-600 dark:text-purple-400">
            My Visits
          </span>
        </div>
        <div className="mt-1 flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            My Visit Appointments
          </h1>
          {!loadError && (
            <span className="inline-flex items-center rounded-full bg-purple-500/10 px-2.5 py-0.5 text-xs font-bold text-purple-600 dark:text-purple-400">
              {visits.filter((v) => v.status === "confirmed").length} Confirmed
            </span>
          )}
        </div>
      </div>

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

      {/* Status Filter Tabs (Pills matching Landlord UI) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
            FILTER BY STATUS
          </span>
          {!loadError && (
            <span className="text-xs font-semibold text-purple-600 dark:text-purple-400">
              Viewing: {currentTabObj.label} ({filtered.length})
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {VISIT_TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            const count =
              tab.id === "all"
                ? visits.length
                : visits.filter((v) => v.status === tab.id).length;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex h-11 items-center justify-center gap-2 rounded-2xl px-3 text-xs font-semibold transition-all ${
                  isSelected
                    ? "bg-purple-600 text-white shadow-xs"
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

        <div className="relative">
          <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Search by property, location, landlord, or date..."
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
      </div>

      {/* Cards List */}
      <div className="space-y-4">
        {loadError ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">Couldn&apos;t load your visits</p>
              <p className="text-xs text-rose-600 dark:text-rose-400">
                Please refresh the page to try again.
              </p>
            </div>
          </div>
        ) : filtered.length > 0 ? (
          filtered.map((item) => {
            const canCancel =
              (item.status === "pending" || item.status === "confirmed") &&
              !hasVisitStarted(item.visitDate, item.startTime);

            return (
              <div
                key={item.id}
                className="group relative rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xs transition-all hover:border-purple-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-purple-700/60"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {item.listingAvailable ? (
                        <Link
                          href={`/dashboard/renter/listings/${item.listingId}`}
                          className="text-base font-bold text-zinc-900 transition-colors group-hover:text-purple-600 before:absolute before:inset-0 before:z-0 dark:text-zinc-50 dark:group-hover:text-purple-400"
                        >
                          {item.listingTitle}
                        </Link>
                      ) : (
                        <span className="text-base font-bold text-zinc-500 dark:text-zinc-400">
                          {item.listingTitle}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          item.status === "confirmed"
                            ? "bg-purple-50 text-purple-700 ring-1 ring-purple-600/20 dark:bg-purple-950/60 dark:text-purple-300"
                            : item.status === "pending"
                              ? "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300"
                              : item.status === "completed"
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : item.status === "no_show"
                                  ? "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300"
                                  : item.status === "declined"
                                    ? "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300"
                                    : "bg-zinc-100 text-zinc-600 ring-1 ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-400"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.status === "confirmed"
                              ? "bg-purple-600"
                              : item.status === "pending" ||
                                  item.status === "no_show"
                                ? "bg-amber-500"
                                : item.status === "completed"
                                  ? "bg-emerald-500"
                                  : item.status === "declined"
                                    ? "bg-rose-500"
                                    : "bg-zinc-400"
                          }`}
                        />
                        {isUnansweredPassedVisit(
                          item.status,
                          item.visitDate,
                          item.startTime,
                        )
                          ? "NO RESPONSE"
                          : item.status === "no_show"
                            ? "NO-SHOW"
                            : item.status.toUpperCase()}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-semibold text-purple-600 dark:text-purple-400">
                      {item.monthlyRent !== null && (
                        <span>₱{item.monthlyRent.toLocaleString()} / mo</span>
                      )}
                      <span className="flex items-center gap-1 text-zinc-600 dark:text-zinc-300">
                        <User className="h-3.5 w-3.5 text-zinc-400" />
                        {item.landlordName}
                      </span>
                      {item.landlordPhone && (
                        <span className="flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                          <Phone className="h-3.5 w-3.5 text-zinc-400" />
                          {item.landlordPhone}
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                        <Users className="h-3.5 w-3.5 text-zinc-400" />
                        {item.attendees}{" "}
                        {item.attendees > 1 ? "attendees" : "attendee"}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center gap-2 text-xs font-bold text-zinc-800 dark:text-zinc-200">
                      <Clock className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                      <span>
                        {formatVisitDate(item.visitDate)} •{" "}
                        {formatTime12h(item.startTime)} –{" "}
                        {formatTime12h(item.endTime)}
                      </span>
                    </div>

                    {item.listingAddress && (
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                        <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                        <span>{item.listingAddress}</span>
                      </div>
                    )}
                  </div>

                  <div className="relative z-10 flex flex-wrap items-center gap-2 self-start sm:self-auto lg:self-center">
                    <Link
                      href={`/dashboard/renter/messages?listing=${item.listingId}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-purple-500" />
                      Message Landlord
                    </Link>

                    {(item.status === "cancelled" ||
                      item.status === "declined" ||
                      item.status === "no_show") &&
                      !activeListingIds.has(item.listingId) && (
                        <Link
                          href={`/dashboard/renter/listings/${item.listingId}`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-purple-700"
                        >
                          <CalendarCheck className="h-3.5 w-3.5" />
                          Book Again
                        </Link>
                      )}

                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => setCancellingVisit(item)}
                        className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-900/50 dark:bg-zinc-800 dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel Visit
                      </button>
                    )}
                  </div>
                </div>

                {item.message && (
                  <div className="relative z-10 mt-4 rounded-xl bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Your Note:
                    </span>{" "}
                    {item.message}
                  </div>
                )}

                {item.status === "declined" && item.declineReason && (
                  <div className="relative z-10 mt-3 rounded-xl border border-rose-200/60 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
                    <span className="font-bold">Decline Reason:</span>{" "}
                    {item.declineReason}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="rounded-3xl border border-zinc-200 bg-white p-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-50 text-purple-600 dark:bg-purple-950/50">
              <CalendarCheck className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-bold text-zinc-900 dark:text-zinc-100">
              {activeTab === "all"
                ? "No visit appointments yet"
                : `No ${currentTabObj.label.toLowerCase()} appointments`}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
              Find a place you like and book a visit anytime.
            </p>
            <div className="mt-5">
              <Link
                href="/dashboard/renter"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-purple-600 px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-purple-700 dark:bg-purple-600 dark:hover:bg-purple-500"
              >
                Find a Place
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Cancel Confirmation AlertDialog (#114) */}
      <AlertDialog
        open={cancellingVisit !== null}
        onOpenChange={(next) => {
          if (!next && !saving) setCancellingVisit(null);
        }}
      >
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            keepCancelRef.current?.focus();
          }}
          className="gap-0 rounded-3xl border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        >
          <AlertDialogTitle className="text-base font-bold text-zinc-900 dark:text-zinc-50">
            Cancel Visit Appointment?
          </AlertDialogTitle>
          <AlertDialogDescription className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            Are you sure you want to cancel your visit to{" "}
            <strong className="text-zinc-800 dark:text-zinc-200">
              {cancellingVisit?.listingAvailable
                ? cancellingVisit.listingTitle
                : "this listing"}
            </strong>{" "}
            on{" "}
            {cancellingVisit ? formatVisitDate(cancellingVisit.visitDate) : ""}?
          </AlertDialogDescription>

          <div className="mt-6 flex items-center justify-end gap-2.5">
            <button
              ref={keepCancelRef}
              type="button"
              disabled={saving}
              onClick={() => setCancellingVisit(null)}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300"
            >
              Keep Appointment
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmCancel}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-rose-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Yes, Cancel Visit
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
