import { describe, expect, it } from "vitest";
import { appendNextParam, resolveSafeNextPath } from "./safe-next-path";

describe("resolveSafeNextPath", () => {
  it("accepts safe relative in-app paths", () => {
    expect(resolveSafeNextPath("/listings/abc-123", "/dashboard/renter")).toBe(
      "/listings/abc-123",
    );
    expect(
      resolveSafeNextPath(
        "/dashboard/renter/listings/abc?from=favorites",
        "/dashboard/renter",
      ),
    ).toBe("/dashboard/renter/listings/abc?from=favorites");
  });

  it("rejects open redirects and malformed values", () => {
    expect(
      resolveSafeNextPath("https://evil.example", "/dashboard/renter"),
    ).toBe("/dashboard/renter");
    expect(
      resolveSafeNextPath("//evil.example/path", "/dashboard/renter"),
    ).toBe("/dashboard/renter");
    expect(resolveSafeNextPath("/\\evil.example", "/dashboard/renter")).toBe(
      "/dashboard/renter",
    );
    expect(resolveSafeNextPath("", "/dashboard/renter")).toBe(
      "/dashboard/renter",
    );
    expect(resolveSafeNextPath(undefined, "/dashboard/renter")).toBe(
      "/dashboard/renter",
    );
  });

  it("prevents redirect loops back to profile setup", () => {
    expect(
      resolveSafeNextPath("/renter/profile-setup", "/dashboard/renter"),
    ).toBe("/dashboard/renter");
    expect(
      resolveSafeNextPath(
        "/renter/profile-setup?next=/listings/1",
        "/dashboard/renter",
      ),
    ).toBe("/dashboard/renter");
    expect(resolveSafeNextPath("/profile-setup", "/dashboard/landlord")).toBe(
      "/dashboard/landlord",
    );
  });
});

describe("appendNextParam", () => {
  it("encodes valid next paths and skips unsafe ones", () => {
    expect(appendNextParam("/renter/profile-setup", "/listings/123")).toBe(
      "/renter/profile-setup?next=%2Flistings%2F123",
    );
    expect(appendNextParam("/renter/profile-setup", "//evil.com")).toBe(
      "/renter/profile-setup",
    );
    expect(appendNextParam("/renter/profile-setup", undefined)).toBe(
      "/renter/profile-setup",
    );
  });
});
