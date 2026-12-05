"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Info,
  Loader2,
  RotateCcw,
  Save,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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

function parseTypedHour(
  raw: string,
  defaultPeriod?: "am" | "pm",
): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  // 1. Explicit 12h: e.g. "9am", "9:00 am", "5pm", "12 pm", "5p", "9a"
  const match12 = trimmed.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])m?$/);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = match12[2] ?? "00";
    const period = match12[3]; // 'a' or 'p'
    if (h >= 1 && h <= 12) {
      if (period === "p" && h < 12) h += 12;
      if (period === "a" && h === 12) h = 0;
      return `${String(h).padStart(2, "0")}:${m}`;
    }
  }

  // 2. 24h format: e.g. "14:00", "09:00", "14", "17" (>= 13 is unambiguously 24h)
  const match24 = trimmed.match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (match24) {
    let h = parseInt(match24[1], 10);
    const m = match24[2] ?? "00";
    if (h >= 13 && h <= 23) {
      return `${String(h).padStart(2, "0")}:${m}`;
    }
    if (h >= 0 && h <= 12) {
      if (defaultPeriod === "pm" && h >= 1 && h <= 11) {
        h += 12;
      }
      return `${String(h).padStart(2, "0")}:${m}`;
    }
  }

  return null;
}

function TimeCombobox({
  id,
  label,
  value,
  disabled,
  error,
  onChange,
  onOffMinutesError,
}: {
  id: string;
  label: string;
  value: string;
  disabled?: boolean;
  error?: string;
  onChange: (val: string) => void;
  onOffMinutesError?: (typedVal: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [prevValue, setPrevValue] = useState(value);
  const [typedText, setTypedText] = useState(() => format12hLabel(value));
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync state during render when value changes (e.g. from Reset or load)
  if (value !== prevValue) {
    setPrevValue(value);
    setTypedText(format12hLabel(value));
  }

  const defaultPeriod: "am" | "pm" = id === "end_time" ? "pm" : "am";

  const filteredOptions = useMemo(() => {
    if (!isOpen) return WHOLE_HOUR_OPTIONS;
    const q = typedText.trim().toLowerCase();
    const currentFormatted = format12hLabel(value).toLowerCase();

    // When text is empty or matches current value, show ALL options so dropdown is full
    if (!q || q === currentFormatted) {
      return WHOLE_HOUR_OPTIONS;
    }

    // Filter by period alone: "am" or "pm"
    if (q === "a" || q === "am") {
      return WHOLE_HOUR_OPTIONS.filter((opt) =>
        opt.label.toLowerCase().includes("am"),
      );
    }
    if (q === "p" || q === "pm") {
      return WHOLE_HOUR_OPTIONS.filter((opt) =>
        opt.label.toLowerCase().includes("pm"),
      );
    }

    // Match typed hour format: e.g. "4", "4:00", "04:00", "4pm", "4p", "16", "16:00"
    const match = q.match(/^(\d{1,2})(?::(\d{0,2}))?\s*([ap])?m?$/);
    if (match) {
      const num = parseInt(match[1], 10);
      const minutes = match[2];
      const period = match[3]; // 'a' or 'p'

      // If minutes are typed and not "00" / "0", it cannot match whole hours
      if (
        minutes !== undefined &&
        minutes !== "" &&
        minutes !== "0" &&
        minutes !== "00"
      ) {
        return [];
      }

      return WHOLE_HOUR_OPTIONS.filter((opt) => {
        const hour24 = parseInt(opt.value, 10);
        const hour12 = hour24 % 12 || 12;
        const optPeriod = hour24 >= 12 ? "p" : "a";

        // If user typed period (e.g. 'a' or 'p'), it must match
        if (period && optPeriod !== period) {
          return false;
        }

        // Match exact 12-hour hour (e.g. 4 matches 4:00 AM and 4:00 PM, never 2:00 PM / 14:00)
        if (hour12 === num) return true;

        // Match exact 24-hour hour (e.g. 16 matches 4:00 PM, 14 matches 2:00 PM)
        if (hour24 === num) return true;

        return false;
      });
    }

    // Fallback: match by full label without fuzzy partial number overlap
    return WHOLE_HOUR_OPTIONS.filter((opt) =>
      opt.label.toLowerCase().includes(q),
    );
  }, [isOpen, typedText, value]);

  const commitTypedValue = useCallback(
    (textToCommit: string) => {
      const trimmed = textToCommit.trim();
      const currentFormatted = format12hLabel(value).toLowerCase();

      if (!trimmed || trimmed.toLowerCase() === currentFormatted) {
        setTypedText(format12hLabel(value));
        return;
      }

      // Detect fractional/off-minutes like "4:30", "8:15 pm", "14:45"
      const offMinuteMatch = trimmed.match(
        /^(\d{1,2}):(\d{1,2})\s*([ap])?m?$/i,
      );
      if (
        offMinuteMatch &&
        offMinuteMatch[2] !== "00" &&
        offMinuteMatch[2] !== "0"
      ) {
        onOffMinutesError?.(trimmed);
        setTypedText(format12hLabel(value));
        return;
      }

      const parsed = parseTypedHour(trimmed, defaultPeriod);
      if (parsed && WHOLE_HOUR_OPTIONS.some((o) => o.value === parsed)) {
        onChange(parsed);
        setTypedText(format12hLabel(parsed));
      } else {
        // Revert if unrecognized
        setTypedText(format12hLabel(value));
      }
    },
    [defaultPeriod, onChange, onOffMinutesError, value],
  );

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (hhmm: string) => {
    onChange(hhmm);
    setTypedText(format12hLabel(hhmm));
    setIsOpen(false);
  };

  return (
    <div className="relative space-y-1.5" ref={containerRef}>
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          value={isOpen ? typedText : format12hLabel(value)}
          disabled={disabled}
          onChange={(e) => {
            setTypedText(e.target.value);
            setIsOpen(true);
          }}
          onFocus={(e) => {
            setTypedText(format12hLabel(value));
            setIsOpen(true);
            e.target.select();
          }}
          onBlur={() => {
            commitTypedValue(typedText);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitTypedValue(typedText);
              setIsOpen(false);
            } else if (e.key === "Escape") {
              setIsOpen(false);
              setTypedText(format12hLabel(value));
            }
          }}
          placeholder="e.g. 9:00 AM or 17:00"
          className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 pr-9 text-xs font-semibold text-zinc-800 placeholder-zinc-400 transition-all focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => {
            if (!isOpen) {
              setTypedText(format12hLabel(value));
            }
            setIsOpen((prev) => !prev);
          }}
          className="absolute top-3 right-2.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
          aria-label={`Toggle ${label} options`}
        >
          <ChevronDown className="h-5 w-5" />
        </button>
      </div>

      {isOpen && (
        <div className="absolute right-0 left-0 z-30 mt-1 max-h-56 space-y-0.5 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
          {filteredOptions.length > 0 ? (
            filteredOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(opt.value);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                  opt.value === value
                    ? "bg-purple-600 font-bold text-white shadow-2xs"
                    : "text-zinc-700 hover:bg-purple-50 hover:text-purple-700 dark:text-zinc-300 dark:hover:bg-purple-950/60 dark:hover:text-purple-300"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`font-mono text-[10px] ${
                    opt.value === value ? "text-purple-200" : "text-zinc-400"
                  }`}
                >
                  {opt.value}
                </span>
              </button>
            ))
          ) : (
            <div className="p-3 text-center text-xs text-zinc-400">
              <p className="font-medium text-zinc-600 dark:text-zinc-300">
                No matching hours
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Type e.g. &ldquo;9 AM&rdquo;, &ldquo;5 PM&rdquo;, or
                &ldquo;17:00&rdquo;
              </p>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setTypedText("");
                }}
                className="mt-2 text-xs font-semibold text-purple-600 hover:text-purple-700 dark:text-purple-400"
              >
                Show all hours
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Landlord visit availability settings form (S3-01.3 / #106).
 * Layout 1: Available Days on top, Visiting Hours window below.
 */
export function VisitAvailabilityForm({
  initialAvailability,
  loadError = false,
  onDirtyChange,
}: VisitAvailabilityFormProps) {
  const router = useRouter();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [invalidHoursModalOpen, setInvalidHoursModalOpen] = useState(false);
  const invalidHoursConfirmRef = useRef<HTMLButtonElement>(null);

  const [offMinutesModalOpen, setOffMinutesModalOpen] = useState(false);
  const [offMinutesTypedValue, setOffMinutesTypedValue] = useState("");
  const offMinutesConfirmRef = useRef<HTMLButtonElement>(null);

  const handleOffMinutesError = (typedVal: string) => {
    setOffMinutesTypedValue(typedVal);
    setOffMinutesModalOpen(true);
  };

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

  const handleTimeChange = (type: "start" | "end", val: string) => {
    setSaveError(null);
    setSaveSuccess(null);
    setValue(type === "start" ? "start_time" : "end_time", val, {
      shouldValidate: true,
      shouldDirty: true,
    });
    const nextStart = type === "start" ? val : startTime;
    const nextEnd = type === "end" ? val : endTime;
    const [sh] = nextStart.split(":").map(Number);
    const [eh] = nextEnd.split(":").map(Number);
    if (!Number.isNaN(sh) && !Number.isNaN(eh) && eh <= sh) {
      setInvalidHoursModalOpen(true);
    }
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

    const [sh] = values.start_time.split(":").map(Number);
    const [eh] = values.end_time.split(":").map(Number);
    if (!Number.isNaN(sh) && !Number.isNaN(eh) && eh <= sh) {
      setInvalidHoursModalOpen(true);
      return;
    }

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

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-100 text-purple-600 dark:bg-purple-950/70 dark:text-purple-400">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Visiting Days &amp; Hours
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Configure recurring weekly availability for physical property
              visits
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700 dark:border-purple-800 dark:bg-purple-950/50 dark:text-purple-300">
          <span className="h-1.5 w-1.5 rounded-full bg-purple-500"></span>
          60-min whole hour slots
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

          <div className="mt-6 space-y-6">
            {/* SECTION 1: Available Days (Full Width on Top) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                    1. Select Available Days
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Which days of the week are you open to host renter visits?
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setPreset("weekdays")}
                    className="font-semibold text-purple-600 hover:text-purple-700 hover:underline dark:text-purple-400"
                  >
                    Mon–Fri
                  </button>
                  <span className="text-zinc-300 dark:text-zinc-700">•</span>
                  <button
                    type="button"
                    onClick={() => setPreset("all")}
                    className="font-semibold text-purple-600 hover:text-purple-700 hover:underline dark:text-purple-400"
                  >
                    All 7 Days
                  </button>
                  <span className="text-zinc-300 dark:text-zinc-700">•</span>
                  <button
                    type="button"
                    onClick={() => setPreset("clear")}
                    className="font-semibold text-zinc-500 hover:text-zinc-700 hover:underline dark:text-zinc-400"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Day Cards Grid: 7 days across on desktop, 4 on sm, 2 on mobile */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                {WEEKDAY_OPTIONS.map(({ day }) => {
                  const checked = selectedDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      disabled={isSubmitting}
                      onClick={() => toggleDay(day)}
                      className={`group relative flex flex-col justify-between gap-3 rounded-2xl border-2 p-3 text-left transition-all ${
                        checked
                          ? "border-purple-600 bg-purple-50/70 text-zinc-950 shadow-2xs dark:border-purple-500 dark:bg-purple-950/40 dark:text-zinc-50"
                          : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50/80 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400 dark:hover:border-zinc-700"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold tracking-tight">
                          {FULL_DAY_NAMES[day]}
                        </span>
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
                      </div>

                      <span
                        className={`text-[10px] font-semibold transition-colors ${
                          checked
                            ? "text-purple-600 dark:text-purple-400"
                            : "text-zinc-400 dark:text-zinc-500"
                        }`}
                      >
                        {checked ? "Available" : "Closed"}
                      </span>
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

            {/* SECTION 2: Visiting Hours (Below Days) */}
            <div className="space-y-3 border-t border-zinc-100 pt-5 dark:border-zinc-800">
              <div>
                <h3 className="text-xs font-bold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                  2. Daily Visiting Hours Window
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Type or choose your earliest start and latest end times
                  (60-minute whole-hour slots).
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TimeCombobox
                  id="start_time"
                  label="Earliest Start Time"
                  value={startTime}
                  disabled={isSubmitting}
                  error={errors.start_time?.message}
                  onChange={(val) => handleTimeChange("start", val)}
                  onOffMinutesError={handleOffMinutesError}
                />

                <TimeCombobox
                  id="end_time"
                  label="Latest End Time"
                  value={endTime}
                  disabled={isSubmitting}
                  error={errors.end_time?.message}
                  onChange={(val) => handleTimeChange("end", val)}
                  onOffMinutesError={handleOffMinutesError}
                />
              </div>

              {/* Calculated Window Banner */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs transition-colors ${
                  calculatedHours > 0
                    ? "border-purple-100 bg-purple-50/50 text-purple-900 dark:border-purple-900/40 dark:bg-purple-950/30 dark:text-purple-200"
                    : "border-rose-200 bg-rose-50/90 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {calculatedHours > 0 ? (
                    <Clock className="h-4 w-4 shrink-0 text-purple-600 dark:text-purple-400" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  )}
                  <span>
                    Calculated Window:{" "}
                    <strong
                      className={
                        calculatedHours > 0
                          ? "text-purple-950 dark:text-purple-100"
                          : "font-bold text-rose-700 dark:text-rose-300"
                      }
                    >
                      {calculatedHours > 0
                        ? `${calculatedHours} hour${calculatedHours > 1 ? "s" : ""}`
                        : "Invalid window"}
                    </strong>{" "}
                    <span
                      className={
                        calculatedHours > 0
                          ? "text-purple-700 dark:text-purple-300"
                          : "text-rose-600 dark:text-rose-300"
                      }
                    >
                      {calculatedHours > 0
                        ? `(${calculatedHours} bookable 1-hour slots per day)`
                        : "(End time must be after start time)"}
                    </span>
                  </span>
                </span>
                <span
                  className={`text-[11px] ${
                    calculatedHours > 0
                      ? "text-zinc-500 dark:text-zinc-400"
                      : "font-medium text-rose-600 dark:text-rose-400"
                  }`}
                >
                  Whole hours only
                </span>
              </div>
            </div>

            {/* SECTION 3: Live Renter Summary Preview */}
            <div className="rounded-2xl border border-zinc-100 bg-zinc-50/80 p-4 dark:border-zinc-800/80 dark:bg-zinc-800/40">
              <span className="text-[11px] font-bold tracking-wider text-zinc-400 uppercase">
                What Renters Will See When Booking
              </span>
              <div className="mt-2 flex flex-col justify-between gap-2 text-xs sm:flex-row sm:items-center">
                <div>
                  <span
                    className={`font-bold ${
                      selectedDays.length === 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-zinc-800 dark:text-zinc-200"
                    }`}
                  >
                    {previewDaysText}
                  </span>
                  <span className="mx-1.5 text-zinc-400">•</span>
                  <span className="text-zinc-600 dark:text-zinc-300">
                    {format12hLabel(startTime)} – {format12hLabel(endTime)}
                  </span>
                </div>
                {selectedDays.length > 0 && calculatedHours > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    Ready to receive visits
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Changes take effect immediately for upcoming renter slot pickers.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSubmitting || !isActuallyDirty}
                onClick={handleReset}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-purple-600 px-6 text-xs font-semibold text-white shadow-xs transition-all hover:bg-purple-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>
                  {isSubmitting ? "Saving..." : "Save Visiting Hours"}
                </span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Invalid Hours Error Dialog (Recommendation B) */}
      <AlertDialog
        open={invalidHoursModalOpen}
        onOpenChange={setInvalidHoursModalOpen}
      >
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            invalidHoursConfirmRef.current?.focus();
          }}
          className="gap-0 rounded-2xl border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <AlertDialogTitle className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Invalid Visiting Hours Window
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                Your Latest End Time (
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {format12hLabel(endTime)}
                </strong>
                ) must be after your Earliest Start Time (
                <strong className="text-zinc-800 dark:text-zinc-200">
                  {format12hLabel(startTime)}
                </strong>
                ). Physical property visits run in 60-minute slots, so please
                choose an end time later in the day.
              </AlertDialogDescription>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              ref={invalidHoursConfirmRef}
              type="button"
              onClick={() => setInvalidHoursModalOpen(false)}
              className="inline-flex h-9 items-center justify-center rounded-xl bg-purple-600 px-4 text-xs font-semibold text-white shadow-2xs hover:bg-purple-700"
            >
              Adjust Hours
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Off-Minutes Warning Dialog */}
      <AlertDialog
        open={offMinutesModalOpen}
        onOpenChange={setOffMinutesModalOpen}
      >
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            offMinutesConfirmRef.current?.focus();
          }}
          className="gap-0 rounded-2xl border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
              <Clock className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <AlertDialogTitle className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Whole Hours Only
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                You entered{" "}
                <strong className="text-zinc-800 dark:text-zinc-200">
                  &ldquo;{offMinutesTypedValue}&rdquo;
                </strong>
                . Physical visits in Abangers run in 60-minute whole-hour slots
                (such as 4:00 PM or 5:00 PM). Fractional minutes like :15 or :30
                cannot be booked by renters.
              </AlertDialogDescription>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              ref={offMinutesConfirmRef}
              type="button"
              onClick={() => setOffMinutesModalOpen(false)}
              className="inline-flex h-9 items-center justify-center rounded-xl bg-purple-600 px-4 text-xs font-semibold text-white shadow-2xs hover:bg-purple-700"
            >
              Choose a Whole Hour
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
