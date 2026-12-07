import { describe, expect, it } from "vitest";
import {
  chooseShareMethod,
  facebookShareUrl,
  isShareableListing,
  listingShareText,
  listingShareUrl,
  type ShareableListing,
} from "./share-listing";

const listing: ShareableListing = {
  id: "a1b2c3d4-0000-4000-8000-000000000001",
  title: "Cozy Room near USC",
  monthly_rent: 4500,
  city: "Cebu City",
  visibility: "published",
};

describe("the shared link (#334)", () => {
  it("is the listing's public page", () => {
    expect(listingShareUrl("https://abangers.app", listing.id)).toBe(
      "https://abangers.app/listings/a1b2c3d4-0000-4000-8000-000000000001",
    );
  });

  it("is never a dashboard link, wherever the button is", () => {
    const url = listingShareUrl("http://localhost:3000", listing.id);
    expect(url).not.toContain("/dashboard");
    expect(new URL(url).pathname).toBe(`/listings/${listing.id}`);
  });

  it("doesn't double the slash after the origin", () => {
    expect(listingShareUrl("https://abangers.app/", listing.id)).toBe(
      "https://abangers.app/listings/a1b2c3d4-0000-4000-8000-000000000001",
    );
  });
});

describe("the shared text", () => {
  it("has the title, the rent in pesos and the city", () => {
    expect(listingShareText(listing)).toBe(
      "Cozy Room near USC · ₱4,500/month in Cebu City, on Abangers",
    );
  });

  it("leaves the city out when there's none", () => {
    expect(listingShareText({ ...listing, city: null })).toBe(
      "Cozy Room near USC · ₱4,500/month, on Abangers",
    );
  });
});

describe("Share on Facebook", () => {
  it("opens Facebook's share dialog with the link encoded", () => {
    const url = "http://localhost:3000/listings/abc?x=1&y=2";
    expect(facebookShareUrl(url)).toBe(
      "https://www.facebook.com/sharer/sharer.php?u=http%3A%2F%2Flocalhost%3A3000%2Flistings%2Fabc%3Fx%3D1%26y%3D2",
    );
  });
});

describe("which listings can be shared", () => {
  it("shares published listings, and ones whose visibility wasn't loaded", () => {
    expect(isShareableListing(listing)).toBe(true);
    expect(isShareableListing({ ...listing, visibility: undefined })).toBe(
      true,
    );
  });

  it("doesn't share drafts or archived listings: their link only works for the owner", () => {
    expect(isShareableListing({ ...listing, visibility: "draft" })).toBe(false);
    expect(isShareableListing({ ...listing, visibility: "archived" })).toBe(
      false,
    );
  });
});

describe("how the button shares", () => {
  it("uses the phone's share sheet on a phone", () => {
    expect(
      chooseShareMethod({
        canNativeShare: true,
        isTouchScreen: true,
        canCopy: true,
      }),
    ).toBe("native");
    // An insecure page on a phone still has its share sheet... if the
    // browser offers it there at all.
    expect(
      chooseShareMethod({
        canNativeShare: true,
        isTouchScreen: true,
        canCopy: false,
      }),
    ).toBe("native");
  });

  it("uses the menu on a computer, even one with navigator.share", () => {
    expect(
      chooseShareMethod({
        canNativeShare: true,
        isTouchScreen: false,
        canCopy: true,
      }),
    ).toBe("menu");
    expect(
      chooseShareMethod({
        canNativeShare: false,
        isTouchScreen: false,
        canCopy: true,
      }),
    ).toBe("menu");
  });

  it("uses the menu on a phone without a share sheet", () => {
    expect(
      chooseShareMethod({
        canNativeShare: false,
        isTouchScreen: true,
        canCopy: true,
      }),
    ).toBe("menu");
  });

  it("shows the link to copy by hand when the page can't copy it", () => {
    expect(
      chooseShareMethod({
        canNativeShare: false,
        isTouchScreen: false,
        canCopy: false,
      }),
    ).toBe("manual");
    expect(
      chooseShareMethod({
        canNativeShare: true,
        isTouchScreen: false,
        canCopy: false,
      }),
    ).toBe("manual");
  });
});
