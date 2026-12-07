import type { Metadata } from "next";
import type { Listing } from "@/types/listing";
import { parseOccupancyType } from "@/lib/validations/listing";

/**
 * What Messenger, Facebook and the browser tab show for a listing's link,
 * /listings/<id> (#333): its title, rent, room type, city, free rooms and
 * cover photo. `generateMetadata` in src/app/listings/[id]/page.tsx turns a
 * listing into this, so a shared link shows the place before anyone opens it.
 *
 * Facebook's crawler has no account, so it only ever sees what a guest
 * sees: every column used here is in PUBLIC_LISTING_COLUMNS.
 */

/** The columns the preview needs, all of them readable by guests. */
export type ListingForLinkPreview = Pick<
  Listing,
  | "title"
  | "monthly_rent"
  | "occupancy_type"
  | "city"
  | "available_rooms"
  | "total_rooms"
  | "cover_image"
  | "images"
>;

/** What the browser tab says when there's no listing to describe. */
export const LISTING_PAGE_FALLBACK_TITLE = "Listing | Abangers";

/** "₱4,500", the way the rest of the app writes rent. */
function formatRent(rent: number): string {
  return `₱${Number(rent).toLocaleString("en-PH")}`;
}

/** "Cozy Room near USC · ₱4,500/month | Abangers" */
export function listingLinkTitle(listing: ListingForLinkPreview): string {
  return `${listing.title} · ${formatRent(listing.monthly_rent)}/month | Abangers`;
}

/**
 * "Bedspace in Cebu City · 2 of 5 rooms free". Without a city, the room
 * type stands alone; without a total, only the free rooms are counted.
 */
export function listingLinkDescription(listing: ListingForLinkPreview): string {
  const roomType = parseOccupancyType(listing.occupancy_type) ?? "Room";
  const place = listing.city ? `${roomType} in ${listing.city}` : roomType;

  const free = listing.available_rooms;
  const total = listing.total_rooms;
  const rooms =
    total === null
      ? `${free} ${free === 1 ? "room" : "rooms"} free`
      : `${free} of ${total} ${total === 1 ? "room" : "rooms"} free`;

  return `${place} · ${rooms}`;
}

/**
 * The page's metadata: the title and description above, for the tab and
 * for Open Graph (what Messenger and Facebook read), with the cover photo
 * as the image. The photo is a public URL (the listing-photos bucket is
 * public, 0013), so the crawler can download it.
 */
export function listingLinkPreview(listing: ListingForLinkPreview): Metadata {
  const title = listingLinkTitle(listing);
  const description = listingLinkDescription(listing);
  const photo = listing.cover_image || listing.images?.[0] || null;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: "Abangers",
      type: "website",
      ...(photo ? { images: [{ url: photo, alt: listing.title }] } : {}),
    },
  };
}
