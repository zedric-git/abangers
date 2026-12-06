import { describe, expect, it } from "vitest";
import type { ListingPreview } from "@/types/listing";
import {
  buildCompareTable,
  listingFacts,
  overBudgetBy,
  positionsOfLowest,
  type CompareRow,
  type ComparePreferences,
  type CompareSection,
} from "./compare-listings";

// USC Talamban, for the distances.
const USC_TALAMBAN = { lat: 10.353, lng: 123.9125, label: "USC Talamban" };

function makeListing(overrides: Partial<ListingPreview> = {}): ListingPreview {
  return {
    id: "listing",
    title: "A place",
    monthly_rent: 3500,
    available_rooms: 2,
    total_rooms: 4,
    property_type: "Boarding House",
    occupancy_type: "Bedspace",
    allowed_gender: "Any / Co-ed",
    address: "Nasipit Rd",
    city: "Cebu City",
    description: null,
    cover_image: null,
    images: null,
    availability_status: "available",
    created_at: "2026-11-01T00:00:00Z",
    amenities: [],
    utilities: null,
    room_features: null,
    bathroom_features: null,
    kitchen_features: null,
    laundry_features: null,
    safety_features: null,
    house_rules: null,
    latitude: null,
    longitude: null,
    ...overrides,
  };
}

const NO_PREFERENCES: ComparePreferences = {
  features: [],
  rules: [],
  center: null,
};

function findRow(sections: CompareSection[], id: string): CompareRow {
  const row = sections
    .flatMap((section) => section.rows)
    .find((r) => r.id === id);
  if (!row) throw new Error(`No row ${id}`);
  return row;
}

describe("listingFacts", () => {
  it("reads the seed's short names as the form's options, from any feature column", () => {
    const facts = listingFacts(
      makeListing({
        // The seed listings keep everything in amenities.
        amenities: ["WiFi", "Shared kitchen", "Laundry area", "24/7 security"],
        room_features: ["Air conditioning"],
      }),
      null,
    );
    expect([...facts.features].sort()).toEqual(
      [
        "Air Conditioning",
        "Has Kitchen",
        "Has Laundry Area",
        "Security Guard",
        "Wi-Fi Included",
      ].sort(),
    );
    expect(facts.otherFeatures).toEqual([]);
  });

  it("keeps what matches no option, once, as written", () => {
    const facts = listingFacts(
      makeListing({
        amenities: ["Rooftop", "WiFi", "rooftop", "Near jeepney stop"],
      }),
      null,
    );
    expect(facts.otherFeatures).toEqual(["Rooftop", "Near jeepney stop"]);
  });

  it("reads only whole-line standard rules as house rules, the rest as notes", () => {
    const facts = listingFacts(
      makeListing({
        house_rules:
          "Pets Allowed\nNo Curfew\n\nAdditional Notes:\nVisitors allowed until 9 PM only.",
      }),
      null,
    );
    expect([...facts.rules]).toEqual(["Pets Allowed", "No Curfew"]);
    expect(facts.ruleNotes).toBe("Visitors allowed until 9 PM only.");
  });

  it("measures the distance only with a place and a pin", () => {
    const pinned = makeListing({ latitude: 10.3229, longitude: 123.899 });
    expect(listingFacts(pinned, null).distanceKm).toBeNull();
    expect(listingFacts(makeListing(), USC_TALAMBAN).distanceKm).toBeNull();

    const km = listingFacts(pinned, USC_TALAMBAN).distanceKm;
    // Lahug to USC Talamban: about 3.7 km in a straight line.
    expect(km).toBeGreaterThan(3.5);
    expect(km).toBeLessThan(3.9);
  });
});

describe("overBudgetBy", () => {
  it("is how far over the budget a rent is", () => {
    expect(overBudgetBy(4300, 3500)).toBe(800);
    expect(overBudgetBy(3500, 3500)).toBe(0);
    expect(overBudgetBy(2800, 3500)).toBe(0);
    expect(overBudgetBy(9000, undefined)).toBe(0);
  });
});

describe("positionsOfLowest", () => {
  it("finds the lowest, and every place tied for it", () => {
    expect([...positionsOfLowest([3500, 2800, 4500])]).toEqual([1]);
    expect([...positionsOfLowest([2800, 3500, 2800])]).toEqual([0, 2]);
  });

  it("finds nothing when all are the same, or fewer than two have a number", () => {
    expect(positionsOfLowest([3000, 3000]).size).toBe(0);
    expect(positionsOfLowest([1.2, null]).size).toBe(0);
    expect(positionsOfLowest([null, null]).size).toBe(0);
  });

  it("skips places with no number", () => {
    expect([...positionsOfLowest([null, 2.5, 0.8])]).toEqual([2]);
  });
});

describe("buildCompareTable (S3-15.1, #335)", () => {
  const santos = makeListing({
    id: "santos",
    monthly_rent: 3500,
    available_rooms: 4,
    total_rooms: 6,
    amenities: ["WiFi", "Shared kitchen", "Laundry area", "Study area"],
    house_rules: "Curfew 10 PM. Keep common areas clean.",
    latitude: 10.353,
    longitude: 123.9125,
  });
  const lahug = makeListing({
    id: "lahug",
    monthly_rent: 4500,
    available_rooms: 1,
    total_rooms: 4,
    availability_status: "almost_full",
    amenities: ["WiFi", "Air conditioning", "Private CR", "Water included"],
    house_rules: "Pets Allowed",
    latitude: 10.3229,
    longitude: 123.899,
  });
  const dorm = makeListing({
    id: "dorm",
    monthly_rent: 2800,
    available_rooms: 0,
    total_rooms: 10,
    availability_status: "fully_occupied",
    property_type: "Dormitory",
    occupancy_type: "Shared Room",
    amenities: ["WiFi", "Shared CR", "Rooftop"],
    house_rules: null,
  });

  it("has a section for the basics, each of the 7 feature groups, other features and house rules", () => {
    const sections = buildCompareTable([santos, lahug], NO_PREFERENCES);
    expect(sections.map((section) => section.title)).toEqual([
      "Rent and rooms",
      "Utilities",
      "Room Features",
      "Bathroom",
      "Kitchen",
      "Laundry",
      "Safety & Security",
      "Parking & Property",
      "Other features",
      "House rules",
    ]);
    // 20 feature options, 5 house rules and the notes.
    const rows = sections.flatMap((section) => section.rows);
    expect(rows.filter((row) => row.id.startsWith("feature:"))).toHaveLength(
      20,
    );
    expect(rows.filter((row) => row.id.startsWith("rule:"))).toHaveLength(5);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  });

  it("gives one cell per place, in the order given", () => {
    const rent = findRow(
      buildCompareTable([lahug, dorm, santos], NO_PREFERENCES),
      "rent",
    );
    expect(rent.cells.map((cell) => cell.kind === "rent" && cell.rent)).toEqual(
      [4500, 2800, 3500],
    );
  });

  it("highlights the lowest rent, and how far over the budget each rent is", () => {
    const rent = findRow(
      buildCompareTable([santos, lahug, dorm], {
        ...NO_PREFERENCES,
        maxRent: 3700,
      }),
      "rent",
    );
    expect(rent.cells).toEqual([
      { kind: "rent", rent: 3500, lowest: false, overBudgetBy: 0 },
      { kind: "rent", rent: 4500, lowest: false, overBudgetBy: 800 },
      { kind: "rent", rent: 2800, lowest: true, overBudgetBy: 0 },
    ]);
  });

  it("reads the status, the rooms left and the types", () => {
    const sections = buildCompareTable([santos, dorm], NO_PREFERENCES);
    expect(findRow(sections, "status").cells).toEqual([
      { kind: "status", status: "available" },
      { kind: "status", status: "fully_occupied" },
    ]);
    expect(findRow(sections, "rooms").cells).toEqual([
      { kind: "rooms", available: 4, total: 6 },
      { kind: "rooms", available: 0, total: 10 },
    ]);
    expect(findRow(sections, "property_type").cells).toEqual([
      { kind: "text", text: "Boarding House" },
      { kind: "text", text: "Dormitory" },
    ]);
  });

  it("adds the distance row only with a place, and highlights the nearest", () => {
    expect(
      buildCompareTable([santos, lahug], NO_PREFERENCES)
        .flatMap((section) => section.rows)
        .some((row) => row.id === "distance"),
    ).toBe(false);

    const distance = findRow(
      buildCompareTable([lahug, santos, dorm], {
        ...NO_PREFERENCES,
        center: USC_TALAMBAN,
      }),
      "distance",
    );
    const [lahugCell, santosCell, dormCell] = distance.cells;
    expect(lahugCell).toMatchObject({ kind: "distance", nearest: false });
    // Santos is at USC Talamban's own spot.
    expect(santosCell).toMatchObject({
      kind: "distance",
      km: 0,
      nearest: true,
    });
    // The dorm has no pin.
    expect(dormCell).toEqual({ kind: "distance", km: null, nearest: false });
  });

  it("ticks a feature row from the seed's short names", () => {
    const sections = buildCompareTable([santos, lahug, dorm], NO_PREFERENCES);
    expect(findRow(sections, "feature:Wi-Fi Included").cells).toEqual([
      { kind: "mark", has: true },
      { kind: "mark", has: true },
      { kind: "mark", has: true },
    ]);
    expect(findRow(sections, "feature:Air Conditioning").cells).toEqual([
      { kind: "mark", has: false },
      { kind: "mark", has: true },
      { kind: "mark", has: false },
    ]);
    // "Study area" is a Table/Desk.
    expect(findRow(sections, "feature:Table/Desk").cells[0]).toEqual({
      kind: "mark",
      has: true,
    });
    expect(findRow(sections, "other_features").cells).toEqual([
      { kind: "text", text: null },
      { kind: "text", text: null },
      { kind: "text", text: "Rooftop" },
    ]);
  });

  it("ticks only the standard house rules, and shows the rest as notes", () => {
    const sections = buildCompareTable([santos, lahug], NO_PREFERENCES);
    expect(findRow(sections, "rule:Pets Allowed").cells).toEqual([
      { kind: "mark", has: false },
      { kind: "mark", has: true },
    ]);
    // "Curfew 10 PM" isn't No Curfew.
    expect(findRow(sections, "rule:No Curfew").cells).toEqual([
      { kind: "mark", has: false },
      { kind: "mark", has: false },
    ]);
    expect(findRow(sections, "rule_notes").cells).toEqual([
      { kind: "text", text: "Curfew 10 PM. Keep common areas clean." },
      { kind: "text", text: null },
    ]);
  });

  it("marks the renter's must-have rows, and only those", () => {
    const sections = buildCompareTable([santos, lahug], {
      ...NO_PREFERENCES,
      features: ["Air Conditioning"],
      rules: ["Pets Allowed"],
    });
    const mustHaves = sections
      .flatMap((section) => section.rows)
      .filter((row) => row.mustHave)
      .map((row) => row.id);
    expect(mustHaves).toEqual([
      "feature:Air Conditioning",
      "rule:Pets Allowed",
    ]);
  });

  it("keeps Cooking Allowed the feature and Cooking Allowed the rule apart", () => {
    const sections = buildCompareTable([santos, lahug], {
      ...NO_PREFERENCES,
      rules: ["Cooking Allowed"],
    });
    expect(findRow(sections, "feature:Cooking Allowed").mustHave).toBe(false);
    expect(findRow(sections, "rule:Cooking Allowed").mustHave).toBe(true);
  });

  it("says which rows are the same for every place", () => {
    const sections = buildCompareTable([santos, lahug], {
      ...NO_PREFERENCES,
      center: USC_TALAMBAN,
    });
    const same = (id: string) => findRow(sections, id).same;

    expect(same("rent")).toBe(false);
    expect(same("status")).toBe(false);
    expect(same("property_type")).toBe(true);
    expect(same("gender")).toBe(true);
    expect(same("distance")).toBe(false);
    expect(same("feature:Wi-Fi Included")).toBe(true);
    expect(same("feature:CCTV")).toBe(true);
    expect(same("feature:Air Conditioning")).toBe(false);
    expect(same("rule:Pets Allowed")).toBe(false);
    expect(same("rule_notes")).toBe(false);
  });

  it("counts two distances that show the same as the same", () => {
    const sections = buildCompareTable(
      [
        makeListing({ id: "a", latitude: 10.3229, longitude: 123.899 }),
        makeListing({ id: "b", latitude: 10.32291, longitude: 123.89901 }),
      ],
      { ...NO_PREFERENCES, center: USC_TALAMBAN },
    );
    expect(findRow(sections, "distance").same).toBe(true);
  });
});
