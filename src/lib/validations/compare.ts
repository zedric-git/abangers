import { z } from "zod";
import {
  listingFilterParamsSchema,
  listingFilterSearchParams,
} from "@/lib/validations/listing-filters";

/**
 * The compare page's URL (S3-15, #332): which saved places to compare, and
 * what matters to the renter. Nothing is saved anywhere: it all stays in
 * the URL, so a reload or the Back button opens the same comparison.
 */

/** The compare page's address, under Favorites (the sidebar keeps Favorites lit). */
export const COMPARE_PAGE_PATH = "/dashboard/renter/favorites/compare";

/** The compare page takes 2 to 4 places. */
export const MIN_COMPARED_PLACES = 2;
export const MAX_COMPARED_PLACES = 4;

/**
 * "What matters most": how the best match (#336) weighs price, features
 * and distance. Distance needs a place to measure from.
 */
export const COMPARE_PRIORITIES = [
  "balanced",
  "price",
  "distance",
  "features",
] as const;

export type ComparePriority = (typeof COMPARE_PRIORITIES)[number];

export const DEFAULT_COMPARE_PRIORITY: ComparePriority = "balanced";

const uuidSchema = z.uuid();

// The ids from the URL ("a,b,c", or ["a", "b"] when `ids` is repeated):
// the ones that are UUIDs, each once, in the order given. Anything else (a
// cut-off id, a word) can't be a listing, so it's left out. Postgres sends
// UUIDs in lowercase, so they're compared in lowercase.
function toIdList(value: unknown): string[] {
  const items = Array.isArray(value)
    ? value.flatMap((item) => (typeof item === "string" ? item.split(",") : []))
    : typeof value === "string"
      ? value.split(",")
      : [];

  const ids: string[] = [];
  for (const item of items) {
    const id = item.trim().toLowerCase();
    if (uuidSchema.safeParse(id).success && !ids.includes(id)) {
      ids.push(id);
    }
  }
  return ids;
}

/**
 * The compare page's query parameters:
 * - `ids`: the places to compare, 2 to 4 different listing ids, in the
 *   order the renter picked them. Ids that aren't UUIDs and repeats are
 *   left out first; a list that still isn't 2 to 4 ids is dropped whole,
 *   and the page sends the renter back to Favorites.
 * - `priority`: what matters most (COMPARE_PRIORITIES), Balanced when
 *   it's missing or anything else.
 * - `max_rent`, `features`, `rules`, `lat`, `lng` and `near`: the budget,
 *   the must-haves and the place, taken from Find a Place's own schema, so
 *   they follow its rules ("WiFi" is Wi-Fi Included, a rent of "abc" or 0
 *   is no budget) instead of a copy of them (AGENTS.md rule 2).
 *
 * Every field drops a bad value (`.catch`) rather than failing the whole
 * URL, like Find a Place's filters.
 */
export const compareParamsSchema = listingFilterParamsSchema
  .pick({
    max_rent: true,
    features: true,
    rules: true,
    lat: true,
    lng: true,
    near: true,
  })
  .extend({
    ids: z
      .preprocess(
        toIdList,
        z.array(z.uuid()).min(MIN_COMPARED_PLACES).max(MAX_COMPARED_PLACES),
      )
      .optional()
      .catch(undefined),
    priority: z.enum(COMPARE_PRIORITIES).catch(DEFAULT_COMPARE_PRIORITY),
  });

export interface CompareParams {
  /**
   * The places to compare, in the order picked: 2 to 4 ids, or an empty
   * list when the URL has no usable list.
   */
  ids: string[];
  priority: ComparePriority;
  /** The renter's budget: the most they'd pay a month. */
  max_rent?: number;
  /** Must-have features: the listing form's options. */
  features: string[];
  /** Must-have house rules: the five standard rules. */
  rules: string[];
  /** The place to measure distances from (S2-10's point): always both, or neither. */
  lat?: number;
  lng?: number;
  /** The looked-up place's name. */
  near?: string;
}

/** Next's `searchParams`: a key repeated in the URL comes as a list. */
export type RawSearchParams = Record<string, string | string[] | undefined>;

/**
 * Reads the compare page's URL into CompareParams, with safe defaults.
 * It never throws: a bad value is left out.
 */
export function parseCompareParams(raw: RawSearchParams): CompareParams {
  const first = (key: string): string | undefined => {
    const value = raw[key];
    return Array.isArray(value) ? value[0] : value;
  };

  const parsed = compareParamsSchema.parse({
    ids: raw.ids,
    priority: first("priority"),
    max_rent: first("max_rent"),
    features: raw.features,
    rules: raw.rules,
    lat: first("lat"),
    lng: first("lng"),
    near: first("near"),
  });

  // Half a point (or one with a broken number) is no point at all: drop
  // it, and the place name with it, as Find a Place does.
  const { lat, lng, near } = parsed;
  const point =
    lat !== undefined && lng !== undefined ? { lat, lng, near } : {};

  // Distance can't matter most without a place to measure from.
  const priority =
    parsed.priority === "distance" && lat === undefined
      ? DEFAULT_COMPARE_PRIORITY
      : parsed.priority;

  return {
    ids: parsed.ids ?? [],
    priority,
    max_rent: parsed.max_rent,
    features: parsed.features ?? [],
    rules: parsed.rules ?? [],
    ...point,
  };
}

/**
 * The same as parseCompareParams, for the URL as the browser has it
 * (`useSearchParams()`, `location.search`): a key repeated in the URL is
 * read as a list, the way Next hands it to the page.
 */
export function parseCompareSearchParams(
  search: Pick<URLSearchParams, "keys" | "getAll">,
): CompareParams {
  const raw: RawSearchParams = {};
  for (const key of new Set(search.keys())) {
    const values = search.getAll(key);
    raw[key] = values.length > 1 ? values : values[0];
  }
  return parseCompareParams(raw);
}

/**
 * Reads a typed budget the way the URL's `max_rent` is read: "4500" is
 * 4500, and empty, zero, negative or not a number is no budget.
 */
export function parseBudget(value: string): number | undefined {
  return compareParamsSchema.shape.max_rent.parse(value);
}

/**
 * The other way round: the compare page's URL query for these parameters.
 * parseCompareParams reads back what this writes. The budget, must-haves
 * and place are written by Find a Place's own listingFilterSearchParams;
 * Balanced, the default, is left out.
 */
export function compareSearchParams(
  params: Partial<Omit<CompareParams, "ids">> & { ids: readonly string[] },
): URLSearchParams {
  const search = new URLSearchParams();
  search.set("ids", params.ids.join(","));

  listingFilterSearchParams({
    max_rent: params.max_rent,
    features: params.features,
    rules: params.rules,
    lat: params.lat,
    lng: params.lng,
    near: params.near,
  }).forEach((value, key) => search.set(key, value));

  if (params.priority && params.priority !== DEFAULT_COMPARE_PRIORITY) {
    search.set("priority", params.priority);
  }
  return search;
}

/** The compare page's address for these parameters. */
export function comparePagePath(
  params: Partial<Omit<CompareParams, "ids">> & { ids: readonly string[] },
): string {
  return `${COMPARE_PAGE_PATH}?${compareSearchParams(params).toString()}`;
}
