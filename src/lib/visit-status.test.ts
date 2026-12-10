import { describe, expect, it } from "vitest";
import {
  canMarkCompleted,
  canTransitionVisitStatus,
  hasVisitStarted,
  isUnansweredPassedVisit,
  type VisitStatus,
} from "./visit-status";

describe("canTransitionVisitStatus", () => {
  it("allows pending to transition to confirmed, declined, or cancelled", () => {
    expect(canTransitionVisitStatus("pending", "confirmed")).toBe(true);
    expect(canTransitionVisitStatus("pending", "declined")).toBe(true);
    expect(canTransitionVisitStatus("pending", "cancelled")).toBe(true);
    expect(canTransitionVisitStatus("pending", "completed")).toBe(false);
    expect(canTransitionVisitStatus("pending", "pending")).toBe(false);
  });

  it("allows confirmed to transition to completed or cancelled, never declined", () => {
    expect(canTransitionVisitStatus("confirmed", "completed")).toBe(true);
    expect(canTransitionVisitStatus("confirmed", "cancelled")).toBe(true);
    expect(canTransitionVisitStatus("confirmed", "declined")).toBe(false);
    expect(canTransitionVisitStatus("confirmed", "pending")).toBe(false);
    expect(canTransitionVisitStatus("confirmed", "confirmed")).toBe(false);
  });

  it("enforces role-specific transitions when role is provided", () => {
    expect(canTransitionVisitStatus("pending", "confirmed", "landlord")).toBe(
      true,
    );
    expect(canTransitionVisitStatus("pending", "declined", "landlord")).toBe(
      true,
    );
    expect(canTransitionVisitStatus("pending", "cancelled", "landlord")).toBe(
      false,
    );
    expect(canTransitionVisitStatus("confirmed", "completed", "landlord")).toBe(
      true,
    );
    expect(canTransitionVisitStatus("confirmed", "no_show", "landlord")).toBe(
      true,
    );
    expect(
      canTransitionVisitStatus("pending", "confirmed", "landlord", {
        hasStarted: true,
      }),
    ).toBe(false);
    expect(
      canTransitionVisitStatus("pending", "declined", "landlord", {
        hasStarted: true,
      }),
    ).toBe(true);
    expect(canTransitionVisitStatus("no_show", "confirmed", "landlord")).toBe(
      false,
    );
    expect(canTransitionVisitStatus("confirmed", "declined", "landlord")).toBe(
      false,
    );

    expect(canTransitionVisitStatus("pending", "cancelled", "renter")).toBe(
      true,
    );
    expect(canTransitionVisitStatus("confirmed", "cancelled", "renter")).toBe(
      true,
    );
    expect(canTransitionVisitStatus("pending", "confirmed", "renter")).toBe(
      false,
    );
    expect(canTransitionVisitStatus("confirmed", "completed", "renter")).toBe(
      false,
    );
  });

  it("blocks any transition from terminal states", () => {
    const terminals: VisitStatus[] = ["completed", "declined", "cancelled"];
    const targets: VisitStatus[] = [
      "pending",
      "confirmed",
      "completed",
      "declined",
      "cancelled",
    ];
    for (const current of terminals) {
      for (const target of targets) {
        expect(canTransitionVisitStatus(current, target)).toBe(false);
      }
    }
  });
});

describe("hasVisitStarted", () => {
  it("compares date + startTime on the Philippine clock (UTC+8)", () => {
    const beforeStart = new Date("2026-11-28T14:59:59+08:00");
    const atStart = new Date("2026-11-28T15:00:00+08:00");
    const afterStart = new Date("2026-11-28T15:00:01+08:00");

    expect(hasVisitStarted("2026-11-28", "15:00", beforeStart)).toBe(false);
    expect(hasVisitStarted("2026-11-28", "15:00:00", atStart)).toBe(true);
    expect(hasVisitStarted("2026-11-28", "15:00", afterStart)).toBe(true);
  });

  it("handles a 7:00 AM PH visit while UTC is still the previous day", () => {
    // 2026-11-28 07:00:00+08:00 === 2026-11-27 23:00:00Z
    const oneSecondBefore = new Date("2026-11-27T22:59:59Z");
    const exactStart = new Date("2026-11-27T23:00:00Z");

    expect(hasVisitStarted("2026-11-28", "07:00", oneSecondBefore)).toBe(false);
    expect(hasVisitStarted("2026-11-28", "07:00", exactStart)).toBe(true);
  });
});

describe("canMarkCompleted", () => {
  it("only allows confirmed visits to be marked as completed", () => {
    expect(canMarkCompleted("confirmed")).toBe(true);
    expect(canMarkCompleted("pending")).toBe(false);
    expect(canMarkCompleted("completed")).toBe(false);
    expect(canMarkCompleted("declined")).toBe(false);
    expect(canMarkCompleted("cancelled")).toBe(false);
  });

  it("uses Philippine start time when startTime is provided", () => {
    const before = new Date("2026-11-28T09:59:59+08:00");
    const after = new Date("2026-11-28T10:00:00+08:00");

    expect(canMarkCompleted("confirmed", "2026-11-28", "10:00", before)).toBe(
      false,
    );
    expect(canMarkCompleted("confirmed", "2026-11-28", "10:00", after)).toBe(
      true,
    );
    expect(canMarkCompleted("pending", "2026-11-28", "10:00", after)).toBe(
      false,
    );
  });

  it("respects Philippine calendar date when only visitDate is provided", () => {
    const today = new Date("2026-10-20T10:00:00+08:00");
    const pastDate = "2026-10-18";
    const sameDay = "2026-10-20";
    const futureDate = "2026-10-22";

    expect(canMarkCompleted("confirmed", pastDate, undefined, today)).toBe(
      true,
    );
    expect(canMarkCompleted("confirmed", sameDay, undefined, today)).toBe(true);
    expect(canMarkCompleted("confirmed", futureDate, undefined, today)).toBe(
      false,
    );
  });
});

describe("isUnansweredPassedVisit", () => {
  it("is true only for pending visits whose start time has passed", () => {
    const now = new Date("2026-11-28T10:30:00+08:00");
    expect(isUnansweredPassedVisit("pending", "2026-11-28", "10:00", now)).toBe(
      true,
    );
    expect(isUnansweredPassedVisit("pending", "2026-11-28", "11:00", now)).toBe(
      false,
    );
    expect(
      isUnansweredPassedVisit("confirmed", "2026-11-28", "10:00", now),
    ).toBe(false);
  });
});
