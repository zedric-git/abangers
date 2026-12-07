import { describe, expect, it } from "vitest";
import type { Listing } from "@/types/listing";
import {
  availabilityStatusSchema,
  draftListingSchema,
  listingRowToFormValues,
  listingSchema,
  listingVisibilitySchema,
  parseAvailabilityStatus,
  type ListingInput,
  type ListingRowForView,
} from "./listing";

// A row with every optional column empty, as Supabase returns it.
const sparseRow: Listing = {
  id: "a1b2c3d4-0000-4000-8000-000000000001",
  landlord_id: "00000000-0000-0000-0000-000000000001",
  title: "Room near USC",
  address: "123 Sanciangko St",
  monthly_rent: 3500,
  available_rooms: 2,
  amenities: ["WiFi"],
  contact_info: "0917 000 0000",
  availability_status: "available",
  visibility: "published",
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z",
  city: null,
  total_rooms: null,
  property_type: null,
  occupancy_type: null,
  allowed_gender: null,
  utilities: null,
  room_features: null,
  bathroom_features: null,
  kitchen_features: null,
  laundry_features: null,
  safety_features: null,
  description: null,
  house_rules: null,
  images: null,
  cover_image: null,
  latitude: null,
  longitude: null,
};

// A listing that passes every rule, as the form sends it.
const validListing: ListingInput = {
  title: "Room near USC",
  address: "123 Sanciangko St",
  city: "Cebu City",
  monthly_rent: 3500,
  total_rooms: 4,
  available_rooms: 2,
  property_type: "Boarding House",
  occupancy_type: "Bedspace",
  allowed_gender: "Any / Co-ed",
  amenities: [],
  utilities: [],
  room_features: [],
  bathroom_features: [],
  kitchen_features: [],
  laundry_features: [],
  safety_features: [],
  images: ["https://example.com/photo.jpg"],
  cover_image: "https://example.com/photo.jpg",
  latitude: 10.3,
  longitude: 123.9,
  contact_info: "0917 000 0000",
  availability_status: "available",
};

describe("listingSchema room counts", () => {
  it("refuses more available rooms than total rooms, on available_rooms", () => {
    const result = listingSchema.safeParse({
      ...validListing,
      total_rooms: 2,
      available_rooms: 5,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toHaveLength(1);
    expect(result.error?.issues[0].path).toEqual(["available_rooms"]);
    expect(result.error?.issues[0].message).toBe(
      "Available rooms can't be more than total rooms",
    );
  });

  it.each([
    ["fewer", 1],
    ["equal", 4],
    ["0", 0],
  ])("accepts %s available rooms out of 4", (_label, available) => {
    const result = listingSchema.safeParse({
      ...validListing,
      total_rooms: 4,
      available_rooms: available,
    });
    expect(result.success).toBe(true);
  });

  it("compares the numbers the form sends as text", () => {
    const result = listingSchema.safeParse({
      ...validListing,
      total_rooms: "2",
      available_rooms: "10",
    });
    expect(result.error?.issues[0].path).toEqual(["available_rooms"]);
  });

  it("still reports the rooms while another field is invalid", () => {
    // No map pin yet: without the refine's `when`, Zod would skip the
    // rooms check until the pin is set.
    const result = listingSchema.safeParse({
      ...validListing,
      latitude: undefined,
      total_rooms: 2,
      available_rooms: 5,
    });
    const paths = result.error?.issues.map((issue) => issue.path[0]);
    expect(paths).toContain("latitude");
    expect(paths).toContain("available_rooms");
  });

  it("returns an error instead of throwing when the input isn't a listing", () => {
    // A server action can be called with anything.
    expect(listingSchema.safeParse(undefined).success).toBe(false);
  });
});

describe("availabilityStatusSchema", () => {
  it("accepts only the three statuses the database allows", () => {
    expect(availabilityStatusSchema.options).toEqual([
      "available",
      "almost_full",
      "fully_occupied",
    ]);
    expect(availabilityStatusSchema.safeParse("unavailable").success).toBe(
      false,
    );
  });
});

describe("parseAvailabilityStatus", () => {
  it("keeps the three allowed values", () => {
    expect(parseAvailabilityStatus("almost_full")).toBe("almost_full");
    expect(parseAvailabilityStatus("fully_occupied")).toBe("fully_occupied");
  });

  it("falls back to available for anything else", () => {
    expect(parseAvailabilityStatus("sold_out")).toBe("available");
    expect(parseAvailabilityStatus(null)).toBe("available");
  });
});

describe("listingRowToFormValues", () => {
  it("turns null columns into undefined or empty arrays, never null", () => {
    const values = listingRowToFormValues(sparseRow);
    expect(Object.values(values)).not.toContain(null);
    expect(values.city).toBeUndefined();
    expect(values.images).toEqual([]);
    expect(values.utilities).toEqual([]);
  });

  it("passes real values through unchanged", () => {
    const values = listingRowToFormValues({
      ...sparseRow,
      city: "Cebu City",
      latitude: 10.3,
      longitude: 123.9,
    });
    expect(values.monthly_rent).toBe(3500);
    expect(values.city).toBe("Cebu City");
    expect(values.latitude).toBe(10.3);
    expect(values.amenities).toEqual(["WiFi"]);
  });

  it("keeps 0 available rooms", () => {
    // `0 || 1` on the edit page turned a full listing into 1 free room.
    const values = listingRowToFormValues({
      ...sparseRow,
      total_rooms: 3,
      available_rooms: 0,
      availability_status: "fully_occupied",
    });
    expect(values.available_rooms).toBe(0);
    expect(values.availability_status).toBe("fully_occupied");
  });

  it("takes a guest's row, which has no contact info (#333)", () => {
    // Guests can read only the public columns (#338): the row has no
    // contact_info, landlord_id or updated_at.
    const hiddenFromGuests = ["contact_info", "landlord_id", "updated_at"];
    const guestRow = Object.fromEntries(
      Object.entries(sparseRow).filter(
        ([column]) => !hiddenFromGuests.includes(column),
      ),
    ) as ListingRowForView;
    expect(guestRow).not.toHaveProperty("contact_info");

    const values = listingRowToFormValues(guestRow);
    expect(values.contact_info).toBeUndefined();
    expect(values.title).toBe("Room near USC");
    expect(values.monthly_rent).toBe(3500);
  });
});

describe("draftListingSchema (#251)", () => {
  const minimalDraft = {
    title: "Draft Unit near CIT",
    monthly_rent: 4000,
    address: "N. Bacalso Ave, Cebu City",
    contact_info: "0917 123 4567",
  };

  it("accepts a minimal draft with only the baseline required fields", () => {
    const result = draftListingSchema.safeParse(minimalDraft);
    expect(result.success).toBe(true);
  });

  it("fails if title is missing or shorter than 3 characters", () => {
    expect(
      draftListingSchema.safeParse({ ...minimalDraft, title: "ab" }).success,
    ).toBe(false);
    expect(
      draftListingSchema.safeParse({ ...minimalDraft, title: "" }).success,
    ).toBe(false);
  });

  it("fails if monthly_rent is 0 or negative", () => {
    expect(
      draftListingSchema.safeParse({ ...minimalDraft, monthly_rent: 0 })
        .success,
    ).toBe(false);
    expect(
      draftListingSchema.safeParse({ ...minimalDraft, monthly_rent: -500 })
        .success,
    ).toBe(false);
  });

  it("fails if address is missing or shorter than 5 characters", () => {
    expect(
      draftListingSchema.safeParse({ ...minimalDraft, address: "Cebu" })
        .success,
    ).toBe(false);
  });

  it("fails if contact_info is missing", () => {
    expect(
      draftListingSchema.safeParse({ ...minimalDraft, contact_info: "" })
        .success,
    ).toBe(false);
  });

  it("does not require photos, cover photo, or coordinates for drafts", () => {
    const result = draftListingSchema.safeParse({
      ...minimalDraft,
      images: [],
      cover_image: undefined,
      latitude: undefined,
      longitude: undefined,
    });
    expect(result.success).toBe(true);
  });

  it("accepts empty form strings for optional draft fields and still validates non-empty values", () => {
    const emptyFormResult = draftListingSchema.safeParse({
      ...minimalDraft,
      city: "",
      total_rooms: "",
      available_rooms: "",
      cover_image: "",
      images: [],
      latitude: undefined,
      longitude: undefined,
    });
    expect(emptyFormResult.success).toBe(true);
    if (emptyFormResult.success) {
      expect(emptyFormResult.data.city).toBeUndefined();
      expect(emptyFormResult.data.total_rooms).toBeUndefined();
      expect(emptyFormResult.data.available_rooms).toBeUndefined();
      expect(emptyFormResult.data.cover_image).toBeUndefined();
    }

    expect(
      draftListingSchema.safeParse({ ...minimalDraft, city: "A" }).success,
    ).toBe(false);
    expect(
      draftListingSchema.safeParse({ ...minimalDraft, total_rooms: 0 }).success,
    ).toBe(false);
  });

  it("enforces room counts when both are provided in a draft", () => {
    const invalidRooms = draftListingSchema.safeParse({
      ...minimalDraft,
      total_rooms: 2,
      available_rooms: 5,
    });
    expect(invalidRooms.success).toBe(false);
    expect(invalidRooms.error?.issues[0].path).toEqual(["available_rooms"]);

    const validRooms = draftListingSchema.safeParse({
      ...minimalDraft,
      total_rooms: 5,
      available_rooms: 2,
    });
    expect(validRooms.success).toBe(true);
  });
});

describe("listingVisibilitySchema (#275, #276)", () => {
  it("accepts only published, draft, and archived", () => {
    expect(listingVisibilitySchema.safeParse("published").success).toBe(true);
    expect(listingVisibilitySchema.safeParse("draft").success).toBe(true);
    expect(listingVisibilitySchema.safeParse("archived").success).toBe(true);
    expect(listingVisibilitySchema.safeParse("hidden").success).toBe(false);
  });
});
