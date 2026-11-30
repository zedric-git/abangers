"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Info,
  Loader2,
  Save,
} from "lucide-react";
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

/**
 * Landlord visit availability settings form (S3-01.3 / #106).
 * Loads saved days & whole-hour window from landlord_visit_availability,
 * shows an explicit empty state when no hours are saved yet, and saves via RLS.
 */
export function VisitAvailabilityForm({
  initialAvailability,
  loadError = false,
}: VisitAvailabilityFormProps) {
  const router = useRouter();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const hasSavedSchedule = initialAvailability !== null;

  const {
    control,
    handleSubmit,
    setValue,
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

  const selectedDays = useWatch({ control, name: "available_days" });
  const startTime = useWatch({ control, name: "start_time" });
  const endTime = useWatch({ control, name: "end_time" });

  const toggleDay = (day: number) => {
    setSaveError(null);
    setSaveSuccess(null);
    const exists = selectedDays.includes(day);
    const next = exists
      ? selectedDays.filter((d) => d !== day)
      : [...selectedDays, day].sort((a, b) => a - b);
    setValue("available_days", next, { shouldValidate: true });
  };

  const onSubmit = async (values: VisitAvailabilityInput) => {
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const result = await saveVisitAvailabilityAction(values);
      if (result.ok) {
        setSaveSuccess(
          "Visiting hours saved. Renters can now request visits during these times.",
        );
        router.refresh();
      } else {
        setSaveError(result.message);
      }
    } catch {
      setSaveError("We couldn't save your visiting hours. Please try again.");
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <Calendar className="h-5 w-5 text-purple-600 dark:text-purple-400" />
          <h2 className="text-lg font-bold">Visit Availability Settings</h2>
        </div>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          60-minute slots (whole hours only)
        </span>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">
              Couldn&apos;t load your visiting hours
            </p>
            <p className="mt-0.5 text-rose-700 dark:text-rose-300">
              Please refresh the page to try again before making changes.
            </p>
          </div>
        </div>
      ) : (
        <>
          {!hasSavedSchedule && !saveSuccess && (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">No visiting hours set yet</p>
                <p className="mt-0.5 text-amber-700 dark:text-amber-300">
                  Renters can&apos;t request a visit until you select your
                  available days, set your hours, and save.
                </p>
              </div>
            </div>
          )}

          {saveError && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="font-medium">{saveError}</p>
            </div>
          )}

          {saveSuccess && (
            <div
              role="status"
              className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="font-medium">{saveSuccess}</p>
            </div>
          )}

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                Available Days for Physical Visits
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {WEEKDAY_OPTIONS.map(({ day }) => {
                  const checked = selectedDays.includes(day);
                  const isSunday = day === 7;
                  return (
                    <button
                      key={day}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      disabled={isSubmitting}
                      onClick={() => toggleDay(day)}
                      className={`group relative flex items-center justify-between rounded-2xl border-2 p-3 text-left transition-all ${
                        isSunday ? "col-span-2" : ""
                      } ${
                        checked
                          ? "border-purple-600 bg-purple-50/70 text-zinc-950 shadow-2xs dark:border-purple-500 dark:bg-purple-950/40 dark:text-zinc-50"
                          : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50/80 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400 dark:hover:border-zinc-700"
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className="text-xs font-bold tracking-tight">
                          {FULL_DAY_NAMES[day]}
                        </span>
                        <span
                          className={`text-[10px] font-semibold transition-colors ${
                            checked
                              ? "text-purple-600 dark:text-purple-400"
                              : "text-zinc-400 dark:text-zinc-500"
                          }`}
                        >
                          {checked ? "Available" : "Unavailable"}
                        </span>
                      </div>

                      <div
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-lg transition-all ${
                          checked
                            ? "bg-purple-600 text-white shadow-2xs dark:bg-purple-500"
                            : "border-2 border-zinc-300 bg-white group-hover:border-purple-400 dark:border-zinc-700 dark:bg-zinc-800"
                        }`}
                      >
                        {checked && (
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
              {errors.available_days?.message && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {errors.available_days.message}
                </p>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                Daily Visiting Hours
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Earliest Start Time
                  </label>
                  <Select
                    disabled={isSubmitting}
                    value={startTime}
                    onValueChange={(val) => {
                      setSaveError(null);
                      setSaveSuccess(null);
                      setValue("start_time", val, { shouldValidate: true });
                    }}
                  >
                    <SelectTrigger className="h-10! w-full rounded-xl border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-100">
                      <SelectValue placeholder="Start time" />
                    </SelectTrigger>
                    <SelectContent className="max-h-60 rounded-xl border-zinc-200 bg-white text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900">
                      {WHOLE_HOUR_OPTIONS.map((opt) => (
                        <SelectItem
                          key={opt.value}
                          value={opt.value}
                          className="rounded-lg text-xs focus:bg-purple-50 focus:text-purple-700 dark:focus:bg-purple-950/60 dark:focus:text-purple-300"
                        >
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.start_time?.message && (
                    <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                      {errors.start_time.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Latest End Time
                  </label>
                  <Select
                    disabled={isSubmitting}
                    value={endTime}
                    onValueChange={(val) => {
                      setSaveError(null);
                      setSaveSuccess(null);
                      setValue("end_time", val, { shouldValidate: true });
                    }}
                  >
                    <SelectTrigger className="h-10! w-full rounded-xl border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-100">
                      <SelectValue placeholder="End time" />
                    </SelectTrigger>
                    <SelectContent className="max-h-60 rounded-xl border-zinc-200 bg-white text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900">
                      {WHOLE_HOUR_OPTIONS.map((opt) => (
                        <SelectItem
                          key={opt.value}
                          value={opt.value}
                          className="rounded-lg text-xs focus:bg-purple-50 focus:text-purple-700 dark:focus:bg-purple-950/60 dark:focus:text-purple-300"
                        >
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.end_time?.message && (
                    <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                      {errors.end_time.message}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex justify-end border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-purple-600 px-5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{isSubmitting ? "Saving..." : "Save Visiting Hours"}</span>
            </button>
          </div>
        </>
      )}
    </form>
  );
}
