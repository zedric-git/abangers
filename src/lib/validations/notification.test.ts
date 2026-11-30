import { describe, expect, it } from "vitest";
import { notificationIdSchema } from "./notification";

describe("notificationIdSchema", () => {
  it("accepts a valid UUID", () => {
    const validUuid = "11b2c3d4-0000-4000-8000-000000000001";
    const result = notificationIdSchema.safeParse({ id: validUuid });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.id).toBe(validUuid);
    }
  });

  it("rejects an invalid UUID", () => {
    const result = notificationIdSchema.safeParse({ id: "not-a-uuid" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("Invalid notification ID");
    }
  });

  it("rejects an empty string", () => {
    const result = notificationIdSchema.safeParse({ id: "" });
    expect(result.success).toBe(false);
  });

  it("rejects non-string values", () => {
    const result = notificationIdSchema.safeParse({ id: 12345 });
    expect(result.success).toBe(false);
  });

  it("rejects missing id property", () => {
    const result = notificationIdSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});
