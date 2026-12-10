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
  MessageSquare,
  Search,
  Users,
  X,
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

const visitMonth = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  timeZone: "Asia/Manila",
});

const visitStatusClasses: Record<RenterVisitRequest["status"], string> = {
  confirmed: "bg-accent text-accent-foreground",
  pending: "bg-warn-bg text-warn",
  completed: "bg-good-bg text-good",
  no_show: "bg-warn-bg text-warn",
  declined: "bg-error-bg text-error-text",
  cancelled: "bg-subtle text-muted-foreground",
};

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
    <div className="w-full space-y-4">
      <h1 className="sr-only">My Visits</h1>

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

      <div className="mb-[18px] flex flex-wrap items-center gap-3">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter by visit status"
        >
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
                aria-pressed={isSelected}
                className={`focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center gap-[7px] rounded-[9px] border px-[11px] py-1 text-[0.82rem] font-[650] whitespace-nowrap transition-colors focus-visible:outline-2 max-[530px]:min-h-[34px] max-[530px]:px-2 ${
                  isSelected
                    ? "border-ring bg-accent text-accent-foreground"
                    : "border-divider bg-surface text-foreground hover:bg-subtle"
                }`}
              >
                <span>{tab.label}</span>
                {!loadError && (
                  <span
                    className={`min-w-[18px] text-center text-xs tabular-nums ${
                      isSelected ? "text-inherit" : "text-muted-foreground"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative min-w-0 flex-[1_0_min(100%,245px)]">
          <Search
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-[11px] size-4 -translate-y-1/2"
          />
          <input
            type="search"
            aria-label="Search visits"
            placeholder="Search by place, landlord, or date"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border-divider bg-surface text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-10 w-full rounded-[9px] border py-2 pr-9 pl-9 text-[0.86rem] focus-visible:outline-2"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="text-muted-foreground hover:bg-subtle hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-md p-1 transition-colors"
            >
              <X className="size-3.5" />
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
          <div className="workflow-list">
            {filtered.map((item) => {
              const canCancel =
                (item.status === "pending" || item.status === "confirmed") &&
                !hasVisitStarted(item.visitDate, item.startTime);

              const date = new Date(item.visitDate + "T00:00:00+08:00");
              const status = VISIT_TABS.find(
                (tab) => tab.id === item.status,
              )?.label;
              const unanswered = isUnansweredPassedVisit(
                item.status,
                item.visitDate,
                item.startTime,
              );
              const listingHref =
                "/dashboard/renter/listings/" + item.listingId;

              return (
                <article
                  key={item.id}
                  className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-3 p-3 sm:gap-4 sm:p-5 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center"
                >
                  <div
                    aria-hidden="true"
                    className="border-divider bg-surface text-accent-foreground grid min-h-13 min-w-11 place-content-center gap-0.5 rounded-lg border text-center sm:min-h-16 sm:min-w-14"
                  >
                    <span className="text-xs font-semibold">
                      {visitMonth.format(date)}
                    </span>
                    <strong className="text-xl leading-none tabular-nums">
                      {Number(item.visitDate.slice(-2))}
                    </strong>
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base leading-tight font-bold wrap-anywhere">
                        {item.listingAvailable ? (
                          <Link
                            href={listingHref}
                            className="hover:text-accent-foreground hover:underline"
                          >
                            {item.listingTitle}
                          </Link>
                        ) : (
                          item.listingTitle
                        )}
                      </h2>
                      <span
                        className={
                          "rounded-full px-2 py-1 text-xs leading-none font-semibold " +
                          visitStatusClasses[item.status]
                        }
                      >
                        {unanswered ? "No Response" : status}
                      </span>
                    </div>

                    <p className="text-muted-foreground text-sm wrap-anywhere">
                      {item.listingAddress && <>{item.listingAddress} · </>}
                      {item.landlordName}
                      {item.landlordPhone && <> · {item.landlordPhone}</>}
                      {item.monthlyRent !== null && (
                        <> · ₱{item.monthlyRent.toLocaleString("en-PH")} / mo</>
                      )}
                    </p>

                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                      <span className="flex items-start gap-1.5">
                        <Clock
                          className="text-accent-foreground size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        {formatVisitDate(item.visitDate)} ·{" "}
                        {formatTime12h(item.startTime)} –{" "}
                        {formatTime12h(item.endTime)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users
                          className="text-accent-foreground size-3.5"
                          aria-hidden="true"
                        />
                        {item.attendees}{" "}
                        {item.attendees === 1 ? "guest" : "guests"}
                      </span>
                    </div>

                    {item.message && (
                      <p className="text-muted-foreground text-xs wrap-anywhere">
                        <strong>Your note</strong> · {item.message}
                      </p>
                    )}
                    {item.status === "declined" && item.declineReason && (
                      <p className="text-muted-foreground text-xs wrap-anywhere">
                        <strong>Decline reason</strong> · {item.declineReason}
                      </p>
                    )}
                  </div>

                  <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:col-start-2 lg:col-start-3 lg:justify-end">
                    <Link
                      href={
                        "/dashboard/renter/messages?listing=" + item.listingId
                      }
                      className="hover:bg-subtle focus-visible:outline-ring inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold focus-visible:outline-2 pointer-coarse:min-h-11"
                    >
                      <MessageSquare className="size-4" aria-hidden="true" />{" "}
                      Message Landlord
                    </Link>
                    {(item.status === "cancelled" ||
                      item.status === "declined" ||
                      item.status === "no_show") &&
                      !activeListingIds.has(item.listingId) && (
                        <Link
                          href={listingHref}
                          className="listing-detail-button h-9 px-2.5 text-xs pointer-coarse:h-11"
                        >
                          Book Again
                        </Link>
                      )}
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => setCancellingVisit(item)}
                        className="listing-detail-button h-9 px-2.5 text-xs pointer-coarse:h-11"
                      >
                        Cancel Visit
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="border-divider bg-surface grid justify-items-center gap-2 rounded-xl border px-6 py-12 text-center">
            <CalendarCheck
              className="text-accent-foreground size-7"
              aria-hidden="true"
            />
            <h2 className="text-base font-bold">
              {visits.length === 0
                ? "No visits yet"
                : activeTab === "all"
                  ? "No matching visits"
                  : `No ${currentTabObj.label.toLowerCase()} visits`}
            </h2>
            <p className="text-muted-foreground max-w-sm text-sm">
              {visits.length === 0
                ? "Choose a listing and book a visit to see it here."
                : "Try a different search or status."}
            </p>
            <div className="mt-2">
              {visits.length === 0 ? (
                <Link
                  href="/dashboard/renter"
                  className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-4 text-[0.82rem] font-[710] transition-colors"
                >
                  <Search className="size-4" aria-hidden="true" />
                  Find a Place
                </Link>
              ) : (
                <button
                  type="button"
                  className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle inline-flex min-h-9 cursor-pointer items-center rounded-lg border px-3 text-[0.82rem] font-[710] transition-colors"
                  onClick={() => {
                    setActiveTab("all");
                    setSearchQuery("");
                  }}
                >
                  Clear filters
                </button>
              )}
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
          className="border-divider bg-surface gap-0 rounded-xl border p-5 shadow-2xl sm:max-w-md"
        >
          <AlertDialogTitle className="text-base font-bold">
            Cancel this visit?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground mt-2 text-sm">
            Your appointment at{" "}
            <strong className="text-foreground">
              {cancellingVisit?.listingAvailable
                ? cancellingVisit.listingTitle
                : "this listing"}
            </strong>{" "}
            on{" "}
            {cancellingVisit ? formatVisitDate(cancellingVisit.visitDate) : ""}{" "}
            will be cancelled.
          </AlertDialogDescription>

          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              ref={keepCancelRef}
              type="button"
              disabled={saving}
              onClick={() => setCancellingVisit(null)}
              className="border-divider bg-surface text-foreground hover:bg-subtle min-h-10 cursor-pointer rounded-lg border px-3.5 text-[0.82rem] font-[710] disabled:opacity-50"
            >
              Keep Visit
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmCancel}
              className="bg-error-bg text-error-text border-divider inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-[0.82rem] font-[710] hover:opacity-90 disabled:opacity-50"
            >
              {saving && <Loader2 className="size-4 animate-spin" />}
              Cancel Visit
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
