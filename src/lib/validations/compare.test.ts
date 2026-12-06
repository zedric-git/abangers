import { describe, expect, it } from "vitest";
import {
  COMPARE_PAGE_PATH,
  comparePagePath,
  compareSearchParams,
  parseBudget,
  parseCompareParams,
  parseCompareSearchParams,
  type RawSearchParams,
} from "./compare";

// Seed listing ids (supabase/seed.sql): real version-4 UUIDs.
const A = "a1b2c3d4-0000-4000-8000-000000000001";
const B = "a1b2c3d4-0000-4000-8000-000000000002";
const C = "a1b2c3d4-0000-4000-8000-000000000004";
const D = "a1b2c3d4-0000-4000-8000-000000000005";
const E = "a1b2c3d4-0000-4000-8000-000000000006";

// A query string as Next's page gets it: one value per key.
function rawFrom(search: URLSearchParams): RawSearchParams {
  return Object.fromEntries(search.entries());
}

describe("parseCompareParams: ids (S3-15.1, #335)", () => {
  it("keeps 2 to 4 ids in the order given", () => {
    expect(parseCompareParams({ ids: `${A},${B}` }).ids).toEqual([A, B]);
    expect(parseCompareParams({ ids: `${D},${A},${C},${B}` }).ids).toEqual([
      D,
      A,
      C,
      B,
    ]);
  });

  it("drops the list with 1 id, or none", () => {
    expect(parseCompareParams({ ids: A }).ids).toEqual([]);
    expect(parseCompareParams({}).ids).toEqual([]);
    expect(parseCompareParams({ ids: "" }).ids).toEqual([]);
  });

  it("drops the list with 5 ids: the page takes at most 4", () => {
    expect(parseCompareParams({ ids: [A, B, C, D, E].join(",") }).ids).toEqual(
      [],
    );
  });

  it("counts a repeated id once", () => {
    expect(parseCompareParams({ ids: `${A},${B},${A}` }).ids).toEqual([A, B]);
    // Two of the same place isn't a comparison.
    expect(parseCompareParams({ ids: `${A},${A}` }).ids).toEqual([]);
    // The same id in capitals is the same id.
    expect(parseCompareParams({ ids: `${A},${A.toUpperCase()}` }).ids).toEqual(
      [],
    );
  });

  it("leaves out anything that isn't a UUID", () => {
    expect(
      parseCompareParams({ ids: `${A},not-a-listing,${B},${B.slice(0, 20)}` })
        .ids,
    ).toEqual([A, B]);
    // What's left has to be 2 to 4 ids.
    expect(parseCompareParams({ ids: `${A},12345` }).ids).toEqual([]);
  });

  it("reads `ids` repeated in the URL", () => {
    expect(parseCompareParams({ ids: [A, `${B},${C}`] }).ids).toEqual([
      A,
      B,
      C,
    ]);
  });

  it("trims spaces and lowercases the ids", () => {
    expect(
      parseCompareParams({ ids: ` ${A.toUpperCase()} , ${B} ` }).ids,
    ).toEqual([A, B]);
  });
});

describe("parseCompareParams: priority", () => {
  it("is Balanced when missing or not one of the four", () => {
    expect(parseCompareParams({ ids: `${A},${B}` }).priority).toBe("balanced");
    for (const bad of ["cheapest", "", "PRICE"]) {
      expect(
        parseCompareParams({ ids: `${A},${B}`, priority: bad }).priority,
      ).toBe("balanced");
    }
  });

  it("keeps price and features", () => {
    expect(parseCompareParams({ priority: "price" }).priority).toBe("price");
    expect(parseCompareParams({ priority: "features" }).priority).toBe(
      "features",
    );
  });

  it("keeps distance only with a place to measure from", () => {
    expect(parseCompareParams({ priority: "distance" }).priority).toBe(
      "balanced",
    );
    expect(
      parseCompareParams({
        priority: "distance",
        lat: "10.353",
        lng: "123.912",
      }).priority,
    ).toBe("distance");
  });
});

describe("parseCompareParams: budget, must-haves and place", () => {
  it("defaults to no budget, no must-haves and no place", () => {
    expect(parseCompareParams({ ids: `${A},${B}` })).toEqual({
      ids: [A, B],
      priority: "balanced",
      max_rent: undefined,
      features: [],
      rules: [],
    });
  });

  it("reads them with Find a Place's rules", () => {
    const params = parseCompareParams({
      ids: `${A},${B}`,
      max_rent: "4000",
      // "WiFi" is how the seed listings spell Wi-Fi Included; "Pool" is
      // nothing a landlord can tick.
      features: "WiFi,Air Conditioning,Pool",
      rules: "pets allowed,No Curfew,Karaoke",
      lat: "10.35300",
      lng: "123.91250",
      near: "  USC Talamban  ",
    });
    expect(params).toEqual({
      ids: [A, B],
      priority: "balanced",
      max_rent: 4000,
      features: ["Wi-Fi Included", "Air Conditioning"],
      rules: ["Pets Allowed", "No Curfew"],
      lat: 10.353,
      lng: 123.9125,
      near: "USC Talamban",
    });
  });

  it("drops a budget that isn't a positive number", () => {
    for (const bad of ["abc", "0", "-500", ""]) {
      expect(parseCompareParams({ max_rent: bad }).max_rent).toBeUndefined();
    }
  });

  it("drops half a point, and the place name with it", () => {
    const params = parseCompareParams({ lat: "10.353", near: "USC" });
    expect(params.lat).toBeUndefined();
    expect(params.lng).toBeUndefined();
    expect(params.near).toBeUndefined();
    // Off the map is no point either.
    expect(parseCompareParams({ lat: "95", lng: "123.9" }).lat).toBeUndefined();
  });
});

describe("parseCompareSearchParams", () => {
  it("reads the browser's URL like the page's searchParams", () => {
    const search = new URLSearchParams(
      `ids=${A},${B}&max_rent=3000&features=WiFi,CCTV&lat=10.353&lng=123.9125&near=USC&priority=price`,
    );
    expect(parseCompareSearchParams(search)).toEqual(
      parseCompareParams(rawFrom(search)),
    );
    expect(parseCompareSearchParams(search)).toMatchObject({
      ids: [A, B],
      max_rent: 3000,
      features: ["Wi-Fi Included", "CCTV"],
      priority: "price",
    });
  });

  it("reads a key repeated in the URL as a list, as Next does", () => {
    const search = new URLSearchParams(
      `ids=${A}&ids=${B}&features=CCTV&features=Water+Included`,
    );
    expect(parseCompareSearchParams(search)).toMatchObject({
      ids: [A, B],
      features: ["CCTV", "Water Included"],
    });
  });

  it("gives the defaults for an empty URL", () => {
    expect(parseCompareSearchParams(new URLSearchParams())).toEqual(
      parseCompareParams({}),
    );
  });
});

describe("parseBudget", () => {
  it("reads a typed budget like the URL's max_rent", () => {
    expect(parseBudget("4500")).toBe(4500);
    expect(parseBudget(" 3200 ")).toBe(3200);
    for (const bad of ["", "abc", "0", "-1"]) {
      expect(parseBudget(bad)).toBeUndefined();
    }
  });
});

describe("compareSearchParams", () => {
  it("writes only the ids for a plain comparison", () => {
    expect(compareSearchParams({ ids: [A, B] }).toString()).toBe(
      `ids=${A}%2C${B}`,
    );
  });

  it("leaves out Balanced, and writes the other priorities", () => {
    expect(
      compareSearchParams({ ids: [A, B], priority: "balanced" }).has(
        "priority",
      ),
    ).toBe(false);
    expect(
      compareSearchParams({ ids: [A, B], priority: "price" }).get("priority"),
    ).toBe("price");
  });

  it("is read back by parseCompareParams", () => {
    const params = {
      ids: [C, A, B],
      priority: "distance" as const,
      max_rent: 3500,
      features: ["Wi-Fi Included", "CCTV"],
      rules: ["Visitors Allowed"],
      lat: 10.353,
      lng: 123.9125,
      near: "USC Talamban",
    };
    expect(parseCompareParams(rawFrom(compareSearchParams(params)))).toEqual(
      params,
    );
  });

  it("leaves out the place name without a point", () => {
    const search = compareSearchParams({ ids: [A, B], near: "USC" });
    expect(search.has("near")).toBe(false);
  });
});

describe("comparePagePath", () => {
  it("is the compare page under Favorites, with the query", () => {
    expect(comparePagePath({ ids: [A, B] })).toBe(
      `${COMPARE_PAGE_PATH}?ids=${A}%2C${B}`,
    );
    expect(COMPARE_PAGE_PATH).toBe("/dashboard/renter/favorites/compare");
  });
});
