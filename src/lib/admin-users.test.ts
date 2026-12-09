import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  buildAdminUsers,
  filterAdminUsers,
  formatJoinedAt,
  loadAdminUsers,
  type AdminUser,
  type AdminUserProfileRow,
  type AdminUserVerificationRow,
} from "./admin-users";

function profile(
  id: string,
  role: string,
  overrides: Partial<AdminUserProfileRow> = {},
): AdminUserProfileRow {
  return {
    id,
    role,
    full_name: `User ${id}`,
    email: `${id}@abangers.test`,
    created_at: "2026-10-01T02:00:00Z",
    ...overrides,
  };
}

function submission(
  landlordId: string,
  status: string,
): AdminUserVerificationRow {
  return { landlord_id: landlordId, status };
}

describe("buildAdminUsers (#310)", () => {
  it("gives each landlord the status their own dashboard shows", () => {
    const users = buildAdminUsers(
      [
        profile("never", "landlord"),
        profile("waiting", "landlord"),
        profile("turned-down", "landlord"),
        profile("approved-after-rejection", "landlord"),
      ],
      [
        submission("waiting", "pending"),
        submission("turned-down", "rejected"),
        submission("approved-after-rejection", "rejected"),
        submission("approved-after-rejection", "approved"),
      ],
    );

    expect(users.map((user) => [user.id, user.verification])).toEqual([
      ["never", "not_verified"],
      ["waiting", "pending"],
      ["turned-down", "rejected"],
      ["approved-after-rejection", "verified"],
    ]);
  });

  it("counts a newer pending submission over an old rejection", () => {
    const [user] = buildAdminUsers(
      [profile("again", "landlord")],
      [submission("again", "rejected"), submission("again", "pending")],
    );
    expect(user.verification).toBe("pending");
  });

  it("gives renters no verification status", () => {
    const [user] = buildAdminUsers([profile("r1", "renter")], []);
    expect(user).toMatchObject({ role: "renter", verification: null });
  });

  it("leaves admins (and any other role) out, keeping the order", () => {
    const users = buildAdminUsers(
      [
        profile("b", "renter"),
        profile("boss", "admin"),
        profile("a", "landlord"),
        profile("odd", "something-else"),
      ],
      [],
    );
    expect(users.map((user) => user.id)).toEqual(["b", "a"]);
  });

  it("shows a blank name or email as missing", () => {
    const [user] = buildAdminUsers(
      [profile("x", "renter", { full_name: "   ", email: null })],
      [],
    );
    expect(user).toMatchObject({ name: null, email: null });
  });
});

describe("filterAdminUsers (#310)", () => {
  const users: AdminUser[] = buildAdminUsers(
    [
      profile("r1", "renter", { full_name: "Maria Santos" }),
      profile("l1", "landlord", { full_name: "Juan Dela Cruz" }),
      profile("l2", "landlord", { full_name: null, email: "nameless@x.ph" }),
    ],
    [],
  );
  const ids = (list: AdminUser[]) => list.map((user) => user.id);

  it("shows everyone with no search and All Roles", () => {
    expect(ids(filterAdminUsers(users, "", "all"))).toEqual(["r1", "l1", "l2"]);
  });

  it("filters by role", () => {
    expect(ids(filterAdminUsers(users, "", "landlord"))).toEqual(["l1", "l2"]);
    expect(ids(filterAdminUsers(users, "", "renter"))).toEqual(["r1"]);
  });

  it("searches the name and the email, ignoring case and spaces", () => {
    expect(ids(filterAdminUsers(users, "  SANTOS ", "all"))).toEqual(["r1"]);
    expect(ids(filterAdminUsers(users, "nameless@", "all"))).toEqual(["l2"]);
  });

  it("applies the search and the role together", () => {
    expect(ids(filterAdminUsers(users, "maria", "landlord"))).toEqual([]);
  });
});

describe("formatJoinedAt", () => {
  it("writes the day in Philippine time", () => {
    // 4 PM UTC on Oct 22 is already Oct 23 in Manila.
    expect(formatJoinedAt("2026-10-22T16:00:00Z")).toBe("Oct 23, 2026");
  });

  it("gives back anything that isn't a date as it came", () => {
    expect(formatJoinedAt("not a date")).toBe("not a date");
  });
});

describe("loadAdminUsers (#310)", () => {
  // A fake client whose two reads answer with the given results.
  function fakeClient(
    profilesResult: { data: unknown; error: unknown },
    verificationsResult: { data: unknown; error: unknown },
  ) {
    const profilesQuery = {
      select: () => profilesQuery,
      in: () => profilesQuery,
      order: () => Promise.resolve(profilesResult),
    };
    const verificationsQuery = {
      select: () => Promise.resolve(verificationsResult),
    };
    return {
      from: (table: string) =>
        table === "profiles" ? profilesQuery : verificationsQuery,
    } as unknown as SupabaseClient<Database>;
  }

  it("returns the users when both reads work", async () => {
    const result = await loadAdminUsers(
      fakeClient(
        { data: [profile("l1", "landlord")], error: null },
        { data: [submission("l1", "approved")], error: null },
      ),
    );
    expect(result).toEqual({
      ok: true,
      users: [expect.objectContaining({ id: "l1", verification: "verified" })],
    });
  });

  it("fails if the profiles can't be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await loadAdminUsers(
      fakeClient(
        { data: null, error: { message: "boom" } },
        { data: [], error: null },
      ),
    );
    expect(result).toEqual({ ok: false });
  });

  it("fails if the verifications can't be read, rather than calling everyone Not verified", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await loadAdminUsers(
      fakeClient(
        { data: [profile("l1", "landlord")], error: null },
        { data: null, error: { message: "boom" } },
      ),
    );
    expect(result).toEqual({ ok: false });
  });
});
