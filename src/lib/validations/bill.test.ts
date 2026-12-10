import { describe, expect, it } from "vitest";
import {
  addBillActionSchema,
  billActionSchema,
  billSchema,
  editBillActionSchema,
  markBillPaidSchema,
} from "./bill";

const VALID_UUID = "d1b2c3d4-0000-4000-8000-000000000001";

describe("billSchema", () => {
  it("accepts a valid bill and normalizes blank note to null", () => {
    const parsed = billSchema.safeParse({
      category: "electricity",
      label: "  Electricity – December  ",
      amount: "850.50",
      dueDate: "2026-12-15",
      note: "   ",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        category: "electricity",
        label: "Electricity – December",
        amount: 850.5,
        dueDate: "2026-12-15",
        note: null,
      });
    }
  });

  it("rejects empty or over-long labels", () => {
    expect(
      billSchema.safeParse({
        category: "rent",
        label: "   ",
        amount: 4500,
        dueDate: "2026-12-15",
      }).success,
    ).toBe(false);

    expect(
      billSchema.safeParse({
        category: "rent",
        label: "x".repeat(81),
        amount: 4500,
        dueDate: "2026-12-15",
      }).success,
    ).toBe(false);
  });

  it("rejects non-positive, > 1,000,000, and > 2 decimal amounts", () => {
    for (const badAmount of [0, -100, 1_000_000.01, 12.345, "abc"]) {
      const res = billSchema.safeParse({
        category: "rent",
        label: "Monthly Rent",
        amount: badAmount,
        dueDate: "2026-12-15",
      });
      expect(res.success).toBe(false);
    }

    expect(
      billSchema.safeParse({
        category: "deposit",
        label: "Max Deposit",
        amount: 1_000_000,
        dueDate: "2026-12-15",
      }).success,
    ).toBe(true);
  });

  it("rejects invalid calendar dates and notes over 300 characters", () => {
    expect(
      billSchema.safeParse({
        category: "water",
        label: "Water",
        amount: 250,
        dueDate: "2026-02-30",
      }).success,
    ).toBe(false);

    expect(
      billSchema.safeParse({
        category: "water",
        label: "Water",
        amount: 250,
        dueDate: "2026-12-15",
        note: "a".repeat(301),
      }).success,
    ).toBe(false);
  });

  it("validates bookingId / billId on action schemas", () => {
    expect(
      addBillActionSchema.safeParse({
        bookingId: VALID_UUID,
        category: "rent",
        label: "Rent",
        amount: 4000,
        dueDate: "2026-12-15",
      }).success,
    ).toBe(true);

    expect(
      editBillActionSchema.safeParse({
        billId: "not-a-uuid",
        category: "rent",
        label: "Rent",
        amount: 4000,
        dueDate: "2026-12-15",
      }).success,
    ).toBe(false);

    expect(billActionSchema.safeParse({ billId: VALID_UUID }).success).toBe(
      true,
    );
  });
});

describe("markBillPaidSchema", () => {
  it("accepts a payment method with optional reference and normalizes blank ref to null", () => {
    const withBlankRef = markBillPaidSchema.safeParse({
      billId: VALID_UUID,
      paymentMethod: "gcash",
      paymentReference: "   ",
    });
    expect(withBlankRef.success).toBe(true);
    if (withBlankRef.success) {
      expect(withBlankRef.data.paymentReference).toBeNull();
    }

    const withRef = markBillPaidSchema.safeParse({
      billId: VALID_UUID,
      paymentMethod: "bank_transfer",
      paymentReference: "  REF-9028144  ",
    });
    expect(withRef.success).toBe(true);
    if (withRef.success) {
      expect(withRef.data.paymentReference).toBe("REF-9028144");
    }
  });

  it("rejects unknown payment methods and references over 60 characters", () => {
    expect(
      markBillPaidSchema.safeParse({
        billId: VALID_UUID,
        paymentMethod: "crypto",
      }).success,
    ).toBe(false);

    expect(
      markBillPaidSchema.safeParse({
        billId: VALID_UUID,
        paymentMethod: "cash",
        paymentReference: "r".repeat(61),
      }).success,
    ).toBe(false);
  });
});
