import type { ListingPreview } from "@/types/listing";
import {
  ALL_CANONICAL_FEATURES,
  FEATURE_CATEGORIES,
} from "@/lib/listing-features";
import { canonicalizeFeature } from "@/lib/amenity-aliases";
import { STANDARD_HOUSE_RULES, parseHouseRules } from "@/lib/house-rules";
import {
  distanceKm,
  formatDistance,
  listingCoordinates,
  type SearchCenter,
} from "@/lib/geo";
import type { ListingStatus } from "@/lib/listing-status-view";
import { parseAvailabilityStatus } from "@/lib/validations/listing";
import type { ComparePriority } from "@/lib/validations/compare";

/**
 * Comparing a renter's saved places side by side (S3-15, #332), without
 * any React, so it can be unit-tested (compare-listings.test.ts). It runs
 * in the browser, like Find a Place's filters: the compare page has at
 * most 4 places, already loaded.
 *
 * - listingFacts: what each place has, read the same way as Find a Place
 *   reads it, so "WiFi" counts as Wi-Fi Included.
 * - buildCompareTable: the compare page's table (S3-15.1, #335).
 * - rankComparedListings: the best match and its reasons (S3-15.2, #336).
 */

/** What the renter says matters (the compare page's "What matters to you"). */
export interface ComparePreferences {
  /** The most they'd pay a month. None means no budget. */
  maxRent?: number;
  /** Must-have features: the listing form's options. */
  features: readonly string[];
  /** Must-have house rules: the five standard rules. */
  rules: readonly string[];
  /** The school or workplace to measure from, or null. */
  center: SearchCenter | null;
}

/** What one place has, as the comparison reads it. */
export interface ListingFacts {
  /**
   * The listing form's options it has (ALL_CANONICAL_FEATURES), from any
   * of its 7 feature columns, after aliases: the seed's "WiFi" counts as
   * "Wi-Fi Included", as in Find a Place's filters (src/lib/filter-listings.ts).
   */
  features: ReadonlySet<string>;
  /** What its feature columns have that's none of the form's options, as written. */
  otherFeatures: readonly string[];
  /** The standard house rules it ticks (parseHouseRules: free text never counts). */
  rules: ReadonlySet<string>;
  /** Its house rules' free-text notes, or "" when there are none. */
  ruleNotes: string;
  /**
   * The straight-line distance from the renter's place in kilometers, or
   * null with no place set or no pin on the listing.
   */
  distanceKm: number | null;
}

// The 7 feature columns, in the listing form's order.
const FEATURE_COLUMNS = FEATURE_CATEGORIES.map((category) => category.column);

/** Reads what one place has. */
export function listingFacts(
  listing: ListingPreview,
  center: SearchCenter | null,
): ListingFacts {
  const features = new Set<string>();
  const otherFeatures: string[] = [];

  for (const column of FEATURE_COLUMNS) {
    for (const raw of listing[column] ?? []) {
      const feature = canonicalizeFeature(raw);
      if (!feature) continue;

      if (ALL_CANONICAL_FEATURES.includes(feature)) {
        features.add(feature);
      } else if (
        !otherFeatures.some(
          (other) => other.toLowerCase() === feature.toLowerCase(),
        )
      ) {
        otherFeatures.push(feature);
      }
    }
  }

  const { rules, notes } = parseHouseRules(listing.house_rules);
  const pin = listingCoordinates(listing);

  return {
    features,
    otherFeatures,
    rules: new Set(rules),
    ruleNotes: notes,
    distanceKm: center && pin ? distanceKm(center, pin) : null,
  };
}

/** How far over the budget a rent is: 0 when it's within it, or with no budget. */
export function overBudgetBy(rent: number, maxRent?: number): number {
  return maxRent === undefined ? 0 : Math.max(0, rent - maxRent);
}

/**
 * The positions of the smallest numbers in `values`, to highlight the
 * lowest rent or the nearest place. Nothing stands out when fewer than
 * two places have a number, or when every number is the same, so that
 * gives an empty set. A tie gives every place in it.
 */
export function positionsOfLowest(
  values: readonly (number | null)[],
): Set<number> {
  const numbers = values.filter((value): value is number => value !== null);
  if (numbers.length < 2) return new Set();

  const lowest = Math.min(...numbers);
  if (numbers.every((value) => value === lowest)) return new Set();

  const positions = new Set<number>();
  values.forEach((value, position) => {
    if (value === lowest) positions.add(position);
  });
  return positions;
}

/** One cell of the table: what one place has on one row. */
export type CompareCell =
  | {
      kind: "rent";
      rent: number;
      /** The lowest rent of the places compared. */
      lowest: boolean;
      /** How far over the renter's budget it is (0 within it). */
      overBudgetBy: number;
    }
  | { kind: "status"; status: ListingStatus }
  | { kind: "rooms"; available: number; total: number | null }
  | {
      kind: "distance";
      /** Null when the listing has no pin. */
      km: number | null;
      /** The nearest of the places compared. */
      nearest: boolean;
    }
  | { kind: "text"; text: string | null }
  | { kind: "mark"; has: boolean };

export interface CompareRow {
  /** Unique in the table, e.g. "rent", "feature:CCTV", "rule:Pets Allowed". */
  id: string;
  label: string;
  /** A feature or house rule the renter marked as a must-have. */
  mustHave: boolean;
  /** Every place has the same here: "Only show differences" hides the row. */
  same: boolean;
  /** One per place, in the places' order. */
  cells: CompareCell[];
}

export interface CompareSection {
  id: string;
  title: string;
  rows: CompareRow[];
}

// What a cell shows, to tell whether a row is the same for every place.
// The highlights follow from the value, so they're left out, and a
// distance counts as what the table shows ("450 m").
function cellValue(cell: CompareCell): string {
  switch (cell.kind) {
    case "rent":
      return String(cell.rent);
    case "status":
      return cell.status;
    case "rooms":
      return `${cell.available}/${cell.total ?? ""}`;
    case "distance":
      return cell.km === null ? "" : formatDistance(cell.km);
    case "text":
      return cell.text ?? "";
    case "mark":
      return cell.has ? "yes" : "no";
  }
}

function makeRow(
  id: string,
  label: string,
  cells: CompareCell[],
  mustHave = false,
): CompareRow {
  const values = cells.map(cellValue);
  return {
    id,
    label,
    mustHave,
    same: values.every((value) => value === values[0]),
    cells,
  };
}

// A text column's cell: null (shown as "—") when it's empty.
function textCell(value: string | null | undefined): CompareCell {
  const text = value?.trim();
  return { kind: "text", text: text ? text : null };
}

/**
 * The compare page's table (S3-15.1, #335): one cell per place on each
 * row, in the order `listings` comes in, grouped in sections:
 * - Rent and rooms: rent (the lowest highlighted, and how far over the
 *   budget), status, rooms left, property type, room type, gender policy,
 *   and the distance when a place is set (the nearest highlighted);
 * - one section per feature group of the listing form (FEATURE_CATEGORIES),
 *   one row per option, and an "Other" row for what matches no option;
 * - House rules: the five standard rules, and the notes.
 * Must-have rows are marked, and each row says whether it's the same for
 * every place.
 */
export function buildCompareTable(
  listings: readonly ListingPreview[],
  preferences: ComparePreferences,
): CompareSection[] {
  const facts = listings.map((listing) =>
    listingFacts(listing, preferences.center),
  );
  const lowestRent = positionsOfLowest(
    listings.map((listing) => listing.monthly_rent),
  );
  const nearest = positionsOfLowest(facts.map((fact) => fact.distanceKm));
  const mustHaveFeatures = new Set(preferences.features);
  const mustHaveRules = new Set(preferences.rules);

  const basics: CompareRow[] = [
    makeRow(
      "rent",
      "Monthly rent",
      listings.map((listing, position) => ({
        kind: "rent",
        rent: listing.monthly_rent,
        lowest: lowestRent.has(position),
        overBudgetBy: overBudgetBy(listing.monthly_rent, preferences.maxRent),
      })),
    ),
    makeRow(
      "status",
      "Status",
      listings.map((listing) => ({
        kind: "status",
        status: parseAvailabilityStatus(listing.availability_status),
      })),
    ),
    makeRow(
      "rooms",
      "Rooms left",
      listings.map((listing) => ({
        kind: "rooms",
        available: listing.available_rooms,
        total: listing.total_rooms,
      })),
    ),
    makeRow(
      "property_type",
      "Property type",
      listings.map((listing) => textCell(listing.property_type)),
    ),
    makeRow(
      "room_type",
      "Room type",
      listings.map((listing) => textCell(listing.occupancy_type)),
    ),
    makeRow(
      "gender",
      "Gender policy",
      listings.map((listing) => textCell(listing.allowed_gender)),
    ),
  ];
  if (preferences.center) {
    basics.push(
      makeRow(
        "distance",
        "Distance",
        facts.map((fact, position) => ({
          kind: "distance",
          km: fact.distanceKm,
          nearest: nearest.has(position),
        })),
      ),
    );
  }

  const featureSections: CompareSection[] = FEATURE_CATEGORIES.map(
    (category) => ({
      id: category.id,
      title: category.title,
      rows: category.options.map((option) =>
        makeRow(
          `feature:${option}`,
          option,
          facts.map((fact) => ({
            kind: "mark",
            has: fact.features.has(option),
          })),
          mustHaveFeatures.has(option),
        ),
      ),
    }),
  );

  const otherFeatures: CompareSection = {
    id: "other_features",
    title: "Other features",
    rows: [
      makeRow(
        "other_features",
        "Other",
        facts.map((fact) => textCell(fact.otherFeatures.join(", "))),
      ),
    ],
  };

  const houseRules: CompareSection = {
    id: "house_rules",
    title: "House rules",
    rows: [
      ...STANDARD_HOUSE_RULES.map((rule) =>
        makeRow(
          `rule:${rule}`,
          rule,
          facts.map((fact) => ({ kind: "mark", has: fact.rules.has(rule) })),
          mustHaveRules.has(rule),
        ),
      ),
      makeRow(
        "rule_notes",
        "Notes",
        facts.map((fact) => textCell(fact.ruleNotes)),
      ),
    ],
  };

  return [
    { id: "basics", title: "Rent and rooms", rows: basics },
    ...featureSections,
    otherFeatures,
    houseRules,
  ];
}

// ── The best match (S3-15.2, #336) ────────────────────────────────────
//
// Scoring rules, not AI (decided 2026-11-30): the same places and the same
// priorities always give the same pick, and every reason comes from the
// numbers the table shows.

/** How much each part of the score counts. Each set adds up to 1. */
export interface ScoreWeights {
  price: number;
  features: number;
  distance: number;
}

/**
 * The weights for each "What matters most". A starting point, to tune
 * once the team has tried them on the seed listings.
 */
export const PRIORITY_WEIGHTS: Record<ComparePriority, ScoreWeights> = {
  balanced: { price: 0.4, features: 0.3, distance: 0.3 },
  price: { price: 0.6, features: 0.2, distance: 0.2 },
  features: { price: 0.2, features: 0.6, distance: 0.2 },
  distance: { price: 0.2, features: 0.2, distance: 0.6 },
};

/**
 * The weights in use. With no place to measure from, distance counts for
 * nothing, and its share is split evenly between price and features.
 */
export function scoreWeights(
  priority: ComparePriority,
  hasPlace: boolean,
): ScoreWeights {
  const weights = PRIORITY_WEIGHTS[priority];
  if (hasPlace) return weights;
  return {
    price: weights.price + weights.distance / 2,
    features: weights.features + weights.distance / 2,
    distance: 0,
  };
}

/** What the best match needs on top of the table's preferences. */
export interface BestMatchPreferences extends ComparePreferences {
  priority: ComparePriority;
  /**
   * The renter's own profile gender (Male, Female, Other, Prefer not to
   * say), or null. Only Male and Female rule places out.
   */
  renterGender: string | null;
}

/**
 * Why a place can never be the pick: its gender policy doesn't take the
 * renter, or it has no rooms left.
 */
export type RuledOutReason = "gender" | "full";

/** Something a place lacks of what the renter asked for. */
export type CompareMiss =
  | { kind: "budget"; overBy: number }
  | { kind: "feature"; feature: string }
  | { kind: "rule"; rule: string };

export interface RankedPlace {
  listing: ListingPreview;
  /** 1 for the best match. */
  rank: number;
  /** Where it was in the renter's picks (0 for the first). */
  pickedOrder: number;
  /** Why it can't be the pick (it's listed last), or null. */
  ruledOut: RuledOutReason | null;
  /** What it lacks of the budget and must-haves: the budget first. */
  misses: CompareMiss[];
  /** Within the budget, with every must-have. */
  fitsEverything: boolean;
  overBudgetBy: number;
  /** Each part from 0 to 1, as the score weighs them. */
  parts: ScoreWeights;
  /** The weighted sum of the parts, from 0 to 1. */
  score: number;
  /** How many of the listing form's options it has (out of 20). */
  featureCount: number;
  /** Kilometers from the renter's place, or null. */
  distanceKm: number | null;
  /**
   * One line on why it's where it is: the best match's first reason, or
   * for the rest what holds it back ("Over budget by ₱800", "Female only",
   * "No rooms left", "₱1,000 more a month").
   */
  mainReason: string;
}

export interface BestMatchResult {
  /** Every place, best first: the table's columns follow this order. */
  ranked: RankedPlace[];
  /** The pick, or null when every place is ruled out. */
  best: RankedPlace | null;
  /** 2 to 4 reasons for the pick, its strongest first (none without a pick). */
  reasons: string[];
  /**
   * The renter set a budget or must-haves, and none of the places that can
   * be the pick meets them all: the pick is only the closest.
   */
  noneFitsEverything: boolean;
}

// Distances under 50 m count as "right there": nearest ÷ distance would
// otherwise swing wildly near zero (a place 10 m away would score five
// times one 50 m away).
const NEAR_ENOUGH_KM = 0.05;

// Scores closer than this are a tie (they're sums of fractions).
const SCORE_TIE = 1e-9;

function formatPeso(amount: number): string {
  return `₱${amount.toLocaleString("en-US")}`;
}

// The renter's gender against the listing's policy (GENDER_POLICIES).
// There's no check for Other, Prefer not to say or no gender.
function genderRulesOut(
  policy: string | null,
  renterGender: string | null,
): boolean {
  const normalized = policy?.trim().toLowerCase();
  if (renterGender === "Male") return normalized === "female only";
  if (renterGender === "Female") return normalized === "male only";
  return false;
}

function hasNoRoomsLeft(listing: ListingPreview): boolean {
  return (
    parseAvailabilityStatus(listing.availability_status) === "fully_occupied" ||
    listing.available_rooms <= 0
  );
}

/**
 * A missing must-have in words, matching the table's row names:
 * "Wi-Fi not included", "No parking", "Pets not allowed", "Has a curfew",
 * "No CCTV".
 */
export function missingText(item: string): string {
  if (item === "No Curfew") return "Has a curfew";
  if (item.endsWith(" Included")) {
    return `${item.slice(0, -" Included".length)} not included`;
  }
  if (item.endsWith(" Allowed")) {
    return `${item.slice(0, -" Allowed".length)} not allowed`;
  }
  if (item.endsWith(" Provided")) {
    return `${item.slice(0, -" Provided".length)} not provided`;
  }
  if (item.startsWith("Has ")) {
    return `No ${item.slice("Has ".length).toLowerCase()}`;
  }
  return `No ${item}`;
}

/** A miss in words: "Over budget by ₱800", or the missing must-have. */
export function missText(miss: CompareMiss): string {
  switch (miss.kind) {
    case "budget":
      return `Over budget by ${formatPeso(miss.overBy)}`;
    case "feature":
      return missingText(miss.feature);
    case "rule":
      return missingText(miss.rule);
  }
}

/** Every miss in one line: the first, and how many more. */
export function missSummary(misses: readonly CompareMiss[]): string {
  if (misses.length === 0) return "";
  const first = missText(misses[0]);
  return misses.length === 1
    ? first
    : `${first}, and ${misses.length - 1} more`;
}

function ruledOutText(place: {
  listing: ListingPreview;
  ruledOut: RuledOutReason;
}) {
  if (place.ruledOut === "full") return "No rooms left";
  // "Female Only" reads as "Female only".
  const policy = place.listing.allowed_gender?.trim() ?? "";
  return policy.charAt(0).toUpperCase() + policy.slice(1).toLowerCase();
}

type ScoredPlace = Omit<RankedPlace, "rank" | "mainReason">;

// The ranking, as a sort comparator:
// 1. a place that can be the pick before one that can't;
// 2. fewest misses (0 is "fits everything"), then the smallest overrun;
// 3. the higher score;
// 4. ties: the lower rent, then more rooms left, then the order picked.
function compareScoredPlaces(a: ScoredPlace, b: ScoredPlace): number {
  if ((a.ruledOut === null) !== (b.ruledOut === null)) {
    return a.ruledOut === null ? -1 : 1;
  }
  if (a.misses.length !== b.misses.length) {
    return a.misses.length - b.misses.length;
  }
  if (a.overBudgetBy !== b.overBudgetBy) {
    return a.overBudgetBy - b.overBudgetBy;
  }
  if (Math.abs(a.score - b.score) > SCORE_TIE) {
    return b.score - a.score;
  }
  if (a.listing.monthly_rent !== b.listing.monthly_rent) {
    return a.listing.monthly_rent - b.listing.monthly_rent;
  }
  if (a.listing.available_rooms !== b.listing.available_rooms) {
    return b.listing.available_rooms - a.listing.available_rooms;
  }
  return a.pickedOrder - b.pickedOrder;
}

type ReasonKind = "price" | "mustHaves" | "distance" | "features";

// Which reason comes first for each "What matters most".
const REASON_ORDER: Record<ComparePriority, ReasonKind[]> = {
  balanced: ["mustHaves", "price", "distance", "features"],
  price: ["price", "mustHaves", "distance", "features"],
  features: ["features", "mustHaves", "price", "distance"],
  distance: ["distance", "mustHaves", "price", "features"],
};

// The pick's 2 to 4 reasons, from the same numbers as the table: its rent
// against the others' (the table's "Lowest rent"), the must-have rows, the
// distance row (its "Nearest") and the feature rows.
function bestMatchReasons(
  best: ScoredPlace,
  places: readonly ScoredPlace[],
  preferences: BestMatchPreferences,
): string[] {
  const { listing } = best;
  const others = places.filter((place) => place !== best);
  const reasons: Record<ReasonKind, string | null> = {
    price: null,
    mustHaves: null,
    distance: null,
    features: null,
  };

  // Price: the cheapest, or what it leaves of the budget.
  const lowestRent = positionsOfLowest(
    places.map((place) => place.listing.monthly_rent),
  );
  const nextRent = Math.min(
    ...others.map((place) => place.listing.monthly_rent),
  );
  if (listing.monthly_rent < nextRent) {
    reasons.price = `${formatPeso(nextRent - listing.monthly_rent)} cheaper than the next`;
  } else if (lowestRent.has(places.indexOf(best))) {
    reasons.price = "Tied for the lowest rent";
  } else if (
    preferences.maxRent !== undefined &&
    listing.monthly_rent <= preferences.maxRent
  ) {
    reasons.price =
      listing.monthly_rent < preferences.maxRent
        ? `${formatPeso(preferences.maxRent - listing.monthly_rent)} under your budget`
        : "Right at your budget";
  }

  // Must-haves: only when it has every one.
  const mustHaves = [...preferences.features, ...preferences.rules];
  if (
    mustHaves.length > 0 &&
    !best.misses.some((miss) => miss.kind !== "budget")
  ) {
    reasons.mustHaves =
      mustHaves.length === 1
        ? `Has your must-have: ${mustHaves[0]}`
        : mustHaves.length === 2
          ? "Has both of your must-haves"
          : `Has all ${mustHaves.length} of your must-haves`;
  }

  // Distance: how far, and whether it's the nearest.
  if (preferences.center && best.distanceKm !== null) {
    const where = `${formatDistance(best.distanceKm)} from ${preferences.center.label ?? "your pin"}`;
    const nearest = positionsOfLowest(places.map((place) => place.distanceKm));
    reasons.distance = nearest.has(places.indexOf(best))
      ? `Nearest: ${where}`
      : where;
  }

  // Features: only when it has more than any other place.
  const othersMost = Math.max(0, ...others.map((place) => place.featureCount));
  if (best.featureCount > othersMost) {
    reasons.features = `Most features: ${best.featureCount} of ${ALL_CANONICAL_FEATURES.length}`;
  }

  const picked = REASON_ORDER[preferences.priority]
    .map((kind) => reasons[kind])
    .filter((reason): reason is string => reason !== null)
    .slice(0, 4);

  // At least 2 reasons: plain facts from the table to fill in.
  const fillers = [
    reasons.features === null && best.featureCount > 0
      ? `${best.featureCount} of the ${ALL_CANONICAL_FEATURES.length} features`
      : null,
    `${listing.available_rooms} ${listing.available_rooms === 1 ? "room" : "rooms"} left`,
    `${formatPeso(listing.monthly_rent)} a month`,
  ];
  for (const filler of fillers) {
    if (picked.length >= 2) break;
    if (filler !== null) picked.push(filler);
  }
  return picked;
}

// What holds a place that fits everything back from the pick: the part of
// the score where it falls furthest behind (weighted), or the tie-break.
function behindBestText(
  place: ScoredPlace,
  best: ScoredPlace,
  weights: ScoreWeights,
  centerLabel: string | null,
): string {
  const gaps: { gap: number; text: string }[] = [
    {
      gap: weights.price * (best.parts.price - place.parts.price),
      text: `${formatPeso(place.listing.monthly_rent - best.listing.monthly_rent)} more a month`,
    },
    {
      gap: weights.features * (best.parts.features - place.parts.features),
      text: `${best.featureCount - place.featureCount} fewer ${best.featureCount - place.featureCount === 1 ? "feature" : "features"}`,
    },
    {
      gap: weights.distance * (best.parts.distance - place.parts.distance),
      text:
        place.distanceKm === null
          ? "Not on the map"
          : best.distanceKm === null
            ? formatDistance(place.distanceKm)
            : `${formatDistance(place.distanceKm - best.distanceKm)} farther from ${centerLabel ?? "your pin"}`,
    },
  ];
  const biggest = gaps.reduce((a, b) => (b.gap > a.gap ? b : a));
  if (biggest.gap > SCORE_TIE) return biggest.text;

  // The same score: the tie-break decided.
  if (place.listing.monthly_rent > best.listing.monthly_rent) {
    return `${formatPeso(place.listing.monthly_rent - best.listing.monthly_rent)} more a month`;
  }
  if (place.listing.available_rooms < best.listing.available_rooms) {
    return "Fewer rooms left";
  }
  return "Same score, picked later";
}

/**
 * Ranks the compared places and picks the best match for what the renter
 * says matters (S3-15.2, #336):
 *
 * 1. Never the pick (listed last, with the reason): no rooms left, or a
 *    gender policy that doesn't take the renter (by their profile; no
 *    check for Other, Prefer not to say or no gender).
 * 2. Fits everything first: within the budget, with every must-have. The
 *    rest come after, fewest misses first (being over the budget is one
 *    miss), then the smallest overrun.
 * 3. Then the score: price (cheapest ÷ rent), features (how many of the
 *    form's 20 it has ÷ the most any compared place has) and distance
 *    (nearest ÷ distance, only with a place set), weighted by
 *    PRIORITY_WEIGHTS. House rules only count as must-haves.
 * 4. Ties: the lower rent, then more rooms left, then the order picked.
 *
 * The reasons come from the same numbers as the table, so they always
 * match it.
 */
export function rankComparedListings(
  listings: readonly ListingPreview[],
  preferences: BestMatchPreferences,
): BestMatchResult {
  const facts = listings.map((listing) =>
    listingFacts(listing, preferences.center),
  );
  const weights = scoreWeights(
    preferences.priority,
    preferences.center !== null,
  );

  const cheapest = Math.min(...listings.map((listing) => listing.monthly_rent));
  const mostFeatures = Math.max(0, ...facts.map((fact) => fact.features.size));
  const knownDistances = facts
    .map((fact) => fact.distanceKm)
    .filter((km): km is number => km !== null);
  const nearest =
    knownDistances.length > 0 ? Math.min(...knownDistances) : null;

  const scored: ScoredPlace[] = listings.map((listing, pickedOrder) => {
    const fact = facts[pickedOrder];

    const ruledOut: RuledOutReason | null = genderRulesOut(
      listing.allowed_gender,
      preferences.renterGender,
    )
      ? "gender"
      : hasNoRoomsLeft(listing)
        ? "full"
        : null;

    const over = overBudgetBy(listing.monthly_rent, preferences.maxRent);
    const misses: CompareMiss[] = [
      ...(over > 0 ? [{ kind: "budget" as const, overBy: over }] : []),
      ...preferences.features
        .filter((feature) => !fact.features.has(feature))
        .map((feature) => ({ kind: "feature" as const, feature })),
      ...preferences.rules
        .filter((rule) => !fact.rules.has(rule))
        .map((rule) => ({ kind: "rule" as const, rule })),
    ];

    const parts: ScoreWeights = {
      price:
        listing.monthly_rent > 0
          ? Math.min(1, cheapest / listing.monthly_rent)
          : 1,
      features: mostFeatures > 0 ? fact.features.size / mostFeatures : 0,
      distance:
        preferences.center && fact.distanceKm !== null && nearest !== null
          ? Math.max(nearest, NEAR_ENOUGH_KM) /
            Math.max(fact.distanceKm, NEAR_ENOUGH_KM)
          : 0,
    };

    return {
      listing,
      pickedOrder,
      ruledOut,
      misses,
      fitsEverything: misses.length === 0,
      overBudgetBy: over,
      parts,
      score:
        weights.price * parts.price +
        weights.features * parts.features +
        weights.distance * parts.distance,
      featureCount: fact.features.size,
      distanceKm: fact.distanceKm,
    };
  });

  const sorted = [...scored].sort(compareScoredPlaces);
  const best = sorted[0] && sorted[0].ruledOut === null ? sorted[0] : null;
  const reasons = best ? bestMatchReasons(best, scored, preferences) : [];

  const hasRequirements =
    preferences.maxRent !== undefined ||
    preferences.features.length > 0 ||
    preferences.rules.length > 0;
  const noneFitsEverything =
    best !== null &&
    hasRequirements &&
    !scored.some((place) => place.ruledOut === null && place.fitsEverything);

  const ranked: RankedPlace[] = sorted.map((place, index) => {
    let mainReason: string;
    if (place === best) {
      mainReason = reasons[0];
    } else if (place.ruledOut !== null) {
      mainReason = ruledOutText({
        listing: place.listing,
        ruledOut: place.ruledOut,
      });
    } else if (!place.fitsEverything) {
      mainReason = missSummary(place.misses);
    } else {
      mainReason = behindBestText(
        place,
        // A place that fits everything ranks below a pick that does too.
        best ?? place,
        weights,
        preferences.center?.label ?? null,
      );
    }
    return { ...place, rank: index + 1, mainReason };
  });

  return {
    ranked,
    best: best ? ranked[0] : null,
    reasons,
    noneFitsEverything,
  };
}
