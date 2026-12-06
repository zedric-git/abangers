"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  Minus,
  Plus,
  Users,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createVisitRequestAction } from "@/app/dashboard/renter/listings/[id]/actions";
import type { ActiveVisitRequestSummary } from "@/lib/create-visit-request";
import { normalizeTimeHHMM } from "@/lib/validations/visit-availability";
import {
  MAX_ATTENDEES,
  MAX_MESSAGE_LENGTH,
  MIN_ATTENDEES,
  visitRequestSchema,
} from "@/lib/validations/visit-request";
import type { LandlordVisitAvailability } from "@/lib/visit-availability";
import {
  generateDaySlots,
  getAvailableDatesForNextDays,
  type VisitSlot,
} from "@/lib/visit-slots";
import { hasVisitStarted } from "@/lib/visit-status";

interface BookVisitDialogProps {
  listingId: string;
  listingTitle: string;
  availability: LandlordVisitAvailability | null;
  availabilityLoadError: boolean;
  activeRequest: ActiveVisitRequestSummary | null;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatDateReadable(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return `${MONTH_NAMES[m - 1] ?? ""} ${d}, ${y}`;
}

function formatTime12h(hhmm: string): string {
  const norm = normalizeTimeHHMM(hhmm);
  const [hStr, mStr = "00"] = norm.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${mStr} ${period}`;
}

export default function BookVisitDialog({
  listingId,
  listingTitle,
  availability,
  availabilityLoadError,
  activeRequest,
}: BookVisitDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const allSlots = useMemo(() => {
    if (!availability) return [];
    return generateDaySlots(availability.start_time, availability.end_time);
  }, [availability]);

  const availableDates = useMemo(() => {
    if (!availability) return [];
    return getAvailableDatesForNextDays(availability.available_days, 14);
  }, [availability]);

  // Pre-compute which dates still have at least one unstarted slot on the PH clock.
  const datesWithSlots = useMemo(() => {
    return availableDates.map((d) => {
      const openSlots = allSlots.filter(
        (slot) => !hasVisitStarted(d.date, slot.startTime),
      );
      return { ...d, openSlots };
    });
  }, [availableDates, allSlots]);

  const firstOpenDate = useMemo(
    () => datesWithSlots.find((d) => d.openSlots.length > 0)?.date ?? "",
    [datesWithSlots],
  );

  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedSlot, setSelectedSlot] = useState<VisitSlot | null>(null);
  const [attendees, setAttendees] = useState<number>(MIN_ATTENDEES);
  const [message, setMessage] = useState<string>("");
  const [takenSlotKeys, setTakenSlotKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedSummary, setSubmittedSummary] = useState<{
    date: string;
    label: string;
    attendees: number;
  } | null>(null);

  const effectiveDate = selectedDate || firstOpenDate;

  const currentDaySlots = useMemo(() => {
    const found = datesWithSlots.find((d) => d.date === effectiveDate);
    return found?.openSlots ?? [];
  }, [datesWithSlots, effectiveDate]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setErrorMessage(null);
      if (!selectedDate && firstOpenDate) {
        setSelectedDate(firstOpenDate);
      }
    }
  };

  const handleDateChange = (dateStr: string) => {
    setSelectedDate(dateStr);
    setSelectedSlot(null);
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!effectiveDate) {
      setErrorMessage("Choose an available visit date.");
      return;
    }
    if (!selectedSlot) {
      setErrorMessage("Choose a 1-hour time slot.");
      return;
    }

    const payload = {
      listing_id: listingId,
      visit_date: effectiveDate,
      start_time: selectedSlot.startTime,
      end_time: selectedSlot.endTime,
      attendees,
      message,
    };

    const parsed = visitRequestSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Please check your visit details.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await createVisitRequestAction(parsed.data);
      if (res.ok) {
        setSubmittedSummary({
          date: effectiveDate,
          label: selectedSlot.label,
          attendees,
        });
        router.refresh();
        return;
      }

      if (res.reason === "slot_taken") {
        const key = `${effectiveDate}|${selectedSlot.startTime}`;
        setTakenSlotKeys((prev) => new Set(prev).add(key));
        setSelectedSlot(null);
      } else if (res.reason === "started") {
        setSelectedSlot(null);
      } else if (res.reason === "already_requested") {
        router.refresh();
      }

      setErrorMessage(res.message);
    } catch {
      setErrorMessage(
        "We couldn't submit your visit request. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeRequestCopy = useMemo(() => {
    if (!activeRequest) return null;
    const dateText = formatDateReadable(activeRequest.visit_date);
    const timeText = `${formatTime12h(activeRequest.start_time)} – ${formatTime12h(activeRequest.end_time)}`;
    const alreadyStarted = hasVisitStarted(
      activeRequest.visit_date,
      activeRequest.start_time,
    );

    if (activeRequest.status === "confirmed" && alreadyStarted) {
      return `Your visit on ${dateText} (${timeText}) is waiting for the landlord to mark it completed.`;
    }
    if (activeRequest.status === "pending" && alreadyStarted) {
      return `Your visit request for ${dateText} (${timeText}) is waiting for landlord action.`;
    }
    const statusLabel =
      activeRequest.status === "confirmed" ? "Confirmed" : "Pending approval";
    return `You've asked to visit this on ${dateText} (${timeText}) — ${statusLabel}.`;
  }, [activeRequest]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-purple-700"
        >
          <Calendar className="h-3.5 w-3.5" />
          <span>Book Visit</span>
        </button>
      </DialogTrigger>

      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border-zinc-200 bg-white p-6 shadow-2xl sm:max-w-lg dark:border-zinc-800 dark:bg-zinc-900">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-purple-600 dark:bg-purple-950/70 dark:text-purple-400">
              <Calendar className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Book a Property Visit
              </DialogTitle>
              <DialogDescription className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                {listingTitle}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* State 1: Availability failed to load */}
        {availabilityLoadError ? (
          <div className="mt-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <p>
                We couldn&apos;t load the landlord&apos;s visiting hours right
                now. Please refresh the page and try again.
              </p>
            </div>
          </div>
        ) : !availability ? (
          /* State 2: Landlord hasn't set visiting hours yet */
          <div className="mt-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <div className="flex items-start gap-2.5">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1">
                <p className="font-semibold">
                  This landlord hasn&apos;t set visiting hours yet.
                </p>
                <p className="text-amber-800/80 dark:text-amber-300/80">
                  You can use Chat Landlord to ask when the property is open for
                  visits.
                </p>
              </div>
            </div>
          </div>
        ) : submittedSummary ? (
          /* State 3: Request submitted successfully (checked before activeRequest so router.refresh() doesn't hide it) */
          <div className="mt-2 space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-100">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="space-y-1">
                  <p className="font-bold">Visit request sent!</p>
                  <p className="text-emerald-800 dark:text-emerald-200">
                    {formatDateReadable(submittedSummary.date)} •{" "}
                    {submittedSummary.label} • {submittedSummary.attendees}{" "}
                    {submittedSummary.attendees === 1 ? "person" : "people"}
                  </p>
                  <p className="text-[11px] text-emerald-700/90 dark:text-emerald-300/80">
                    The landlord will review your request. You can track its
                    status in My Visits.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-9 rounded-xl px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Done
              </button>
              <Link
                href="/dashboard/renter/visits"
                className="inline-flex h-9 items-center justify-center rounded-xl bg-purple-600 px-4 text-xs font-semibold text-white shadow-xs hover:bg-purple-700"
              >
                View My Visits
              </Link>
            </div>
          </div>
        ) : activeRequest && activeRequestCopy ? (
          /* State 4: Renter already has an active request for this listing */
          <div className="mt-2 space-y-4">
            <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-4 text-xs text-purple-950 dark:border-purple-900/50 dark:bg-purple-950/30 dark:text-purple-100">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-purple-600 dark:text-purple-400" />
                <p className="leading-relaxed font-medium">
                  {activeRequestCopy}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-9 rounded-xl px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Close
              </button>
              <Link
                href="/dashboard/renter/visits"
                className="inline-flex h-9 items-center justify-center rounded-xl bg-purple-600 px-4 text-xs font-semibold text-white shadow-xs hover:bg-purple-700"
              >
                View in My Visits
              </Link>
            </div>
          </div>
        ) : (
          /* State 5: Interactive booking form */
          <form onSubmit={handleSubmit} className="mt-2 space-y-5">
            {/* 1. Date picker (next 14 open days in PH time) */}
            <fieldset className="space-y-2">
              <legend className="block text-xs font-bold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                1. Choose a Date
              </legend>
              {datesWithSlots.every((d) => d.openSlots.length === 0) ? (
                <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-400">
                  No open visit dates are available in the next 14 days.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {datesWithSlots.map((d) => {
                    const hasOpenSlots = d.openSlots.length > 0;
                    const isSelected = effectiveDate === d.date;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        aria-pressed={isSelected}
                        disabled={!hasOpenSlots || submitting}
                        onClick={() => handleDateChange(d.date)}
                        className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center transition-all ${
                          isSelected
                            ? "border-purple-600 bg-purple-600 text-white shadow-xs"
                            : hasOpenSlots
                              ? "border-zinc-200 bg-white text-zinc-800 hover:border-purple-300 hover:bg-purple-50/50 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-200 dark:hover:border-purple-700"
                              : "cursor-not-allowed border-zinc-100 bg-zinc-50 text-zinc-400 opacity-50 dark:border-zinc-800/50 dark:bg-zinc-900"
                        }`}
                      >
                        <span
                          className={`text-[10px] font-semibold uppercase ${
                            isSelected
                              ? "text-purple-100"
                              : "text-zinc-400 dark:text-zinc-500"
                          }`}
                        >
                          {d.isToday ? "Today" : d.shortDay}
                        </span>
                        <span className="text-xs font-bold">{d.monthDay}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </fieldset>

            {/* 2. 60-minute time slot picker */}
            <fieldset className="space-y-2">
              <div className="flex items-center justify-between">
                <legend className="block text-xs font-bold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                  2. Choose a 1-Hour Slot
                </legend>
                <span className="flex items-center gap-1 text-[11px] text-zinc-400">
                  <Clock className="h-3 w-3" />
                  Philippine Time
                </span>
              </div>

              {currentDaySlots.length === 0 ? (
                <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-400">
                  No remaining slots for this date. Please pick another day.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {currentDaySlots.map((slot) => {
                    const key = `${effectiveDate}|${slot.startTime}`;
                    const isTaken = takenSlotKeys.has(key);
                    const isSelected =
                      selectedSlot?.startTime === slot.startTime &&
                      selectedSlot?.endTime === slot.endTime;

                    return (
                      <button
                        key={slot.startTime}
                        type="button"
                        aria-pressed={isSelected}
                        disabled={isTaken || submitting}
                        onClick={() => {
                          setSelectedSlot(slot);
                          setErrorMessage(null);
                        }}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                          isTaken
                            ? "cursor-not-allowed border-rose-200 bg-rose-50/60 text-rose-400 line-through dark:border-rose-900/40 dark:bg-rose-950/30"
                            : isSelected
                              ? "border-purple-600 bg-purple-600 text-white shadow-xs"
                              : "border-zinc-200 bg-white text-zinc-800 hover:border-purple-300 hover:bg-purple-50/50 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-200 dark:hover:border-purple-700"
                        }`}
                      >
                        <span>{slot.label}</span>
                        {isTaken && (
                          <span className="ml-1 text-[10px] font-bold no-underline">
                            Taken
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </fieldset>

            {/* 3. Attendees (1 to 5) */}
            <div className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-zinc-50/60 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-800/40">
              <div className="flex items-center gap-2.5">
                <Users className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                <div>
                  <p className="text-xs font-bold text-zinc-800 dark:text-zinc-100">
                    Number of Attendees
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {MIN_ATTENDEES} to {MAX_ATTENDEES} people
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={attendees <= MIN_ATTENDEES || submitting}
                  onClick={() =>
                    setAttendees((prev) => Math.max(MIN_ATTENDEES, prev - 1))
                  }
                  aria-label="Decrease attendees"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-6 text-center text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {attendees}
                </span>
                <button
                  type="button"
                  disabled={attendees >= MAX_ATTENDEES || submitting}
                  onClick={() =>
                    setAttendees((prev) => Math.min(MAX_ATTENDEES, prev + 1))
                  }
                  aria-label="Increase attendees"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 4. Optional message with 500-char counter */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="visit-message"
                  className="text-xs font-bold tracking-wider text-zinc-500 uppercase dark:text-zinc-400"
                >
                  Optional Note
                </label>
                <span
                  className={`text-[11px] font-medium ${
                    message.length >= MAX_MESSAGE_LENGTH
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-zinc-400"
                  }`}
                >
                  {message.length} / {MAX_MESSAGE_LENGTH}
                </span>
              </div>
              <textarea
                id="visit-message"
                rows={3}
                maxLength={MAX_MESSAGE_LENGTH}
                disabled={submitting}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Introduce yourself or share any questions for the visit..."
                className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-xs text-zinc-800 placeholder-zinc-400 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 focus:outline-none disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setOpen(false)}
                className="h-10 rounded-xl px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !effectiveDate || !selectedSlot}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 text-xs font-bold text-white shadow-xs transition-all hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{submitting ? "Sending..." : "Send Visit Request"}</span>
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
