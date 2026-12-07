import { describe, expect, it } from "vitest";
import {
  countListingsByTab,
  filterLandlordListings,
  type FilterableListing,
} from "./filter-landlord-listings";

/** A listing with just the columns the toolbar looks at. */
function listing(
  title: string,
  overrides: Partial<FilterableListing> = {},
): FilterableListing {
  return {
    title,
    address: "123 Sanciangko St",
    city: "Cebu City",
    availability_status: "available",
    ...overrides,
  };
}

const available = listing("Room near USC", { inquiriesCount: 2 });
const almostFull = listing("Bedspace in Lahug", {
  address: "45 Gorordo Ave",
  availability_status: "almost_full",
  inquiriesCount: 0,
});
const occupied = listing("Studio by the IT Park", {
  address: "8 Salinas Dr",
  city: "Mandaue City",
  availability_status: "fully_occupied",
  inquiriesCount: 1,
});
const noCity = listing("Shared room", {
  address: "Talamban Rd",
  city: null,
});

const archivedListing = listing("Old Dorm in Banilad", {
  address: "Gov. Cuenco Ave",
  city: "Cebu City",
  visibility: "archived",
  availability_status: "available",
  inquiriesCount: 3,
});
const draftListing = listing("Upcoming Condo Unit", {
  address: "Maximo V. Patalinghug Jr. Ave",
  city: "Lapu-Lapu City",
  visibility: "draft",
  availability_status: "available",
  inquiriesCount: 1,
});

const listings = [
  available,
  almostFull,
  occupied,
  noCity,
  archivedListing,
  draftListing,
];

function titles(found: FilterableListing[]): string[] {
  return found.map((item) => item.title);
}

describe("filterLandlordListings: tabs", () => {
  it("All shows every listing, in order", () => {
    expect(
      filterLandlordListings(listings, { tab: "all", search: "" }),
    ).toEqual(listings);
  });

  it("Active shows Available and Almost Full listings", () => {
    expect(
      titles(filterLandlordListings(listings, { tab: "active", search: "" })),
    ).toEqual(["Room near USC", "Bedspace in Lahug", "Shared room"]);
  });

  it("Occupied shows Fully Occupied listings", () => {
    expect(
      titles(filterLandlordListings(listings, { tab: "occupied", search: "" })),
    ).toEqual(["Studio by the IT Park"]);
  });

  it("puts a status the database can't hold under Active, like Available", () => {
    const old = listing("Old row", { availability_status: "unavailable" });
    expect(
      filterLandlordListings([old], { tab: "active", search: "" }),
    ).toEqual([old]);
    expect(
      filterLandlordListings([old], { tab: "occupied", search: "" }),
    ).toEqual([]);
  });

  it("Archived shows only archived listings", () => {
    expect(
      titles(filterLandlordListings(listings, { tab: "archived", search: "" })),
    ).toEqual(["Old Dorm in Banilad"]);
  });

  it("Drafts shows only draft listings", () => {
    expect(
      titles(filterLandlordListings(listings, { tab: "draft", search: "" })),
    ).toEqual(["Upcoming Condo Unit"]);
  });

  it("Active and Occupied exclude archived and draft listings even if availability is available", () => {
    const activeTitles = titles(
      filterLandlordListings(listings, { tab: "active", search: "" }),
    );
    expect(activeTitles).not.toContain("Old Dorm in Banilad");
    expect(activeTitles).not.toContain("Upcoming Condo Unit");
  });

  it("With Inquiries shows only published listings where inquiriesCount > 0 (#282)", () => {
    expect(
      titles(
        filterLandlordListings(listings, { tab: "with_inquiries", search: "" }),
      ),
    ).toEqual(["Room near USC", "Studio by the IT Park"]);
  });
});

describe("filterLandlordListings: search", () => {
  it("matches the title", () => {
    expect(
      titles(filterLandlordListings(listings, { tab: "all", search: "lahug" })),
    ).toEqual(["Bedspace in Lahug"]);
  });

  it("matches the address", () => {
    expect(
      titles(
        filterLandlordListings(listings, { tab: "all", search: "Salinas" }),
      ),
    ).toEqual(["Studio by the IT Park"]);
  });

  it("matches the city", () => {
    expect(
      titles(
        filterLandlordListings(listings, { tab: "all", search: "mandaue" }),
      ),
    ).toEqual(["Studio by the IT Park"]);
  });

  it("ignores case and spaces at either end", () => {
    expect(
      titles(
        filterLandlordListings(listings, {
          tab: "all",
          search: "  sAnCiAnGkO  ",
        }),
      ),
    ).toEqual(["Room near USC"]);
  });

  it("matches when city is null", () => {
    expect(
      titles(
        filterLandlordListings(listings, { tab: "all", search: "Talamban" }),
      ),
    ).toEqual(["Shared room"]);
  });

  it("an empty search matches every listing", () => {
    expect(
      filterLandlordListings(listings, { tab: "all", search: "   " }),
    ).toEqual(listings);
  });

  it("finds nothing when nothing matches", () => {
    expect(
      filterLandlordListings(listings, { tab: "all", search: "Davao" }),
    ).toEqual([]);
  });
});

describe("filterLandlordListings: tab and search together", () => {
  it("only shows listings on the tab that also match the search", () => {
    // Two listings are in Cebu City, both Active; the Occupied one is in
    // Mandaue, so Occupied + "cebu" finds nothing.
    expect(
      filterLandlordListings(listings, { tab: "occupied", search: "cebu" }),
    ).toEqual([]);
    expect(
      titles(
        filterLandlordListings(listings, { tab: "active", search: "cebu" }),
      ),
    ).toEqual(["Room near USC", "Bedspace in Lahug"]);
  });
});

describe("countListingsByTab", () => {
  it("counts every tab, whatever the search", () => {
    expect(countListingsByTab(listings)).toEqual({
      all: 6,
      active: 3,
      with_inquiries: 2,
      occupied: 1,
      archived: 1,
      draft: 1,
    });
  });

  it("is all zeros with no listings", () => {
    expect(countListingsByTab([])).toEqual({
      all: 0,
      active: 0,
      with_inquiries: 0,
      occupied: 0,
      archived: 0,
      draft: 0,
    });
  });
});
