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
import { hasVisitStarted } from "@/lib/visit-status";
import type { RenterVisitRequest } from "@/types/visit-request";

const VISIT_TABS = [
  { id: "confirmed", label: "Confirmed Visits" },
  { id: "pending", label: "Pending Requests" },
  { id: "declined", label: "Declined" },
  { id: "completed", label: "Completed" },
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

  const [activeTab, setActiveTab] = useState<VisitTab>("confirmed");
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
      const result = await cancelVisitRequestAction(
        { visitId: cancellingVisit.id },
        cancellingVisit.status,
      );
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

  const filtered = visits.filter((v) => v.status === activeTab);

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
          <span className="inline-flex items-center rounded-full bg-purple-500/10 px-2.5 py-0.5 text-xs font-bold text-purple-600 dark:text-purple-400">
            {visits.filter((v) => v.status === "confirmed").length} Confirmed
          </span>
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

      {/* 5 Tabs */}
      <div className="flex flex-wrap border-b border-zinc-200 dark:border-zinc-800">
        {VISIT_TABS.map((tab) => {
          const count = visits.filter((v) => v.status === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition-colors sm:text-sm ${
                activeTab === tab.id
                  ? "border-purple-600 text-purple-600 dark:border-purple-400 dark:text-purple-400"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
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
                className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xs transition-all hover:border-purple-200 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                        {item.listingTitle}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          item.status === "confirmed"
                            ? "bg-purple-500/10 text-purple-600 dark:text-purple-400"
                            : item.status === "pending"
                              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              : item.status === "completed"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : item.status === "declined"
                                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                  : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}
                      >
                        {item.status.toUpperCase()}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-semibold text-purple-600 dark:text-purple-400">
                      <span>₱{item.monthlyRent.toLocaleString()} / mo</span>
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

                  <div className="flex items-center gap-2.5 self-end lg:self-center">
                    <Link
                      href="/dashboard/renter/messages"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 px-3.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-purple-500" />
                      Message Landlord
                    </Link>

                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => setCancellingVisit(item)}
                        className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-200 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel Visit
                      </button>
                    )}
                  </div>
                </div>

                {item.message && (
                  <div className="mt-4 rounded-xl bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-800/60 dark:text-zinc-300">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Your Note:
                    </span>{" "}
                    {item.message}
                  </div>
                )}

                {item.status === "declined" && item.declineReason && (
                  <div className="mt-3 rounded-xl border border-rose-200/60 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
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
              No appointments in this tab
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
              Find a place you like and book a visit anytime.
            </p>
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
              {cancellingVisit?.listingTitle}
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
