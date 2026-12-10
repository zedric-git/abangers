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
  MessageSquare,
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
    const statusLabel =
      activeRequest.status === "confirmed" ? "Confirmed" : "Pending approval";
    return `You've asked to visit this on ${dateText} (${timeText}) — ${statusLabel}.`;
  }, [activeRequest]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="btn-lime-depth border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-sm font-bold transition-colors focus-visible:outline-2"
        >
          <Calendar className="size-4" aria-hidden="true" />
          <span>Book Visit</span>
        </button>
      </DialogTrigger>

      <DialogContent className="border-divider bg-surface max-h-[90vh] overflow-y-auto rounded-xl border p-6 shadow-2xl sm:max-w-lg">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex items-center gap-3">
            <div className="bg-accent text-accent-foreground flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-foreground text-base font-bold">
                Book a Property Visit
              </DialogTitle>
              <DialogDescription className="text-muted-foreground truncate text-xs">
                {listingTitle}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* State 1: Availability failed to load */}
        {availabilityLoadError ? (
          <div className="border-divider bg-error-bg text-error-text mt-2 rounded-xl border p-4 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <p>
                We couldn&apos;t load the landlord&apos;s visiting hours right
                now. Please refresh the page and try again.
              </p>
            </div>
          </div>
        ) : !availability ? (
          /* State 2: Landlord hasn't set visiting hours yet */
          <div className="mt-2 space-y-4">
            <div className="border-divider bg-warn-bg text-warn rounded-xl border p-4 text-xs">
              <div className="flex items-start gap-2.5">
                <CalendarClock
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold">
                    This landlord hasn&apos;t set visiting hours yet.
                  </p>
                  <p className="opacity-90">
                    Message the landlord directly to ask when the property is
                    open for visits.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border px-4 text-xs font-semibold focus-visible:outline-2"
              >
                Close
              </button>
              <Link
                href={`/dashboard/renter/messages?listing=${listingId}`}
                onClick={() => setOpen(false)}
                className="btn-lime-depth border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-4 text-xs font-bold focus-visible:outline-2"
              >
                <MessageSquare className="size-3.5" aria-hidden="true" />
                <span>Message landlord</span>
              </Link>
            </div>
          </div>
        ) : submittedSummary ? (
          /* State 3: Request submitted successfully (checked before activeRequest so router.refresh() doesn't hide it) */
          <div className="mt-2 space-y-4">
            <div className="border-divider bg-good-bg text-good rounded-xl border p-4 text-xs">
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-bold">Visit request sent!</p>
                  <p>
                    {formatDateReadable(submittedSummary.date)} •{" "}
                    {submittedSummary.label} • {submittedSummary.attendees}{" "}
                    {submittedSummary.attendees === 1 ? "person" : "people"}
                  </p>
                  <p className="text-[11px] opacity-90">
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
                className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border px-4 text-xs font-semibold focus-visible:outline-2"
              >
                Done
              </button>
              <Link
                href="/dashboard/renter/visits"
                className="btn-lime-depth border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-10 items-center justify-center rounded-lg border px-4 text-xs font-bold focus-visible:outline-2"
              >
                View My Visits
              </Link>
            </div>
          </div>
        ) : activeRequest && activeRequestCopy ? (
          /* State 4: Renter already has an active request for this listing */
          <div className="mt-2 space-y-4">
            <div className="border-divider bg-accent text-accent-foreground rounded-xl border p-4 text-xs">
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <p className="leading-relaxed font-medium">
                  {activeRequestCopy}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border px-4 text-xs font-semibold focus-visible:outline-2"
              >
                Close
              </button>
              <Link
                href="/dashboard/renter/visits"
                className="btn-lime-depth border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-10 items-center justify-center rounded-lg border px-4 text-xs font-bold focus-visible:outline-2"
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
              <legend className="text-muted-foreground block text-xs font-bold tracking-wider uppercase">
                1. Choose a Date
              </legend>
              {datesWithSlots.every((d) => d.openSlots.length === 0) ? (
                <p className="border-divider bg-subtle text-muted-foreground rounded-xl border p-3 text-xs">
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
                        className={`focus-visible:outline-ring flex min-h-11 flex-col items-center justify-center rounded-lg border px-2 py-2 text-center transition-colors focus-visible:outline-2 ${
                          isSelected
                            ? "border-primary-border-hover bg-primary text-primary-foreground shadow-xs"
                            : hasOpenSlots
                              ? "border-divider bg-background text-foreground hover:border-accent-foreground hover:bg-accent cursor-pointer"
                              : "border-divider bg-subtle text-muted-foreground cursor-not-allowed opacity-50"
                        }`}
                      >
                        <span
                          className={`text-[10px] font-semibold uppercase ${
                            isSelected
                              ? "text-primary-foreground/80"
                              : "text-muted-foreground"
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
              <legend className="text-muted-foreground flex w-full items-center justify-between text-xs font-bold tracking-wider uppercase">
                <span>2. Choose a 1-Hour Slot</span>
                <span className="text-muted-foreground flex items-center gap-1 text-[11px] font-normal tracking-normal normal-case">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Philippine Time
                </span>
              </legend>

              {currentDaySlots.length === 0 ? (
                <p className="border-divider bg-subtle text-muted-foreground rounded-xl border p-3 text-xs">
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
                        className={`focus-visible:outline-ring flex min-h-11 items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 ${
                          isTaken
                            ? "border-divider bg-error-bg text-error-text cursor-not-allowed opacity-75"
                            : isSelected
                              ? "border-primary-border-hover bg-primary text-primary-foreground shadow-xs"
                              : "border-divider bg-background text-foreground hover:border-accent-foreground hover:bg-accent cursor-pointer"
                        }`}
                      >
                        <span className={isTaken ? "line-through" : undefined}>
                          {slot.label}
                        </span>
                        {isTaken && (
                          <span className="ml-1 text-[10px] font-bold">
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
            <div className="border-divider bg-background flex items-center justify-between rounded-xl border px-4 py-3">
              <div className="flex items-center gap-2.5">
                <Users
                  className="text-accent-foreground h-4 w-4"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-foreground text-xs font-bold">
                    Number of Attendees
                  </p>
                  <p className="text-muted-foreground text-[11px]">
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
                  className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="text-foreground w-6 text-center text-sm font-bold tabular-nums">
                  {attendees}
                </span>
                <button
                  type="button"
                  disabled={attendees >= MAX_ATTENDEES || submitting}
                  onClick={() =>
                    setAttendees((prev) => Math.min(MAX_ATTENDEES, prev + 1))
                  }
                  aria-label="Increase attendees"
                  className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 4. Optional message with 500-char counter */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="visit-message"
                  className="text-muted-foreground text-xs font-bold tracking-wider uppercase"
                >
                  Optional Note
                </label>
                <span
                  className={`text-[11px] font-medium tabular-nums ${
                    message.length >= MAX_MESSAGE_LENGTH
                      ? "text-error-text"
                      : "text-muted-foreground"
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
                className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-ring w-full rounded-lg border px-3.5 py-2.5 text-sm focus-visible:outline-2 disabled:opacity-60"
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="border-divider bg-error-bg text-error-text flex items-start gap-2.5 rounded-xl border p-3 text-xs"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="border-divider flex items-center justify-end gap-2.5 border-t pt-4">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setOpen(false)}
                className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg border px-4 text-xs font-semibold focus-visible:outline-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !effectiveDate || !selectedSlot}
                className="btn-lime-depth border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border px-5 text-xs font-bold transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                )}
                <span>{submitting ? "Sending..." : "Send Visit Request"}</span>
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
