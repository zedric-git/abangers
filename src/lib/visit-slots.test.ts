import { describe, expect, it } from "vitest";
import {
  generateDaySlots,
  getAvailableDatesForNextDays,
  getIsoWeekday,
  getManilaTodayString,
  isValidSlotForAvailability,
  VISIT_SLOT_MINUTES,
} from "./visit-slots";

describe("VISIT_SLOT_MINUTES", () => {
  it("is 60 minutes", () => {
    expect(VISIT_SLOT_MINUTES).toBe(60);
  });
});

describe("getIsoWeekday", () => {
  it("returns Postgres isodow numbers (Monday = 1 .. Sunday = 7)", () => {
    // 2026-11-30 is a Monday
    expect(getIsoWeekday("2026-11-30")).toBe(1);
    // 2026-12-05 is a Saturday
    expect(getIsoWeekday("2026-12-05")).toBe(6);
    // 2026-12-06 is a Sunday -> must be 7, not 0
    expect(getIsoWeekday("2026-12-06")).toBe(7);
  });

  it("returns null for invalid or non-existent dates", () => {
    expect(getIsoWeekday("not-a-date")).toBeNull();
    expect(getIsoWeekday("2026-02-30")).toBeNull();
    expect(getIsoWeekday("")).toBeNull();
  });
});

describe("generateDaySlots", () => {
  it("slices landlord hours into 60-minute slots", () => {
    const slots = generateDaySlots("09:00", "12:00");
    expect(slots).toEqual([
      { startTime: "09:00", endTime: "10:00", label: "9:00 AM – 10:00 AM" },
      { startTime: "10:00", endTime: "11:00", label: "10:00 AM – 11:00 AM" },
      { startTime: "11:00", endTime: "12:00", label: "11:00 AM – 12:00 PM" },
    ]);
  });

  it("accepts Postgres HH:MM:SS strings", () => {
    const slots = generateDaySlots("13:00:00", "15:00:00");
    expect(slots).toEqual([
      { startTime: "13:00", endTime: "14:00", label: "1:00 PM – 2:00 PM" },
      { startTime: "14:00", endTime: "15:00", label: "2:00 PM – 3:00 PM" },
    ]);
  });

  it("returns empty array when end is not after start", () => {
    expect(generateDaySlots("09:00", "09:00")).toEqual([]);
    expect(generateDaySlots("17:00", "09:00")).toEqual([]);
  });
});

describe("isValidSlotForAvailability", () => {
  const availability = {
    available_days: [1, 2, 3, 4, 5],
    start_time: "09:00:00",
    end_time: "17:00:00",
  };

  it("accepts an exact 60-minute slot on an open weekday", () => {
    // 2026-11-30 is Monday (1)
    expect(
      isValidSlotForAvailability("2026-11-30", "10:00", "11:00", availability),
    ).toBe(true);
  });

  it("rejects a closed weekday (Sunday)", () => {
    // 2026-12-06 is Sunday (7)
    expect(
      isValidSlotForAvailability("2026-12-06", "10:00", "11:00", availability),
    ).toBe(false);
  });

  it("rejects off-grid start times and non-60-minute durations", () => {
    expect(
      isValidSlotForAvailability("2026-11-30", "10:15", "11:15", availability),
    ).toBe(false);
    expect(
      isValidSlotForAvailability("2026-11-30", "09:00", "11:00", availability),
    ).toBe(false);
  });

  it("rejects slots outside the configured window", () => {
    expect(
      isValidSlotForAvailability("2026-11-30", "08:00", "09:00", availability),
    ).toBe(false);
    expect(
      isValidSlotForAvailability("2026-11-30", "17:00", "18:00", availability),
    ).toBe(false);
  });
});

describe("getAvailableDatesForNextDays", () => {
  it("uses Philippine date and skips closed weekdays over 14 days", () => {
    // 2026-11-30 23:00 UTC is 2026-12-01 07:00 AM Manila (Tuesday = 2)
    const now = new Date("2026-11-30T23:00:00Z");
    expect(getManilaTodayString(now)).toBe("2026-12-01");

    // Only Tuesdays (2) and Sundays (7) open over 14 days -> 4 dates
    const dates = getAvailableDatesForNextDays([2, 7], 14, now);
    expect(dates.map((d) => d.date)).toEqual([
      "2026-12-01",
      "2026-12-06",
      "2026-12-08",
      "2026-12-13",
    ]);
    expect(dates[0]?.isToday).toBe(true);
    expect(dates[1]?.isToday).toBe(false);
    expect(dates[1]?.weekday).toBe(7);
  });
});
