"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Building2, MapPin } from "lucide-react";

export interface FeaturedRental {
  id: string;
  title: string;
  address: string | null;
  city: string | null;
  cover: string | null;
  monthlyRent: number;
  availableRooms: number;
}

export default function FeaturedRentals({
  listings,
  loadFailed,
}: {
  listings: FeaturedRental[];
  loadFailed: boolean;
}) {
  const [city, setCity] = useState("");
  const cities = [
    ...new Set(
      listings
        .map((listing) => listing.city)
        .filter((name): name is string => Boolean(name)),
    ),
  ].sort((a, b) => a.localeCompare(b));
  const visible = city
    ? listings.filter((listing) => listing.city === city)
    : listings;

  return (
    <section
      className="home-frame py-[clamp(2.25rem,4.2vw,3.75rem)]"
      aria-labelledby="rentals-title"
    >
      <div className="border-divider-strong flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b pb-5">
        <div>
          <h2
            id="rentals-title"
            className="text-[clamp(1.85rem,3vw,2.5rem)] leading-tight font-bold tracking-tight"
          >
            Recent rentals
          </h2>
          <p className="text-muted-foreground mt-1.5">
            See recently posted rooms and boarding houses.
          </p>
        </div>
        {cities.length > 1 && (
          <label className="grid min-w-44 gap-1 text-sm font-semibold">
            City
            <select
              className="border-divider-strong bg-surface focus-visible:outline-ring min-h-11 rounded-sm border px-3 focus-visible:outline-2 focus-visible:outline-offset-2"
              value={city}
              aria-controls="featured-rentals"
              onChange={(event) => setCity(event.target.value)}
            >
              <option value="">All cities</option>
              {cities.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="sr-only" role="status">
        {visible.length} {visible.length === 1 ? "rental" : "rentals"}
      </p>
      <ul
        id="featured-rentals"
        className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {visible.map((listing) => (
          <li key={listing.id}>
            <Link
              href={"/listings/" + listing.id}
              className="group border-divider bg-surface hover:border-ring focus-visible:outline-ring flex h-full flex-col overflow-hidden rounded-sm border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <div className="bg-accent text-accent-foreground relative grid aspect-[1.7] place-items-center overflow-hidden">
                {listing.cover ? (
                  <Image
                    src={listing.cover}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-[1.025]"
                  />
                ) : (
                  <Building2 aria-hidden="true" className="size-9" />
                )}
              </div>
              <div className="flex flex-1 items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <h3 className="font-bold wrap-anywhere">{listing.title}</h3>
                  {(listing.address || listing.city) && (
                    <p className="text-muted-foreground mt-1 flex items-start gap-1.5 text-sm">
                      <MapPin
                        aria-hidden="true"
                        className="mt-0.5 size-3.5 shrink-0"
                      />
                      {[listing.address, listing.city]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  )}
                </div>
                <ArrowRight
                  aria-hidden="true"
                  className="text-accent-foreground mt-0.5 size-4 shrink-0"
                />
              </div>
              <div className="border-divider flex flex-wrap items-baseline justify-between gap-2 border-t px-4 py-3">
                <p className="text-muted-foreground text-sm">
                  <strong className="text-foreground text-lg font-bold tabular-nums">
                    ₱{listing.monthlyRent.toLocaleString("en-PH")}
                  </strong>
                  {" / month"}
                </p>
                <p className="text-accent-foreground text-sm font-semibold">
                  {listing.availableRooms}{" "}
                  {listing.availableRooms === 1 ? "room" : "rooms"} available
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {!visible.length && (
        <p className="border-divider bg-surface text-muted-foreground rounded-sm border px-5 py-8">
          {loadFailed
            ? "We couldn’t load recent rentals. Try browsing all rentals."
            : "There are no rentals to show here yet."}
        </p>
      )}
      <Link
        href="/listings"
        className="text-accent-foreground mt-5 inline-flex items-center gap-2 font-semibold hover:underline"
      >
        Browse all rentals <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </section>
  );
}
