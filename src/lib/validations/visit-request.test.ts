import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  declineVisitSchema,
  MAX_ATTENDEES,
  MAX_DECLINE_REASON_LENGTH,
  MAX_MESSAGE_LENGTH,
  MIN_ATTENDEES,
  VISIT_REQUEST_STATUSES,
  timeToSeconds,
  visitRequestSchema,
} from "./visit-request";

const validRequest = {
  listing_id: "a1b2c3d4-0000-4000-8000-000000000001",
  visit_date: "2026-12-01",
  start_time: "10:00",
  end_time: "11:00",
  attendees: 2,
  message: "Can I bring my brother?",
};

describe("visitRequestSchema", () => {
  it("accepts a valid request", () => {
    expect(visitRequestSchema.safeParse(validRequest).success).toBe(true);
  });

  it("accepts times the way Postgres sends them back (HH:MM:SS)", () => {
    const result = visitRequestSchema.safeParse({
      ...validRequest,
      start_time: "10:00:00",
      end_time: "11:00:00",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a slot that ends when or before it starts", () => {
    for (const end_time of ["10:00", "10:00:00", "09:00"]) {
      const result = visitRequestSchema.safeParse({
        ...validRequest,
        end_time,
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0].path).toEqual(["end_time"]);
    }
  });

  it("rejects times that aren't times of day", () => {
    for (const start_time of ["24:00", "9:00", "10:60", "10", ""]) {
      const result = visitRequestSchema.safeParse({
        ...validRequest,
        start_time,
      });
      expect(result.success).toBe(false);
    }
  });

  it("needs 1 to 5 attendees, as a whole number", () => {
    for (const attendees of [MIN_ATTENDEES, MAX_ATTENDEES, "3"]) {
      const result = visitRequestSchema.safeParse({
        ...validRequest,
        attendees,
      });
      expect(result.success).toBe(true);
    }
    for (const attendees of [MIN_ATTENDEES - 1, MAX_ATTENDEES + 1, 2.5, ""]) {
      const result = visitRequestSchema.safeParse({
        ...validRequest,
        attendees,
      });
      expect(result.success).toBe(false);
    }
  });

  it("trims the message, and turns an empty one into null", () => {
    const parse = (message: unknown) =>
      visitRequestSchema.parse({ ...validRequest, message }).message;
    expect(parse("  Can I bring my brother?  ")).toBe(
      "Can I bring my brother?",
    );
    expect(parse("   ")).toBeNull();
    expect(parse("")).toBeNull();
    expect(parse(null)).toBeNull();
    expect(parse(undefined)).toBeNull();
  });

  it("rejects a message over 500 characters", () => {
    const longest = visitRequestSchema.safeParse({
      ...validRequest,
      message: "x".repeat(MAX_MESSAGE_LENGTH),
    });
    expect(longest.success).toBe(true);

    const tooLong = visitRequestSchema.safeParse({
      ...validRequest,
      message: "x".repeat(MAX_MESSAGE_LENGTH + 1),
    });
    expect(tooLong.success).toBe(false);
  });

  it("rejects a listing id that isn't a UUID", () => {
    for (const listing_id of ["", "not-a-uuid", undefined]) {
      const result = visitRequestSchema.safeParse({
        ...validRequest,
        listing_id,
      });
      expect(result.success).toBe(false);
    }
  });

  it("rejects a date that isn't a real YYYY-MM-DD date", () => {
    for (const visit_date of ["2026-13-01", "2026-02-30", "12/01/2026", ""]) {
      const result = visitRequestSchema.safeParse({
        ...validRequest,
        visit_date,
      });
      expect(result.success).toBe(false);
    }
  });
});

describe("declineVisitSchema", () => {
  it("accepts a valid decline reason", () => {
    const result = declineVisitSchema.safeParse({
      visitId: "c1b2c3d4-0000-4000-8000-000000000001",
      reason:
        "The requested time slot conflicts with scheduled building maintenance.",
    });
    expect(result.success).toBe(true);
  });

  it("trims whitespace from reasons", () => {
    const result = declineVisitSchema.safeParse({
      visitId: "c1b2c3d4-0000-4000-8000-000000000001",
      reason: "   Slot no longer available.   ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.reason).toBe("Slot no longer available.");
    }
  });

  it("allows an optional or empty reason and normalizes it to null", () => {
    const empty = declineVisitSchema.safeParse({
      visitId: "c1b2c3d4-0000-4000-8000-000000000001",
      reason: "",
    });
    expect(empty.success).toBe(true);
    if (empty.success) expect(empty.data.reason).toBeNull();

    const whitespace = declineVisitSchema.safeParse({
      visitId: "c1b2c3d4-0000-4000-8000-000000000001",
      reason: "    ",
    });
    expect(whitespace.success).toBe(true);
    if (whitespace.success) expect(whitespace.data.reason).toBeNull();

    const omitted = declineVisitSchema.safeParse({
      visitId: "c1b2c3d4-0000-4000-8000-000000000001",
    });
    expect(omitted.success).toBe(true);
    if (omitted.success) expect(omitted.data.reason).toBeNull();
  });

  it(`rejects reasons exceeding ${MAX_DECLINE_REASON_LENGTH} characters`, () => {
    const tooLong = "A".repeat(MAX_DECLINE_REASON_LENGTH + 1);
    const result = declineVisitSchema.safeParse({
      visitId: "c1b2c3d4-0000-4000-8000-000000000001",
      reason: tooLong,
    });
    expect(result.success).toBe(false);
  });
});

describe("timeToSeconds", () => {
  it("counts from midnight, with or without seconds", () => {
    expect(timeToSeconds("10:00")).toBe(timeToSeconds("10:00:00"));
    expect(timeToSeconds("00:01:30")).toBe(90);
    expect(timeToSeconds("23:59")).toBe(23 * 3600 + 59 * 60);
  });
});

// The lists and limits in visit-request.ts have to match the CHECK
// rules in the migration, or the form would accept a request the database
// refuses (or the other way round). If a later migration changes those
// rules, point this at it.
describe("matches 0017's CHECK rules", () => {
  const migration = readFileSync(
    new URL(
      "../../../supabase/migrations/0017_create_viewing_requests.sql",
      import.meta.url,
    ),
    "utf8",
  );

  /** The first group `pattern` matches in the migration. */
  function find(pattern: RegExp): string {
    const match = migration.match(pattern);
    if (!match) throw new Error(`Not in the migration: ${pattern}`);
    return match[1];
  }

  const migration0027 = readFileSync(
    new URL(
      "../../../supabase/migrations/0027_visit_no_show_and_unblock.sql",
      import.meta.url,
    ),
    "utf8",
  );

  it("has the same statuses", () => {
    const match = migration0027.match(
      /constraint status_is_known check \(\s*status in \(([^)]*)\)/,
    );
    if (!match) throw new Error("status_is_known not in 0027");
    const statuses = match[1].split(",").map((s) => s.trim().replace(/'/g, ""));
    expect(statuses).toEqual([...VISIT_REQUEST_STATUSES]);
  });

  it("has the same number of attendees", () => {
    expect(Number(find(/attendees between (\d+) and \d+/))).toBe(MIN_ATTENDEES);
    expect(Number(find(/attendees between \d+ and (\d+)/))).toBe(MAX_ATTENDEES);
  });

  it("has the same length limits", () => {
    expect(Number(find(/char_length\(message\) <= (\d+)/))).toBe(
      MAX_MESSAGE_LENGTH,
    );
    expect(Number(find(/char_length\(decline_reason\) <= (\d+)/))).toBe(
      MAX_DECLINE_REASON_LENGTH,
    );
  });
});
