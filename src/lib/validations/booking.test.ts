import { describe, expect, it } from "vitest";
import { bookingSchema } from "./booking";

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
