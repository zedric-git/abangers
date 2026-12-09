import { describe, expect, it } from "vitest";
import {
  ACTIVE_BOOKING_STATUSES,
  bookingActionSchema,
  BOOKING_STATUSES,
  bookingSchema,
  bookingStatusSchema,
} from "./booking";

describe("BOOKING_STATUSES", () => {
  it("matches 0028's booking stages", () => {
    expect(BOOKING_STATUSES).toEqual([
      "reserved",
      "active",
      "cancelled",
      "completed",
    ]);
    expect(ACTIVE_BOOKING_STATUSES).toEqual(["reserved", "active"]);
    expect(bookingStatusSchema.safeParse("confirmed").success).toBe(false);
    expect(bookingStatusSchema.safeParse("reserved").success).toBe(true);
  });
});

describe("bookingSchema", () => {
  it("accepts a valid listing_id UUID", () => {
    const result = bookingSchema.safeParse({
      listing_id: "a1b2c3d4-0000-4000-8000-000000000001",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid listing_id", () => {
    const result = bookingSchema.safeParse({ listing_id: "not-a-uuid" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("Invalid listing ID.");
    }
  });

  it("rejects missing listing_id", () => {
    const result = bookingSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe("bookingActionSchema", () => {
  it("accepts a valid bookingId UUID", () => {
    const result = bookingActionSchema.safeParse({
      bookingId: "d1b2c3d4-0000-4000-8000-000000000001",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid or missing bookingId", () => {
    const invalid = bookingActionSchema.safeParse({ bookingId: "bad-id" });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues[0]?.message).toBe("Invalid booking ID.");
    }

    expect(bookingActionSchema.safeParse({}).success).toBe(false);
  });
});
