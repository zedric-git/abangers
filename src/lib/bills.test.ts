import { describe, expect, it } from "vitest";
import {
  formatBillDate,
  formatPeso,
  getBillDisplayStatus,
  isBillOverdue,
  isBillPaidThisMonth,
  sortBillsByDueDateDesc,
  sumPaidBills,
  summarizeBills,
  type BillRecord,
} from "./bills";

function makeBill(overrides: Partial<BillRecord> = {}): BillRecord {
  return {
    id: "bill-1",
    bookingId: "booking-1",
    category: "rent",
    label: "Monthly Rent",
    amount: 4500,
    dueDate: "2026-12-10",
    note: null,
    status: "unpaid",
    paidAt: null,
    paymentMethod: null,
    paymentReference: null,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("isBillOverdue & getBillDisplayStatus (Asia/Manila)", () => {
  it("marks unpaid bills due before today in Manila time as overdue, and due today as unpaid", () => {
    // 2026-12-10 00:30 PHT (2026-12-09 16:30 UTC)
    const now = new Date("2026-12-09T16:30:00Z");

    expect(
      isBillOverdue(makeBill({ status: "unpaid", dueDate: "2026-12-09" }), now),
    ).toBe(true);
    expect(
      getBillDisplayStatus(
        makeBill({ status: "unpaid", dueDate: "2026-12-09" }),
        now,
      ),
    ).toBe("overdue");

    // Due today in Manila (2026-12-10) is NOT overdue yet even though UTC is still Dec 9.
    expect(
      isBillOverdue(makeBill({ status: "unpaid", dueDate: "2026-12-10" }), now),
    ).toBe(false);
    expect(
      getBillDisplayStatus(
        makeBill({ status: "unpaid", dueDate: "2026-12-10" }),
        now,
      ),
    ).toBe("unpaid");
  });

  it("never marks paid or void bills as overdue even when dueDate is in the past", () => {
    const now = new Date("2026-12-10T10:00:00+08:00");
    expect(
      getBillDisplayStatus(
        makeBill({
          status: "paid",
          dueDate: "2026-11-01",
          paidAt: "2026-12-01T01:00:00Z",
          paymentMethod: "cash",
        }),
        now,
      ),
    ).toBe("paid");
    expect(
      getBillDisplayStatus(
        makeBill({ status: "void", dueDate: "2026-11-01" }),
        now,
      ),
    ).toBe("void");
  });
});

describe("isBillPaidThisMonth & summarizeBills (Manila month boundaries)", () => {
  it("counts payments made on the first day and last day of the Manila month by paidAt, not dueDate", () => {
    const midDecemberManila = new Date("2026-12-15T12:00:00+08:00");

    // Paid on Dec 1 at 00:05 PHT (Nov 30 16:05 UTC) — counts for December!
    const paidFirstDay = makeBill({
      id: "first-day",
      amount: 1000,
      dueDate: "2026-11-25", // due last month, paid this month
      status: "paid",
      paidAt: "2026-11-30T16:05:00Z",
      paymentMethod: "gcash",
    });

    // Paid on Dec 31 at 23:55 PHT (Dec 31 15:55 UTC) — counts for December!
    const paidLastDay = makeBill({
      id: "last-day",
      amount: 2000,
      dueDate: "2027-01-05", // due next month, paid this month
      status: "paid",
      paidAt: "2026-12-31T15:55:00Z",
      paymentMethod: "bank_transfer",
    });

    // Paid on Nov 30 at 23:55 PHT (Nov 30 15:55 UTC) — does NOT count for December.
    const paidPrevMonth = makeBill({
      id: "prev-month",
      amount: 5000,
      dueDate: "2026-12-01", // due this month, paid last month
      status: "paid",
      paidAt: "2026-11-30T15:55:00Z",
      paymentMethod: "cash",
    });

    // Paid on Jan 1 at 00:05 PHT (Dec 31 16:05 UTC) — does NOT count for December.
    const paidNextMonth = makeBill({
      id: "next-month",
      amount: 3000,
      dueDate: "2026-12-20",
      status: "paid",
      paidAt: "2026-12-31T16:05:00Z",
      paymentMethod: "cash",
    });

    expect(isBillPaidThisMonth(paidFirstDay, midDecemberManila)).toBe(true);
    expect(isBillPaidThisMonth(paidLastDay, midDecemberManila)).toBe(true);
    expect(isBillPaidThisMonth(paidPrevMonth, midDecemberManila)).toBe(false);
    expect(isBillPaidThisMonth(paidNextMonth, midDecemberManila)).toBe(false);

    const summary = summarizeBills(
      [paidFirstDay, paidLastDay, paidPrevMonth, paidNextMonth],
      midDecemberManila,
    );
    expect(summary.paidThisMonth).toBe(3000);
    expect(summary.outstanding).toBe(0);
    expect(summary.overdue).toBe(0);
  });

  it("excludes void bills from Outstanding, Overdue, and Paid this month", () => {
    const now = new Date("2026-12-10T10:00:00+08:00");
    const summary = summarizeBills(
      [
        makeBill({
          id: "paid-dec",
          amount: 4500,
          status: "paid",
          paidAt: "2026-12-02T10:00:00+08:00",
          paymentMethod: "gcash",
        }),
        makeBill({
          id: "unpaid-future",
          amount: 850.25,
          dueDate: "2026-12-15",
          status: "unpaid",
        }),
        makeBill({
          id: "unpaid-overdue",
          amount: 250.75,
          dueDate: "2026-12-05",
          status: "unpaid",
        }),
        makeBill({
          id: "void-past",
          amount: 9999,
          dueDate: "2026-12-01",
          status: "void",
        }),
      ],
      now,
    );

    expect(summary).toEqual({
      outstanding: 1101,
      overdue: 250.75,
      paidThisMonth: 4500,
      overdueCount: 1,
      unpaidCount: 2,
    });
  });

  it("sums paid bills across months while excluding unpaid and void bills", () => {
    expect(
      sumPaidBills([
        makeBill({ id: "p1", amount: 4500, status: "paid" }),
        makeBill({ id: "p2", amount: 350.5, status: "paid" }),
        makeBill({ id: "u1", amount: 850, status: "unpaid" }),
        makeBill({ id: "v1", amount: 9999, status: "void" }),
      ]),
    ).toBe(4850.5);
  });
});

describe("sorting & formatting", () => {
  it("sorts bills newest dueDate first", () => {
    const sorted = sortBillsByDueDateDesc([
      makeBill({ id: "older", dueDate: "2026-12-01" }),
      makeBill({ id: "newest", dueDate: "2026-12-20" }),
      makeBill({ id: "middle", dueDate: "2026-12-10" }),
    ]);
    expect(sorted.map((b) => b.id)).toEqual(["newest", "middle", "older"]);
  });

  it("formats pesos and bill dates cleanly", () => {
    expect(formatPeso(4500)).toBe("₱4,500");
    expect(formatPeso(320.5)).toBe("₱320.50");
    expect(formatBillDate("2026-12-10")).toContain("Dec");
  });
});
