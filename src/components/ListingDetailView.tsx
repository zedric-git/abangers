"use client";

import { useState } from "react";
import Image from "next/image";
import {
  MapPin,
  Home,
  Check,
  Star,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { FEATURE_CATEGORIES } from "@/lib/listing-features";
import { ListingInput } from "@/lib/validations/listing";
import { listingStatusView } from "@/lib/listing-status-view";
import { ReadOnlyMap } from "@/components/map";
import { parseHouseRules } from "@/lib/house-rules";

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
   * The Share button (ShareListingButton, #334), shown before `action`.
   */
  shareButton?: React.ReactNode;
  /**
   * Shown in place of the landlord's contact details, e.g. a guest's
   * prompt to sign up (GuestContactPrompt, #333): guests can't read the
   * contact info (#338).
   */
  contactPrompt?: React.ReactNode;
  rentalActions?: React.ReactNode;
}

export default function ListingDetailView({
  listing,
  audience = "renter",
  action,
  shareButton,
  contactPrompt,
  rentalActions,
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
    <div className="space-y-4">
      {/* Featured Large Photo Display */}
      <div className="group border-divider bg-subtle relative aspect-[1.87] max-h-[454px] w-full overflow-hidden rounded-xl border">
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
              className="absolute top-1/2 left-3 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-zinc-800 shadow-lg backdrop-blur-md transition-all hover:scale-110 hover:bg-white active:scale-95 sm:left-4 sm:h-10 sm:w-10 dark:bg-zinc-900/90 dark:text-zinc-100 dark:hover:bg-zinc-900"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={handleNextPhoto}
              aria-label="Next photo"
              className="absolute top-1/2 right-3 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-zinc-800 shadow-lg backdrop-blur-md transition-all hover:scale-110 hover:bg-white active:scale-95 sm:right-4 sm:h-10 sm:w-10 dark:bg-zinc-900/90 dark:text-zinc-100 dark:hover:bg-zinc-900"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            {/* Photo Counter Pill */}
            <div className="absolute right-4 bottom-4 z-10 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white shadow-md backdrop-blur-md">
              {currentIndex + 1} / {imagesList.length}
            </div>
          </>
        )}
      </div>

      {/* Photo Thumbnails Strip */}
      {imagesList.length > 1 && (
        <div className="flex scrollbar-thin items-center gap-3 overflow-x-auto pb-2">
          {imagesList.map((imgUrl, idx) => {
            const isSelected = (selectedPhoto || activeCover) === imgUrl;
            return (
              <button
                type="button"
                key={`${imgUrl}-${idx}`}
                onClick={() => setSelectedPhoto(imgUrl)}
                className={`relative aspect-[64/46] h-[46px] shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                  isSelected
                    ? "border-purple-600 ring-2 ring-purple-600/30 dark:border-purple-500"
                    : "border-zinc-200 opacity-70 hover:opacity-100 dark:border-zinc-800"
                }`}
              >
                <Image
                  src={imgUrl}
                  alt={`Photo thumbnail ${idx + 1}`}
                  fill
                  className="object-cover"
                  sizes="120px"
                />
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
  const panel = "border-divider bg-surface grid gap-2 rounded-xl border p-4";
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
        <div className="flex flex-wrap items-start gap-2">
          {action}
          {shareButton}
        </div>
      )}
    </header>
  );
  const rentalFacts = (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          <strong className="text-foreground text-2xl font-bold tabular-nums">
            ₱{Number(listing.monthly_rent ?? 0).toLocaleString("en-PH")}
          </strong>{" "}
          / month
        </p>
        <span
          className={
            "rounded-sm px-2 py-1 text-xs font-semibold " +
            statusView.badgeClassName
          }
        >
          {rooms === 0 ? "Fully occupied" : statusView.label}
        </span>
      </div>
      <dl className="border-divider grid gap-1.5 border-t pt-3 text-sm">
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
    <div className="border-divider grid gap-1 border-t pt-3">
      <h2 className="font-bold">Landlord contact</h2>
      <p className="text-muted-foreground text-sm wrap-anywhere whitespace-pre-line">
        {listing.contact_info || "Contact info not provided"}
      </p>
    </div>
  );

  if (contactPrompt) {
    return (
      <div className="grid gap-3 sm:gap-4">
        {gallery}
        <div className={panel}>
          {title}
          {propertyFacts}
          {rentalFacts}
        </div>
        {location}
        {amenities}
        <div className="grid gap-3 md:grid-cols-2">
          {description}
          {houseRules}
        </div>
        {contactPrompt}
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {title}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.43fr)]">
        <div className="min-w-0">{gallery}</div>
        <aside
          className={panel + " self-start"}
          aria-label="Rent, availability, and landlord"
        >
          {rentalFacts}
          {rentalActions}
          {landlordContact}
        </aside>
        <div className="grid gap-3 lg:col-start-1">
          {description}
          {amenities}
          {houseRules}
          {location}
        </div>
      </div>
    </div>
  );
}
