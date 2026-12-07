import { describe, expect, it } from "vitest";
import {
  listingLinkDescription,
  listingLinkPreview,
  listingLinkTitle,
  type ListingForLinkPreview,
} from "./listing-link-preview";

const listing: ListingForLinkPreview = {
  title: "Cozy Room near USC",
  monthly_rent: 4500,
  occupancy_type: "Bedspace",
  city: "Cebu City",
  available_rooms: 2,
  total_rooms: 5,
  cover_image: "https://example.supabase.co/storage/v1/object/public/cover.jpg",
  images: ["https://example.supabase.co/storage/v1/object/public/other.jpg"],
};

describe("a listing link's preview (#333)", () => {
  it("titles it with the rent in pesos", () => {
    expect(listingLinkTitle(listing)).toBe(
      "Cozy Room near USC · ₱4,500/month | Abangers",
    );
  });

  it("describes the room type, the city and the free rooms", () => {
    expect(listingLinkDescription(listing)).toBe(
      "Bedspace in Cebu City · 2 of 5 rooms free",
    );
  });

  it("leaves the city out when there's none", () => {
    expect(listingLinkDescription({ ...listing, city: null })).toBe(
      "Bedspace · 2 of 5 rooms free",
    );
  });

  it("says Room when the room type is missing or unknown", () => {
    expect(
      listingLinkDescription({ ...listing, occupancy_type: null }),
    ).toMatch(/^Room in Cebu City/);
    expect(
      listingLinkDescription({ ...listing, occupancy_type: "Penthouse" }),
    ).toMatch(/^Room in Cebu City/);
  });

  it("counts only the free rooms when there's no total", () => {
    expect(listingLinkDescription({ ...listing, total_rooms: null })).toBe(
      "Bedspace in Cebu City · 2 rooms free",
    );
    expect(
      listingLinkDescription({
        ...listing,
        total_rooms: null,
        available_rooms: 1,
      }),
    ).toBe("Bedspace in Cebu City · 1 room free");
  });

  it("still describes a fully occupied listing", () => {
    expect(
      listingLinkDescription({
        ...listing,
        available_rooms: 0,
        total_rooms: 1,
      }),
    ).toBe("Bedspace in Cebu City · 0 of 1 room free");
  });

  it("uses the cover photo as the image", () => {
    const preview = listingLinkPreview(listing);
    expect(preview.title).toBe(listingLinkTitle(listing));
    expect(preview.description).toBe(listingLinkDescription(listing));
    expect(preview.openGraph).toMatchObject({
      title: listingLinkTitle(listing),
      description: listingLinkDescription(listing),
      siteName: "Abangers",
      images: [{ url: listing.cover_image, alt: "Cozy Room near USC" }],
    });
  });

  it("falls back to the first photo, then to no image", () => {
    expect(
      listingLinkPreview({ ...listing, cover_image: null }).openGraph,
    ).toMatchObject({ images: [{ url: listing.images?.[0] }] });

    const noPhoto = listingLinkPreview({
      ...listing,
      cover_image: null,
      images: [],
    });
    expect(noPhoto.openGraph).not.toHaveProperty("images");
  });
});
