"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Info, Loader2, X } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { saveVisitAvailabilityAction } from "@/app/dashboard/landlord/visit-requests/actions";
import {
  normalizeTimeHHMM,
  visitAvailabilitySchema,
  WEEKDAY_OPTIONS,
  WHOLE_HOUR_OPTIONS,
  type VisitAvailabilityInput,
} from "@/lib/validations/visit-availability";
import type { LandlordVisitAvailability } from "@/lib/visit-availability";

interface VisitAvailabilityFormProps {
  initialAvailability: LandlordVisitAvailability | null;
  loadError?: boolean;
  onDirtyChange?: (isDirty: boolean) => void;
  onClose?: () => void;
}

const FULL_DAY_NAMES: Record<number, string> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
  7: "Sunday",
};

function format12hLabel(hhmm: string): string {
  const parts = hhmm.split(":");
  const h = parseInt(parts[0], 10);
  const m = parts[1] ?? "00";
  if (Number.isNaN(h)) return hhmm;
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m} ${ampm}`;
}

/**
 * Landlord visit availability settings form (S3-01.3 / #106).
 * Layout 1: Available Days on top, Visiting Hours window below.
 */
export function VisitAvailabilityForm({
  initialAvailability,
  loadError = false,
  onDirtyChange,
  onClose,
}: VisitAvailabilityFormProps) {
  const router = useRouter();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const [savedOverride, setSavedOverride] =
    useState<VisitAvailabilityInput | null>(null);

  const baselineSchedule: VisitAvailabilityInput = useMemo(() => {
    if (savedOverride) return savedOverride;
    return initialAvailability
      ? {
          available_days: [...initialAvailability.available_days].sort(
            (a, b) => a - b,
          ),
          start_time: normalizeTimeHHMM(initialAvailability.start_time),
          end_time: normalizeTimeHHMM(initialAvailability.end_time),
        }
      : {
          available_days: [],
          start_time: "09:00",
          end_time: "17:00",
        };
  }, [initialAvailability, savedOverride]);

  const hasSavedSchedule = initialAvailability !== null;

  const {
    control,
    handleSubmit,
    setValue,
    reset,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<VisitAvailabilityInput>({
    resolver: zodResolver(visitAvailabilitySchema),
    defaultValues: initialAvailability
      ? {
          available_days: initialAvailability.available_days,
          start_time: normalizeTimeHHMM(initialAvailability.start_time),
          end_time: normalizeTimeHHMM(initialAvailability.end_time),
        }
      : {
          available_days: [],
          start_time: "09:00",
          end_time: "17:00",
        },
  });

  const watchedDays = useWatch({ control, name: "available_days" });
  const selectedDays = useMemo(() => watchedDays ?? [], [watchedDays]);
  const startTime = useWatch({ control, name: "start_time" }) ?? "09:00";
  const endTime = useWatch({ control, name: "end_time" }) ?? "17:00";

  const isActuallyDirty = useMemo(() => {
    if (startTime !== baselineSchedule.start_time) return true;
    if (endTime !== baselineSchedule.end_time) return true;
    if (selectedDays.length !== baselineSchedule.available_days.length)
      return true;
    const sortedSelected = [...selectedDays].sort((a, b) => a - b);
    return sortedSelected.some(
      (d, i) => d !== baselineSchedule.available_days[i],
    );
  }, [startTime, endTime, selectedDays, baselineSchedule]);

  useEffect(() => {
    onDirtyChange?.(isActuallyDirty);
  }, [isActuallyDirty, onDirtyChange]);

  useEffect(() => {
    if (saveSuccess) {
      const timer = setTimeout(() => {
        setSaveSuccess(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [saveSuccess]);

  const toggleDay = (day: number) => {
    setSaveError(null);
    setSaveSuccess(null);
    const exists = selectedDays.includes(day);
    const next = exists
      ? selectedDays.filter((d) => d !== day)
      : [...selectedDays, day].sort((a, b) => a - b);
    setValue("available_days", next, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const setPreset = (preset: "weekdays" | "all" | "clear") => {
    setSaveError(null);
    setSaveSuccess(null);
    let next: number[] = [];
    if (preset === "weekdays") next = [1, 2, 3, 4, 5];
    else if (preset === "all") next = [1, 2, 3, 4, 5, 6, 7];
    setValue("available_days", next, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const handleReset = () => {
    reset(baselineSchedule);
    setValue("available_days", baselineSchedule.available_days, {
      shouldDirty: false,
      shouldValidate: true,
    });
    setValue("start_time", baselineSchedule.start_time, {
      shouldDirty: false,
      shouldValidate: true,
    });
    setValue("end_time", baselineSchedule.end_time, {
      shouldDirty: false,
      shouldValidate: true,
    });
    setSaveError(null);
    setSaveSuccess(null);
  };

  const calculatedHours = useMemo(() => {
    const [sh] = startTime.split(":").map(Number);
    const [eh] = endTime.split(":").map(Number);
    if (Number.isNaN(sh) || Number.isNaN(eh)) return 0;
    return Math.max(0, eh - sh);
  }, [startTime, endTime]);

  const previewDaysText = useMemo(() => {
    if (selectedDays.length === 0) return "No days selected (Closed)";
    if (selectedDays.length === 7) return "All 7 Days (Monday – Sunday)";
    if (selectedDays.join(",") === "1,2,3,4,5")
      return "Weekdays only (Mon – Fri)";
    return selectedDays
      .map((d) => WEEKDAY_OPTIONS.find((x) => x.day === d)?.label ?? "")
      .filter(Boolean)
      .join(", ");
  }, [selectedDays]);

  const onSubmit = async (values: VisitAvailabilityInput) => {
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const result = await saveVisitAvailabilityAction(values);
      if (result.ok) {
        setSaveSuccess(
          "Visiting hours saved. Renters can now request visits during these times.",
        );
        const savedSnapshot: VisitAvailabilityInput = {
          available_days: [...values.available_days].sort((a, b) => a - b),
          start_time: values.start_time,
          end_time: values.end_time,
        };
        setSavedOverride(savedSnapshot);
        reset(savedSnapshot);
        router.refresh();
      } else {
        setSaveError(result.message);
      }
    } catch {
      setSaveError("We couldn't save your visiting hours. Please try again.");
    }
  };

  const secondaryBtn =
    "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11";
  const primaryBtn =
    "border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11";

  return (
    <section
      aria-labelledby="visit-hours-title"
      className="border-divider bg-surface grid gap-4 rounded-xl border p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id="visit-hours-title"
            className="text-[1.35rem] leading-[1.13] font-bold tracking-[-0.024em]"
          >
            Visiting days and hours
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Set recurring one-hour visits in Philippine time.
          </p>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className={secondaryBtn}>
            <X className="size-4" aria-hidden="true" />
            Close
          </button>
        )}
      </div>

      {loadError ? (
        <div
          role="alert"
          className="bg-danger-bg text-danger flex items-start gap-2.5 rounded-lg px-3.5 py-3 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">Couldn&apos;t load your visiting hours</p>
            <p className="mt-0.5 text-xs opacity-90">
              Please refresh the page to try again before making changes.
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-3.5">
          {!hasSavedSchedule && !saveSuccess && (
            <div className="bg-warn-bg text-warn flex items-start gap-2.5 rounded-lg px-3.5 py-2.5 text-xs">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                <strong className="font-bold">
                  No visiting hours set yet.
                </strong>{" "}
                Renters can&apos;t request a visit until you select your
                available days, set your hours, and save.
              </p>
            </div>
          )}

          {saveError && (
            <div
              role="alert"
              className="bg-danger-bg text-danger flex items-start gap-2.5 rounded-lg px-3.5 py-2.5 text-xs font-medium"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p>{saveError}</p>
            </div>
          )}

          {saveSuccess && (
            <div
              role="status"
              className="bg-good-bg text-good flex items-start gap-2.5 rounded-lg px-3.5 py-2.5 text-xs font-medium"
            >
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p>{saveSuccess}</p>
            </div>
          )}

          <div className="grid gap-2.5">
            <strong className="text-sm font-bold">Available days</strong>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPreset("weekdays")}
                className={secondaryBtn}
              >
                Weekdays
              </button>
              <button
                type="button"
                onClick={() => setPreset("all")}
                className={secondaryBtn}
              >
                Every day
              </button>
              <button
                type="button"
                onClick={() => setPreset("clear")}
                className={secondaryBtn}
              >
                Clear days
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {WEEKDAY_OPTIONS.map(({ day, label }) => {
                const checked = selectedDays.includes(day);
                return (
                  <label
                    key={day}
                    className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-[7px] border px-3 py-1.5 text-[0.82rem] font-semibold transition-colors ${
                      checked
                        ? "border-ring bg-accent/40 text-foreground"
                        : "border-divider bg-surface text-foreground hover:bg-subtle"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isSubmitting}
                      onChange={() => toggleDay(day)}
                      aria-label={FULL_DAY_NAMES[day]}
                      className="size-4 accent-purple-700 dark:accent-purple-400"
                    />
                    <span>{label}</span>
                  </label>
                );
              })}
            </div>

            {errors.available_days?.message && (
              <p role="alert" className="text-danger text-xs font-medium">
                {errors.available_days.message}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1.5">
              <label htmlFor="start_time" className="text-sm font-bold">
                Start time
              </label>
              <Select
                value={startTime}
                disabled={isSubmitting}
                onValueChange={(val) => {
                  setSaveError(null);
                  setSaveSuccess(null);
                  setValue("start_time", val, {
                    shouldValidate: true,
                    shouldDirty: true,
                  });
                  void trigger("end_time");
                }}
              >
                <SelectTrigger
                  id="start_time"
                  aria-invalid={Boolean(errors.start_time)}
                  className="bg-surface min-h-[42px] min-w-[140px]"
                >
                  <SelectValue placeholder="Select start time" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {WHOLE_HOUR_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="end_time" className="text-sm font-bold">
                End time
              </label>
              <Select
                value={endTime}
                disabled={isSubmitting}
                onValueChange={(val) => {
                  setSaveError(null);
                  setSaveSuccess(null);
                  setValue("end_time", val, {
                    shouldValidate: true,
                    shouldDirty: true,
                  });
                  void trigger("end_time");
                }}
              >
                <SelectTrigger
                  id="end_time"
                  aria-invalid={Boolean(errors.end_time)}
                  className="bg-surface min-h-[42px] min-w-[140px]"
                >
                  <SelectValue placeholder="Select end time" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {WHOLE_HOUR_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <span className="text-muted-foreground pb-2.5 text-xs tabular-nums">
              {calculatedHours > 0
                ? `${calculatedHours} bookable ${calculatedHours === 1 ? "slot" : "slots"} per day · ${previewDaysText} (${format12hLabel(startTime)}–${format12hLabel(endTime)})`
                : "End time must be after start time."}
            </span>
          </div>

          {(errors.start_time?.message || errors.end_time?.message) && (
            <p role="alert" className="text-danger text-xs font-medium">
              {errors.start_time?.message || errors.end_time?.message}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isSubmitting || !isActuallyDirty}
              onClick={handleReset}
              className={secondaryBtn}
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={primaryBtn}
            >
              {isSubmitting && (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              )}
              <span>{isSubmitting ? "Saving…" : "Save availability"}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
