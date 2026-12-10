"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  MapPin,
  Home,
  Check,
  Star,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
} from "lucide-react";
import { FEATURE_CATEGORIES } from "@/lib/listing-features";
import { ListingInput } from "@/lib/validations/listing";
import { listingStatusView } from "@/lib/listing-status-view";
import { ReadOnlyMap } from "@/components/map";
import { parseHouseRules } from "@/lib/house-rules";
import { Button } from "@/components/ui/button";

interface ListingDetailViewProps {
  // Partial: the form preview shows a listing before every field is filled
  // in, and saved rows can have empty optional columns.
  listing: Partial<ListingInput>;
  audience?: "landlord" | "renter";
  /**
   * Optional action slot (e.g. FavoriteButton on public detail page, S2-08 #96).
   */
  action?: React.ReactNode;
  /**
   * The Share button (ShareListingButton, #334), shown next to `action`.
   */
  shareButton?: React.ReactNode;
  /**
   * Shown in place of the landlord's contact details, e.g. a guest's
   * prompt to sign up (GuestContactPrompt, #333): guests can't read the
   * contact info (#338).
   */
  contactPrompt?: React.ReactNode;
  rentalActions?: React.ReactNode;
  renterLandlord?: { name: string; chatHref: string };
}

export default function ListingDetailView({
  listing,
  audience = "renter",
  action,
  shareButton,
  contactPrompt,
  rentalActions,
  renterLandlord,
}: ListingDetailViewProps) {
  const [selectedPhoto, setSelectedPhoto] = useState<string>(
    listing.cover_image || listing.images?.[0] || "",
  );

  const imagesList = [
    ...new Set(
      [listing.cover_image, ...(listing.images ?? [])].filter(
        (image): image is string => Boolean(image),
      ),
    ),
  ];
  const activeCover = listing.cover_image || imagesList[0] || "";
  const currentPhoto = selectedPhoto || activeCover;
  const currentIndex = Math.max(0, imagesList.indexOf(currentPhoto));
  const isCoverActive = currentPhoto === (listing.cover_image || imagesList[0]);

  const handlePrevPhoto = () => {
    if (imagesList.length <= 1) return;
    const nextIdx = (currentIndex - 1 + imagesList.length) % imagesList.length;
    setSelectedPhoto(imagesList[nextIdx]);
  };

  const handleNextPhoto = () => {
    if (imagesList.length <= 1) return;
    const nextIdx = (currentIndex + 1) % imagesList.length;
    setSelectedPhoto(imagesList[nextIdx]);
  };

  // Same label and colour as the landlord's listing cards (#232).
  const statusView = listingStatusView(listing.availability_status);

  const gallery = (
    <div className="min-w-0">
      {/* Featured Large Photo Display */}
      <div className="surface-depth group border-divider bg-subtle relative aspect-[1.87] max-h-[454px] w-full overflow-hidden rounded-xl border max-[639px]:aspect-[1.55]">
        {currentPhoto ? (
          <Image
            src={currentPhoto}
            alt={listing.title || "Listing photo"}
            fill
            className="object-cover transition-all duration-300"
            priority
            sizes="(max-width: 1200px) 100vw, 1200px"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center text-zinc-400 dark:text-zinc-600">
            <Home className="h-16 w-16" />
            <p className="mt-2 text-sm">No photo available</p>
          </div>
        )}

        {/* Status Badge Overlay */}
        <div className="absolute top-4 left-4 z-10 flex flex-wrap gap-2">
          {audience === "landlord" && isCoverActive && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-700/90 px-3.5 py-1.5 text-xs font-bold text-white shadow-lg backdrop-blur-md dark:bg-purple-600/90">
              <Star className="h-3.5 w-3.5 fill-current text-yellow-300" />
              Cover Photo
            </span>
          )}
        </div>

        {/* Left & Right Navigation Buttons */}
        {imagesList.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrevPhoto}
              aria-label="Previous photo"
              className="border-divider bg-surface text-accent-foreground hover:bg-subtle focus-visible:outline-primary absolute top-1/2 left-2.5 z-20 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-lg border shadow-[0_2px_8px_#23182d26] transition-colors focus-visible:outline-2 max-[639px]:left-1.5"
            >
              <ChevronLeft className="size-4" />
            </button>

            <button
              type="button"
              onClick={handleNextPhoto}
              aria-label="Next photo"
              className="border-divider bg-surface text-accent-foreground hover:bg-subtle focus-visible:outline-primary absolute top-1/2 right-2.5 z-20 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-lg border shadow-[0_2px_8px_#23182d26] transition-colors focus-visible:outline-2 max-[639px]:right-1.5"
            >
              <ChevronRight className="size-4" />
            </button>

            {/* Photo Counter Pill */}
            <div className="absolute right-2.5 bottom-2.5 z-10 rounded-[4px] bg-[#28203a] px-[7px] py-1 text-[0.79rem] leading-tight font-bold text-[#faf8f5] tabular-nums">
              {currentIndex + 1} / {imagesList.length}
            </div>
          </>
        )}
      </div>

      {/* Photo Thumbnails Strip */}
      {imagesList.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {imagesList.map((imgUrl, idx) => {
            const isSelected = (selectedPhoto || activeCover) === imgUrl;
            return (
              <button
                type="button"
                key={`${imgUrl}-${idx}`}
                aria-label={`Show photo ${idx + 1}`}
                aria-pressed={isSelected}
                onClick={() => setSelectedPhoto(imgUrl)}
                className={`h-[46px] w-16 shrink-0 cursor-pointer rounded-[6px] border p-0.5 transition-colors ${
                  isSelected
                    ? "border-ring bg-ring"
                    : "border-divider bg-surface hover:border-ring"
                }`}
              >
                <span className="relative block size-full overflow-hidden rounded-[3px]">
                  <Image
                    src={imgUrl}
                    alt=""
                    fill
                    className="object-cover"
                    sizes="64px"
                  />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
  const address = [listing.address, listing.city].filter(Boolean).join(", ");
  const rules = parseHouseRules(listing.house_rules);
  const features = FEATURE_CATEGORIES.flatMap(({ column, title }) => {
    const items = listing[column] ?? [];
    return items.length ? [{ column, title, items }] : [];
  });
  const rooms = listing.available_rooms ?? 0;
  const occupied =
    rooms === 0 || listing.availability_status === "fully_occupied";
  const renterRoomLabel =
    rooms === 1 ? "1 room left" : `${rooms} rooms available`;
  let availabilityBadge = statusView.badgeClassName;
  if (renterLandlord) {
    if (occupied) availabilityBadge = "bg-destructive/10 text-destructive";
    else if (rooms === 1)
      availabilityBadge =
        "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200";
    else
      availabilityBadge =
        "bg-lime-100 text-lime-950 dark:bg-lime-950 dark:text-lime-200";
  }
  const panel =
    "surface-depth border-divider bg-surface grid gap-2 rounded-xl border p-4";
  const title = (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold tracking-tight wrap-anywhere sm:text-3xl">
          {listing.title || "Untitled property listing"}
        </h1>
        {address && (
          <p className="text-muted-foreground flex items-start gap-1.5 text-sm">
            <MapPin
              className="text-accent-foreground mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            {address}
          </p>
        )}
      </div>
      {(shareButton || action) && (
        <div className="ml-auto flex flex-wrap items-start justify-end gap-2">
          {action}
          {shareButton}
        </div>
      )}
    </header>
  );
  const rentalFacts = (
    <div className="grid gap-3">
      <div
        className={
          renterLandlord
            ? "grid justify-items-start gap-2"
            : "flex flex-wrap items-center justify-between gap-2"
        }
      >
        <p className="text-muted-foreground text-sm">
          <strong
            className={`text-foreground font-bold tabular-nums ${renterLandlord ? "text-3xl" : "text-2xl"}`}
          >
            ₱{Number(listing.monthly_rent ?? 0).toLocaleString("en-PH")}
          </strong>{" "}
          / month
        </p>
        <span
          className={
            "rounded-sm px-2 py-1 text-xs font-semibold " + availabilityBadge
          }
        >
          {occupied
            ? "Fully occupied"
            : renterLandlord
              ? renterRoomLabel
              : statusView.label}
        </span>
      </div>
      <dl className="border-divider grid gap-1.5 border-t pt-3 text-sm">
        {renterLandlord && (
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Deposit</dt>
            <dd className="font-semibold">Ask landlord</dd>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <dt className="text-muted-foreground">Rooms available</dt>
          <dd className="font-semibold tabular-nums">
            {rooms}
            {listing.total_rooms != null ? " of " + listing.total_rooms : ""}
          </dd>
        </div>
      </dl>
    </div>
  );
  const propertyFacts = (
    <dl className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
      <div>
        <dt className="text-muted-foreground">Property</dt>
        <dd className="font-semibold">
          {listing.property_type || "Boarding house"}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Room type</dt>
        <dd className="font-semibold">
          {listing.occupancy_type || "Bedspace"}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Allowed gender</dt>
        <dd className="font-semibold">
          {listing.allowed_gender || "Any / Co-ed"}
        </dd>
      </div>
    </dl>
  );
  const location = (
    <section className={panel}>
      <h2 className="font-bold">Location</h2>
      {address && <p className="text-muted-foreground text-sm">{address}</p>}
      {listing.latitude != null && listing.longitude != null && (
        <div className="border-divider relative isolate overflow-hidden rounded-lg border">
          <ReadOnlyMap
            latitude={listing.latitude}
            longitude={listing.longitude}
            title={listing.title}
            address={listing.address}
          />
        </div>
      )}
    </section>
  );
  const amenities = (
    <section className={panel}>
      <h2 className="font-bold">Amenities</h2>
      {features.length ? (
        features.map(({ column, title, items }) => (
          <div key={column} className="grid gap-1.5">
            <h3 className="text-muted-foreground text-xs font-semibold">
              {title}
            </h3>
            <ul className="flex flex-wrap gap-1.5">
              {items.map((feature, index) => (
                <li
                  key={index}
                  className="bg-accent text-accent-foreground inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs"
                >
                  <Check className="size-3 shrink-0" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>
          </div>
        ))
      ) : (
        <p className="text-muted-foreground text-sm">No amenities listed.</p>
      )}
    </section>
  );
  const description = (
    <section className={panel}>
      <h2 className="font-bold">
        {contactPrompt ? "Description" : "About this place"}
      </h2>
      <p className="text-muted-foreground text-sm leading-relaxed wrap-anywhere whitespace-pre-line">
        {listing.description || "No description provided."}
      </p>
      {!contactPrompt && propertyFacts}
    </section>
  );
  const houseRules = (
    <section className={panel}>
      <h2 className="font-bold">House rules</h2>
      {rules.rules.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 text-sm">
          {rules.rules.map((rule) => (
            <li key={rule} className="bg-subtle rounded-sm px-2 py-1">
              {rule}
            </li>
          ))}
        </ul>
      )}
      {rules.notes && (
        <p className="text-muted-foreground text-sm wrap-anywhere whitespace-pre-line">
          {rules.notes}
        </p>
      )}
      {!rules.rules.length && !rules.notes && (
        <p className="text-muted-foreground text-sm">No house rules listed.</p>
      )}
    </section>
  );
  const landlordContact = (
    <div className="border-divider grid gap-2 border-t pt-3">
      <h2 className="font-bold">
        {renterLandlord ? "Landlord" : "Landlord contact"}
      </h2>
      {renterLandlord && (
        <p className="text-muted-foreground text-sm wrap-anywhere">
          {renterLandlord.name}
        </p>
      )}
      {(listing.contact_info || !renterLandlord) && (
        <p className="text-muted-foreground text-sm wrap-anywhere whitespace-pre-line">
          {listing.contact_info || "Contact info not provided"}
        </p>
      )}
      {renterLandlord && (
        <Button
          asChild
          variant="outline"
          className="btn-surface-depth border-divider bg-surface h-11 rounded-lg font-semibold"
        >
          <Link href={renterLandlord.chatHref}>
            <MessageSquare aria-hidden="true" /> Chat landlord
          </Link>
        </Button>
      )}
    </div>
  );

  if (contactPrompt) {
    const guestTags = [
      listing.property_type || "Boarding House",
      listing.allowed_gender || "Any / Co-ed",
    ].filter(Boolean);
    const flatAmenities = features.flatMap(({ items }) => items);

    return (
      <div className="grid gap-4 max-[639px]:gap-3.5">
        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <ul
              aria-label="Rental details"
              className="mt-0.5 flex flex-wrap gap-[5px]"
            >
              {guestTags.map((tag) => (
                <li
                  key={tag}
                  className="border-divider bg-surface text-muted-foreground rounded-[5px] border px-[7px] py-0.5 text-xs font-semibold"
                >
                  {tag}
                </li>
              ))}
            </ul>
            {(shareButton || action) && (
              <div className="ml-auto flex flex-wrap items-start justify-end gap-2">
                {action}
                {shareButton}
              </div>
            )}
          </div>
          <h1 className="text-[2.15rem] leading-[1.12] font-[750] tracking-[-0.035em] wrap-anywhere max-[639px]:text-[1.65rem] max-[639px]:leading-[1.15]">
            {listing.title || "Untitled property listing"}
          </h1>
          {address && (
            <p className="text-muted-foreground flex items-start gap-1.5 text-sm text-pretty">
              <MapPin
                className="text-accent-foreground mt-0.5 size-[15px] shrink-0"
                aria-hidden="true"
              />
              <span>{address}</span>
            </p>
          )}
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.44fr)]">
          <div className="grid min-w-0 gap-4">
            {gallery}

            <section className="surface-depth border-divider bg-surface min-w-0 rounded-xl border p-4 sm:p-5">
              <h2 className="mb-1.5 text-lg font-[750] tracking-[-0.015em]">
                Description
              </h2>
              <p className="text-muted-foreground max-w-[70ch] text-sm leading-relaxed text-pretty wrap-anywhere whitespace-pre-line">
                {listing.description || "No description provided."}
              </p>
            </section>

            <section className="surface-depth border-divider bg-surface min-w-0 rounded-xl border p-4 sm:p-5">
              <h2 className="mb-2 text-lg font-[750] tracking-[-0.015em]">
                Amenities
              </h2>
              {flatAmenities.length > 0 ? (
                <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-x-3.5 gap-y-2">
                  {flatAmenities.map((feature, index) => (
                    <li
                      key={`${feature}-${index}`}
                      className="flex items-baseline gap-1.5 text-[0.9rem]"
                    >
                      <Check
                        className="text-accent-foreground size-[15px] shrink-0 self-center"
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">
                  No amenities listed.
                </p>
              )}
            </section>

            <section className="surface-depth border-divider bg-surface min-w-0 rounded-xl border p-4 sm:p-5">
              <h2 className="mb-2 text-lg font-[750] tracking-[-0.015em]">
                House rules
              </h2>
              {rules.rules.length > 0 && (
                <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-x-3.5 gap-y-2">
                  {rules.rules.map((rule) => (
                    <li
                      key={rule}
                      className="flex items-baseline gap-1.5 text-[0.9rem]"
                    >
                      <Check
                        className="text-accent-foreground size-[15px] shrink-0 self-center"
                        aria-hidden="true"
                      />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              )}
              {rules.notes && (
                <p className="text-muted-foreground mt-2 max-w-[70ch] text-sm text-pretty wrap-anywhere whitespace-pre-line">
                  {rules.notes}
                </p>
              )}
              {!rules.rules.length && !rules.notes && (
                <p className="text-muted-foreground text-sm">
                  No house rules listed.
                </p>
              )}
            </section>

            <section className="surface-depth border-divider bg-surface min-w-0 rounded-xl border p-4 sm:p-5">
              <h2 className="mb-1 text-lg font-[750] tracking-[-0.015em]">
                Location
              </h2>
              {address && (
                <p className="text-muted-foreground max-w-[70ch] text-sm text-pretty">
                  {address}
                </p>
              )}
              {listing.latitude != null && listing.longitude != null && (
                <div className="mt-3">
                  <ReadOnlyMap
                    latitude={listing.latitude}
                    longitude={listing.longitude}
                    title={listing.title}
                    address={listing.address}
                  />
                </div>
              )}
            </section>
          </div>

          <aside
            aria-label="Rent summary and contact"
            className="surface-depth border-divider bg-surface grid gap-4 self-start rounded-xl border p-4 sm:p-5 lg:sticky lg:top-20"
          >
            <dl className="divide-divider divide-y tabular-nums">
              <div className="pb-3">
                <dt className="text-muted-foreground text-xs font-semibold">
                  Monthly rent
                </dt>
                <dd className="mt-0.5 text-2xl font-[750] tracking-tight">
                  <strong>
                    ₱{Number(listing.monthly_rent ?? 0).toLocaleString("en-PH")}
                  </strong>{" "}
                  <small className="text-muted-foreground text-sm font-medium">
                    / month
                  </small>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                <dt className="text-muted-foreground font-medium">Room type</dt>
                <dd className="text-foreground font-semibold">
                  {listing.occupancy_type || "Bedspace"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 pt-2.5 text-sm">
                <dt className="text-muted-foreground font-medium">
                  Available rooms
                </dt>
                <dd className="text-foreground font-semibold">
                  {rooms}
                  {listing.total_rooms != null
                    ? ` of ${listing.total_rooms} rooms`
                    : rooms === 1
                      ? " room"
                      : " rooms"}
                </dd>
              </div>
            </dl>

            {contactPrompt}
          </aside>
        </div>
      </div>
    );
  }

  const rentalPanel = (
    <aside
      className={
        panel + (renterLandlord ? " gap-4 self-start sm:p-5" : " self-start")
      }
      aria-label="Rent, availability, and landlord"
    >
      {rentalFacts}
      {rentalActions}
      {landlordContact}
    </aside>
  );
  const listingSections = (
    <>
      {description}
      {amenities}
      {houseRules}
      {location}
    </>
  );

  if (renterLandlord) {
    return (
      <div className="grid gap-4">
        {title}
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(14rem,0.43fr)] xl:grid-cols-[minmax(0,1fr)_minmax(17rem,0.43fr)]">
          <div className="grid min-w-0 gap-3">
            {gallery}
            {listingSections}
          </div>
          {rentalPanel}
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {title}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.43fr)]">
        <div className="min-w-0">{gallery}</div>
        {rentalPanel}
        <div className="grid gap-3 lg:col-start-1">{listingSections}</div>
      </div>
    </div>
  );
}
