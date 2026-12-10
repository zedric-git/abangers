import { describe, expect, it } from "vitest";
import { summarizePublicHomeStats } from "@/lib/home-stats";

describe("summarizePublicHomeStats", () => {
  it("counts open listings, sums non-negative available rooms, and collects unique sorted cities", () => {
    const result = summarizePublicHomeStats(
      [
        { available_rooms: 3, city: "Mandaue City" },
        { available_rooms: 5, city: " Cebu City " },
        { available_rooms: null, city: "Cebu City" },
        { available_rooms: -2, city: "" },
      ],
      false,
    );

    expect(result).toEqual({
      openListingsCount: 4,
      availableRoomsCount: 8,
      cities: ["Cebu City", "Mandaue City"],
      loadFailed: false,
    });
  });

  it("returns zero counts when no published listings exist", () => {
    expect(summarizePublicHomeStats([], false)).toEqual({
      openListingsCount: 0,
      availableRoomsCount: 0,
      cities: [],
      loadFailed: false,
    });
  });

  it("marks loadFailed when the query fails", () => {
    expect(
      summarizePublicHomeStats(
        [{ available_rooms: 4, city: "Cebu City" }],
        true,
      ),
    ).toEqual({
      openListingsCount: 0,
      availableRoomsCount: 0,
      cities: [],
      loadFailed: true,
    });
  });
});
