import { describe, expect, it } from "vitest";
import {
  normalizeTimeHHMM,
  visitAvailabilitySchema,
} from "./visit-availability";

describe("visitAvailabilitySchema", () => {
  it("accepts valid whole hours and sorts/deduplicates days", () => {
    const res = visitAvailabilitySchema.safeParse({
      available_days: [5, 1, 3, 1],
      start_time: "09:00",
      end_time: "17:00",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data).toEqual({
        available_days: [1, 3, 5],
        start_time: "09:00",
        end_time: "17:00",
      });
    }
  });

  it("accepts Postgres time strings with :00 seconds for round-trip saves", () => {
    const res = visitAvailabilitySchema.safeParse({
      available_days: [1, 2, 3, 4, 5, 6, 7],
      start_time: "09:00:00",
      end_time: "17:00:00",
    });
    expect(res.success).toBe(true);
  });

  it("rejects when no days are selected", () => {
    const res = visitAvailabilitySchema.safeParse({
      available_days: [],
      start_time: "09:00",
      end_time: "17:00",
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0]?.path).toEqual(["available_days"]);
    }
  });

  it("rejects out-of-range weekday numbers", () => {
    const res = visitAvailabilitySchema.safeParse({
      available_days: [0, 8],
      start_time: "09:00",
      end_time: "17:00",
    });
    expect(res.success).toBe(false);
  });

  it("rejects non-whole-hour times like 09:30 or 17:15", () => {
    const halfHour = visitAvailabilitySchema.safeParse({
      available_days: [1],
      start_time: "09:30",
      end_time: "17:00",
    });
    expect(halfHour.success).toBe(false);
    if (!halfHour.success) {
      expect(halfHour.error.issues[0]?.path).toEqual(["start_time"]);
    }

    const quarterHour = visitAvailabilitySchema.safeParse({
      available_days: [1],
      start_time: "09:00",
      end_time: "17:15:00",
    });
    expect(quarterHour.success).toBe(false);
    if (!quarterHour.success) {
      expect(quarterHour.error.issues[0]?.path).toEqual(["end_time"]);
    }
  });

  it("rejects end_time equal to or earlier than start_time", () => {
    const equal = visitAvailabilitySchema.safeParse({
      available_days: [1],
      start_time: "09:00:00",
      end_time: "09:00",
    });
    expect(equal.success).toBe(false);
    if (!equal.success) {
      expect(equal.error.issues[0]?.path).toEqual(["end_time"]);
    }

    const earlier = visitAvailabilitySchema.safeParse({
      available_days: [1],
      start_time: "17:00",
      end_time: "09:00",
    });
    expect(earlier.success).toBe(false);
    if (!earlier.success) {
      expect(earlier.error.issues[0]?.path).toEqual(["end_time"]);
    }
  });
});

describe("normalizeTimeHHMM", () => {
  it("strips trailing seconds from Postgres time strings", () => {
    expect(normalizeTimeHHMM("09:00:00")).toBe("09:00");
    expect(normalizeTimeHHMM("17:00")).toBe("17:00");
  });
});
