import { describe, expect, it } from "vitest";
import type { ListingPreview } from "@/types/listing";
import { ALL_CANONICAL_FEATURES } from "@/lib/listing-features";
import { formatDistance } from "@/lib/geo";
import {
  PRIORITY_WEIGHTS,
  buildCompareTable,
  listingFacts,
  missingText,
  overBudgetBy,
  positionsOfLowest,
  rankComparedListings,
  scoreWeights,
  type BestMatchPreferences,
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

// ── The best match (S3-15.2, #336) ───────────────────────────────────

// One degree of latitude in kilometers, on the sphere geo.ts measures
// with: a place `km` north of USC Talamban is exactly `km` away.
const KM_PER_DEGREE = (6371.0088 * Math.PI) / 180;

function kmNorthOfUsc(km: number) {
  return {
    latitude: USC_TALAMBAN.lat + km / KM_PER_DEGREE,
    longitude: USC_TALAMBAN.lng,
  };
}

// The first `count` of the listing form's 20 options.
function withFeatures(count: number) {
  return { amenities: ALL_CANONICAL_FEATURES.slice(0, count) };
}

const NO_BEST_MATCH_PREFERENCES: BestMatchPreferences = {
  ...NO_PREFERENCES,
  priority: "balanced",
  renterGender: null,
};

function rankedIds(
  listings: ListingPreview[],
  preferences: Partial<BestMatchPreferences> = {},
): string[] {
  return rankComparedListings(listings, {
    ...NO_BEST_MATCH_PREFERENCES,
    ...preferences,
  }).ranked.map((place) => place.listing.id);
}

describe("scoreWeights", () => {
  it("adds up to 1 for every priority", () => {
    for (const weights of Object.values(PRIORITY_WEIGHTS)) {
      expect(weights.price + weights.features + weights.distance).toBeCloseTo(
        1,
      );
    }
  });

  it("splits distance's share evenly between price and features with no place", () => {
    const balanced = scoreWeights("balanced", false);
    expect(balanced.price).toBeCloseTo(0.55);
    expect(balanced.features).toBeCloseTo(0.45);
    expect(balanced.distance).toBe(0);
    expect(scoreWeights("balanced", true)).toEqual(PRIORITY_WEIGHTS.balanced);
  });
});

describe("missingText", () => {
  it("says what's missing in the table's own words", () => {
    expect(missingText("Wi-Fi Included")).toBe("Wi-Fi not included");
    expect(missingText("Has Parking")).toBe("No parking");
    expect(missingText("Has Washing Machine")).toBe("No washing machine");
    expect(missingText("Pets Allowed")).toBe("Pets not allowed");
    expect(missingText("Bed Provided")).toBe("Bed not provided");
    expect(missingText("No Curfew")).toBe("Has a curfew");
    expect(missingText("CCTV")).toBe("No CCTV");
    expect(missingText("Air Conditioning")).toBe("No Air Conditioning");
  });
});

describe("rankComparedListings (S3-15.2, #336)", () => {
  describe("never the pick", () => {
    it("a place with no rooms left, however cheap", () => {
      const full = makeListing({
        id: "full",
        monthly_rent: 2000,
        available_rooms: 0,
        availability_status: "fully_occupied",
      });
      const open = makeListing({ id: "open", monthly_rent: 3500 });
      const result = rankComparedListings(
        [full, open],
        NO_BEST_MATCH_PREFERENCES,
      );

      expect(result.best?.listing.id).toBe("open");
      expect(result.ranked.map((place) => place.listing.id)).toEqual([
        "open",
        "full",
      ]);
      expect(result.ranked[1]).toMatchObject({
        ruledOut: "full",
        mainReason: "No rooms left",
      });
    });

    it("a place whose gender policy doesn't take the renter", () => {
      const femaleOnly = makeListing({
        id: "female-only",
        monthly_rent: 2000,
        allowed_gender: "Female Only",
      });
      const maleOnly = makeListing({
        id: "male-only",
        monthly_rent: 2200,
        allowed_gender: "Male Only",
      });
      const coed = makeListing({ id: "coed", monthly_rent: 3500 });
      const listings = [femaleOnly, maleOnly, coed];

      const forMale = rankComparedListings(listings, {
        ...NO_BEST_MATCH_PREFERENCES,
        renterGender: "Male",
      });
      expect(forMale.best?.listing.id).toBe("male-only");
      expect(forMale.ranked.at(-1)).toMatchObject({
        ruledOut: "gender",
        mainReason: "Female only",
      });

      const forFemale = rankComparedListings(listings, {
        ...NO_BEST_MATCH_PREFERENCES,
        renterGender: "Female",
      });
      expect(forFemale.best?.listing.id).toBe("female-only");
      expect(forFemale.ranked.at(-1)).toMatchObject({
        ruledOut: "gender",
        mainReason: "Male only",
      });
    });

    it("has no gender check for Other, Prefer not to say or no gender", () => {
      const femaleOnly = makeListing({
        id: "female-only",
        monthly_rent: 2000,
        allowed_gender: "Female Only",
      });
      const maleOnly = makeListing({
        id: "male-only",
        monthly_rent: 2500,
        allowed_gender: "Male Only",
      });
      for (const renterGender of ["Other", "Prefer not to say", null]) {
        const result = rankComparedListings([maleOnly, femaleOnly], {
          ...NO_BEST_MATCH_PREFERENCES,
          renterGender,
        });
        expect(result.ranked.every((place) => place.ruledOut === null)).toBe(
          true,
        );
        expect(result.best?.listing.id).toBe("female-only");
      }
    });

    it("leaves no pick when every place is ruled out", () => {
      const result = rankComparedListings(
        [
          makeListing({ id: "a", allowed_gender: "Female Only" }),
          makeListing({
            id: "b",
            available_rooms: 0,
            availability_status: "fully_occupied",
          }),
        ],
        { ...NO_BEST_MATCH_PREFERENCES, renterGender: "Male" },
      );
      expect(result.best).toBeNull();
      expect(result.reasons).toEqual([]);
      expect(result.noneFitsEverything).toBe(false);
      expect(result.ranked.map((place) => place.mainReason)).toEqual([
        "Female only",
        "No rooms left",
      ]);
    });
  });

  describe("fits everything first", () => {
    const cheapNoWifi = makeListing({
      id: "cheap-no-wifi",
      monthly_rent: 2500,
      ...withFeatures(0),
    });
    const fits = makeListing({
      id: "fits",
      monthly_rent: 3500,
      amenities: ["WiFi"],
    });
    const overBudget = makeListing({
      id: "over-budget",
      monthly_rent: 4500,
      amenities: ["Wi-Fi Included"],
    });

    it("ranks over budget or missing a must-have below the places that fit", () => {
      const result = rankComparedListings([cheapNoWifi, overBudget, fits], {
        ...NO_BEST_MATCH_PREFERENCES,
        maxRent: 4000,
        features: ["Wi-Fi Included"],
      });

      // One miss each: the smaller overrun (none) first.
      expect(result.ranked.map((place) => place.listing.id)).toEqual([
        "fits",
        "cheap-no-wifi",
        "over-budget",
      ]);
      expect(result.noneFitsEverything).toBe(false);
      expect(result.ranked[1].mainReason).toBe("Wi-Fi not included");
      expect(result.ranked[2].mainReason).toBe("Over budget by ₱500");
    });

    it("puts fewer misses first", () => {
      const missesTwo = makeListing({ id: "misses-two", monthly_rent: 2000 });
      const missesOne = makeListing({
        id: "misses-one",
        monthly_rent: 3000,
        amenities: ["CCTV"],
      });
      const result = rankComparedListings([missesTwo, missesOne], {
        ...NO_BEST_MATCH_PREFERENCES,
        features: ["CCTV", "Wi-Fi Included"],
      });
      expect(result.ranked.map((place) => place.listing.id)).toEqual([
        "misses-one",
        "misses-two",
      ]);
      expect(result.ranked[1].mainReason).toBe("No CCTV, and 1 more");
    });

    it("counts WiFi as Wi-Fi Included", () => {
      const result = rankComparedListings([fits, cheapNoWifi], {
        ...NO_BEST_MATCH_PREFERENCES,
        features: ["Wi-Fi Included"],
      });
      expect(result.best?.listing.id).toBe("fits");
      expect(result.best?.fitsEverything).toBe(true);
      expect(result.reasons).toContain("Has your must-have: Wi-Fi Included");
    });

    it("counts the must-haves it has in words: both, or all of them", () => {
      const hasThree = makeListing({
        id: "has-three",
        amenities: ["WiFi", "CCTV"],
        house_rules: "Pets Allowed",
      });
      const reasonsFor = (features: string[], rules: string[]) =>
        rankComparedListings([hasThree], {
          ...NO_BEST_MATCH_PREFERENCES,
          features,
          rules,
        }).reasons;

      expect(reasonsFor(["Wi-Fi Included", "CCTV"], [])).toContain(
        "Has both of your must-haves",
      );
      expect(
        reasonsFor(["Wi-Fi Included", "CCTV"], ["Pets Allowed"]),
      ).toContain("Has all 3 of your must-haves");
    });

    it("names the closest when none fits, and says so", () => {
      const result = rankComparedListings(
        [
          makeListing({
            id: "far-over",
            monthly_rent: 5000,
            amenities: ["WiFi"],
          }),
          makeListing({
            id: "just-over",
            monthly_rent: 4300,
            amenities: ["WiFi"],
          }),
          makeListing({ id: "no-wifi", monthly_rent: 3000 }),
        ],
        {
          ...NO_BEST_MATCH_PREFERENCES,
          maxRent: 4000,
          features: ["Wi-Fi Included"],
        },
      );
      expect(result.noneFitsEverything).toBe(true);
      // One miss each; just-over and no-wifi tie on misses, then overrun.
      expect(result.best?.listing.id).toBe("no-wifi");
      expect(result.best?.misses).toEqual([
        { kind: "feature", feature: "Wi-Fi Included" },
      ]);
      expect(result.ranked.map((place) => place.listing.id)).toEqual([
        "no-wifi",
        "just-over",
        "far-over",
      ]);
      expect(result.ranked[1].mainReason).toBe("Over budget by ₱300");
    });

    it("doesn't say none fits when the renter asked for nothing", () => {
      const result = rankComparedListings(
        [
          makeListing({ id: "a" }),
          makeListing({ id: "b", monthly_rent: 4000 }),
        ],
        NO_BEST_MATCH_PREFERENCES,
      );
      expect(result.noneFitsEverything).toBe(false);
    });
  });

  describe("the score", () => {
    // One set where each priority picks a different place.
    const cheapest = makeListing({
      id: "cheapest",
      monthly_rent: 2000,
      ...withFeatures(3),
      ...kmNorthOfUsc(3),
    });
    const mostFeatures = makeListing({
      id: "most-features",
      monthly_rent: 4000,
      ...withFeatures(12),
      ...kmNorthOfUsc(2.5),
    });
    const nearest = makeListing({
      id: "nearest",
      monthly_rent: 3800,
      ...withFeatures(4),
      ...kmNorthOfUsc(0.3),
    });
    const allRound = makeListing({
      id: "all-round",
      monthly_rent: 3200,
      ...withFeatures(9),
      ...kmNorthOfUsc(0.6),
    });
    const set = [cheapest, mostFeatures, nearest, allRound];

    it("changes the pick with each priority", () => {
      const pick = (priority: BestMatchPreferences["priority"]) =>
        rankComparedListings(set, {
          ...NO_BEST_MATCH_PREFERENCES,
          center: USC_TALAMBAN,
          priority,
        }).best?.listing.id;

      expect(pick("balanced")).toBe("all-round");
      expect(pick("price")).toBe("cheapest");
      expect(pick("features")).toBe("most-features");
      expect(pick("distance")).toBe("nearest");
    });

    it("weighs cheapest ÷ rent, features ÷ the most, and nearest ÷ distance", () => {
      const result = rankComparedListings(set, {
        ...NO_BEST_MATCH_PREFERENCES,
        center: USC_TALAMBAN,
      });
      const allRoundPlace = result.ranked.find(
        (place) => place.listing.id === "all-round",
      )!;
      expect(allRoundPlace.parts.price).toBeCloseTo(2000 / 3200);
      expect(allRoundPlace.parts.features).toBeCloseTo(9 / 12);
      expect(allRoundPlace.parts.distance).toBeCloseTo(0.3 / 0.6);
      expect(allRoundPlace.score).toBeCloseTo(
        0.4 * (2000 / 3200) + 0.3 * (9 / 12) + 0.3 * (0.3 / 0.6),
      );
    });

    it("ignores distance with no place set", () => {
      const result = rankComparedListings(set, NO_BEST_MATCH_PREFERENCES);
      expect(result.ranked.every((place) => place.parts.distance === 0)).toBe(
        true,
      );
      // Price 0.55, features 0.45.
      expect(result.best?.listing.id).toBe("most-features");

      // Moving the pins changes nothing.
      const moved = set.map((listing) => ({ ...listing, ...kmNorthOfUsc(9) }));
      expect(rankedIds(moved)).toEqual(rankedIds(set));
      // And Distance can't matter most without a place: its weight goes
      // to price and features.
      expect(
        rankComparedListings(set, {
          ...NO_BEST_MATCH_PREFERENCES,
          priority: "distance",
        }).best?.listing.id,
      ).toBe("most-features");
    });

    it("doesn't let a place 10 m away swamp the rest", () => {
      const result = rankComparedListings(
        [
          makeListing({ id: "right-there", ...kmNorthOfUsc(0.01) }),
          makeListing({ id: "near", ...kmNorthOfUsc(0.1) }),
        ],
        { ...NO_BEST_MATCH_PREFERENCES, center: USC_TALAMBAN },
      );
      const near = result.ranked.find((place) => place.listing.id === "near")!;
      // Within 50 m counts as right there: 0.05 ÷ 0.1.
      expect(near.parts.distance).toBeCloseTo(0.5);
    });

    it("scores a place with no pin as far, when a place is set", () => {
      const result = rankComparedListings(
        [
          makeListing({ id: "no-pin" }),
          makeListing({ id: "pinned", ...kmNorthOfUsc(4) }),
        ],
        { ...NO_BEST_MATCH_PREFERENCES, center: USC_TALAMBAN },
      );
      expect(result.ranked.map((place) => place.listing.id)).toEqual([
        "pinned",
        "no-pin",
      ]);
      expect(result.ranked[1].mainReason).toBe("Not on the map");
    });
  });

  describe("ties", () => {
    it("go to the lower rent", () => {
      // Balanced with no place: 0.55 × 1 + 0.45 × 5/10 = 0.55 × 2600/4400 + 0.45 × 1.
      const lowerRent = makeListing({
        id: "lower-rent",
        monthly_rent: 2600,
        ...withFeatures(5),
      });
      const moreFeatures = makeListing({
        id: "more-features",
        monthly_rent: 4400,
        ...withFeatures(10),
      });
      const result = rankComparedListings(
        [moreFeatures, lowerRent],
        NO_BEST_MATCH_PREFERENCES,
      );

      expect(result.ranked[0].score).toBeCloseTo(result.ranked[1].score, 9);
      expect(result.ranked.map((place) => place.listing.id)).toEqual([
        "lower-rent",
        "more-features",
      ]);
    });

    it("then to more rooms left", () => {
      expect(
        rankedIds([
          makeListing({ id: "one-room", available_rooms: 1 }),
          makeListing({ id: "three-rooms", available_rooms: 3 }),
        ]),
      ).toEqual(["three-rooms", "one-room"]);
    });

    it("then to the order picked", () => {
      expect(
        rankedIds([
          makeListing({ id: "first" }),
          makeListing({ id: "second" }),
        ]),
      ).toEqual(["first", "second"]);
      expect(
        rankedIds([
          makeListing({ id: "second" }),
          makeListing({ id: "first" }),
        ]),
      ).toEqual(["second", "first"]);
    });
  });

  describe("the reasons", () => {
    const best = makeListing({
      id: "best",
      monthly_rent: 3000,
      amenities: ["WiFi", "CCTV"],
      ...kmNorthOfUsc(0.4),
    });
    const pricier = makeListing({
      id: "pricier",
      monthly_rent: 3500,
      amenities: ["Wi-Fi Included", "CCTV"],
      ...kmNorthOfUsc(2),
    });
    const overBudget = makeListing({
      id: "over-budget",
      monthly_rent: 4800,
      amenities: ["WiFi", "CCTV"],
      ...kmNorthOfUsc(1),
    });
    const preferences: BestMatchPreferences = {
      ...NO_BEST_MATCH_PREFERENCES,
      maxRent: 4000,
      features: ["Wi-Fi Included", "CCTV"],
      center: USC_TALAMBAN,
    };

    it("match the numbers in the table", () => {
      const listings = [pricier, overBudget, best];
      const result = rankComparedListings(listings, preferences);
      const table = buildCompareTable(
        result.ranked.map((place) => place.listing),
        preferences,
      );

      expect(result.best?.listing.id).toBe("best");
      expect(result.reasons).toEqual([
        "Has both of your must-haves",
        "₱500 cheaper than the next",
        "Nearest: 400 m from USC Talamban",
      ]);

      // The table agrees: the best is in the first column, with the lowest
      // rent and the nearest distance, 400 m.
      expect(findRow(table, "rent").cells[0]).toMatchObject({
        rent: 3000,
        lowest: true,
      });
      const distanceCell = findRow(table, "distance").cells[0];
      expect(distanceCell).toMatchObject({ nearest: true });
      expect(
        distanceCell.kind === "distance" && formatDistance(distanceCell.km!),
      ).toBe("400 m");
      expect(findRow(table, "feature:Wi-Fi Included").cells[0]).toEqual({
        kind: "mark",
        has: true,
      });

      // The others: what holds each one back.
      expect(
        result.ranked.map((place) => [place.listing.id, place.mainReason]),
      ).toEqual([
        ["best", "Has both of your must-haves"],
        ["pricier", "1.6 km farther from USC Talamban"],
        ["over-budget", "Over budget by ₱800"],
      ]);
    });

    it("put what matters most first", () => {
      expect(
        rankComparedListings([best, pricier], {
          ...preferences,
          priority: "price",
        }).reasons[0],
      ).toBe("₱500 cheaper than the next");
      expect(
        rankComparedListings([best, pricier], {
          ...preferences,
          priority: "distance",
        }).reasons[0],
      ).toBe("Nearest: 400 m from USC Talamban");
    });

    it("say how much of the budget is left when the pick isn't the cheapest", () => {
      const cheapButFull = makeListing({
        id: "cheap-but-full",
        monthly_rent: 2000,
        available_rooms: 0,
        availability_status: "fully_occupied",
      });
      const result = rankComparedListings([cheapButFull, pricier], {
        ...NO_BEST_MATCH_PREFERENCES,
        maxRent: 4000,
      });
      expect(result.best?.listing.id).toBe("pricier");
      expect(result.reasons).toContain("₱500 under your budget");
    });

    it("name the most features only when the pick has more than every other place", () => {
      const result = rankComparedListings(
        [
          makeListing({ id: "rich", monthly_rent: 3000, ...withFeatures(8) }),
          makeListing({ id: "plain", monthly_rent: 3000, ...withFeatures(2) }),
        ],
        { ...NO_BEST_MATCH_PREFERENCES, priority: "features" },
      );
      expect(result.reasons[0]).toBe("Most features: 8 of 20");
    });

    it("always give at least 2 reasons", () => {
      const result = rankComparedListings(
        [
          makeListing({ id: "a", monthly_rent: 3000 }),
          makeListing({ id: "b", monthly_rent: 3500 }),
        ],
        NO_BEST_MATCH_PREFERENCES,
      );
      expect(result.reasons).toEqual([
        "₱500 cheaper than the next",
        "2 rooms left",
      ]);
    });
  });
});
