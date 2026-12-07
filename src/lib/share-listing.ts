import type { Listing } from "@/types/listing";

/**
 * What the Share button (ShareListingButton, S3-14.2, #334) shares, and
 * how, without any React, so it can be unit-tested (share-listing.test.ts).
 *
 * It always shares the listing's public page, `/listings/<id>`: guests can
 * open it (#333), and it sends renters on to their own dashboard's page.
 * Never a dashboard URL, which would send anyone else away.
 */

/** The listing columns the button needs. Every one of them is public. */
export type ShareableListing = Pick<
  Listing,
  "id" | "title" | "monthly_rent" | "city"
> &
  Partial<Pick<Listing, "visibility">>;

/**
 * Only published listings have a page others can open: a draft's or an
 * archived listing's link works only for its owner (#275). A listing
 * without a visibility (a query that didn't ask for it) counts as
 * published, like the database's default.
 */
export function isShareableListing(listing: ShareableListing): boolean {
  return (listing.visibility ?? "published") === "published";
}

/** The link to share: `<origin>/listings/<id>`. */
export function listingShareUrl(origin: string, listingId: string): string {
  return `${origin.replace(/\/+$/, "")}/listings/${listingId}`;
}

/** "Cozy Room near USC · ₱4,500/month in Cebu City, on Abangers" */
export function listingShareText(listing: ShareableListing): string {
  const rent = `₱${Number(listing.monthly_rent).toLocaleString("en-PH")}/month`;
  const where = listing.city ? ` in ${listing.city}` : "";
  return `${listing.title} · ${rent}${where}, on Abangers`;
}

/**
 * Facebook's share dialog for a link. It needs no Facebook app ID
 * (Messenger's own send dialog does, so on a computer people paste the
 * copied link into Messenger instead).
 */
export function facebookShareUrl(url: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
}

/**
 * How the button shares:
 * - "native": the phone's share sheet (Messenger, Facebook, SMS…).
 * - "menu": a menu with Copy link and Share on Facebook.
 * - "manual": the same menu, but with the link in a box to copy by hand,
 *   because the browser won't let the page copy it.
 */
export type ShareMethod = "native" | "menu" | "manual";

export interface ShareEnvironment {
  /** The browser has `navigator.share`. */
  canNativeShare: boolean;
  /** The main pointer is a finger (`(pointer: coarse)`): a phone or tablet. */
  isTouchScreen: boolean;
  /** The page may write to the clipboard: a secure page with `navigator.clipboard`. */
  canCopy: boolean;
}

/**
 * Phones get their share sheet. Computers get the menu even when they have
 * `navigator.share`: Chrome on Windows has it, but it opens Windows' share
 * panel, which isn't where people send links. Without the clipboard (e.g.
 * `http://<PC's IP>:3000` isn't a secure page, like the camera gotcha in
 * AGENTS.md), the menu shows the link to copy by hand.
 */
export function chooseShareMethod(env: ShareEnvironment): ShareMethod {
  if (env.canNativeShare && env.isTouchScreen) return "native";
  if (env.canCopy) return "menu";
  return "manual";
}
