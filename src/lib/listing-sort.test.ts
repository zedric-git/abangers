import { describe, expect, it } from "vitest";
import { isListingSortKey, sortListings } from "./listing-sort";

const SAMPLE = [
  {
    id: "mid",
    monthly_rent: 3500,
    available_rooms: 2,
    created_at: "2026-10-02T00:00:00Z",
  },
  {
    id: "cheap",
    monthly_rent: 2200,
    available_rooms: 4,
    created_at: "2026-10-01T00:00:00Z",
  },
  {
    id: "expensive",
    monthly_rent: 6000,
    available_rooms: 1,
    created_at: "2026-10-03T00:00:00Z",
  },
  {
    id: "tie-cheap-newer",
    monthly_rent: 2200,
    available_rooms: 4,
    created_at: "2026-10-04T00:00:00Z",
  },
];

describe("sortListings", () => {
  it("preserves incoming order for default without mutating input", () => {
    const out = sortListings(SAMPLE, "default");
    expect(out.map((item) => item.id)).toEqual([
      "mid",
      "cheap",
      "expensive",
      "tie-cheap-newer",
    ]);
    expect(out).not.toBe(SAMPLE);
  });

  it("sorts rent-asc with newest first on ties", () => {
    const out = sortListings(SAMPLE, "rent-asc");
    expect(out.map((item) => item.id)).toEqual([
      "tie-cheap-newer",
      "cheap",
      "mid",
      "expensive",
    ]);
  });

  it("sorts rent-desc highest rent first", () => {
    const out = sortListings(SAMPLE, "rent-desc");
    expect(out.map((item) => item.id)).toEqual([
      "expensive",
      "mid",
      "tie-cheap-newer",
      "cheap",
    ]);
  });

  it("sorts rooms-desc with lowest rent first on ties", () => {
    const items = [
      { id: "more-expensive", monthly_rent: 4000, available_rooms: 5 },
      { id: "cheaper", monthly_rent: 2500, available_rooms: 5 },
      { id: "few", monthly_rent: 1800, available_rooms: 1 },
    ];
    expect(sortListings(items, "rooms-desc").map((i) => i.id)).toEqual([
      "cheaper",
      "more-expensive",
      "few",
    ]);
  });
});

describe("isListingSortKey", () => {
  it("validates allowed sort keys", () => {
    expect(isListingSortKey("default")).toBe(true);
    expect(isListingSortKey("rent-asc")).toBe(true);
    expect(isListingSortKey("rent-desc")).toBe(true);
    expect(isListingSortKey("rooms-desc")).toBe(true);
    expect(isListingSortKey("random")).toBe(false);
  });
});
