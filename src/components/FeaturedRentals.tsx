"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Building2, MapPin, X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export interface FeaturedRental {
  id: string;
  title: string;
  address: string | null;
  city: string | null;
  cover: string | null;
  monthlyRent: number;
  availableRooms: number;
  description: string | null;
  amenities: string[];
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
      className="home-frame pt-[clamp(2.25rem,4.2vw,3.75rem)] pb-[clamp(2.625rem,5vw,4.375rem)]"
      aria-labelledby="rentals-title"
    >
      <div className="border-divider-strong flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b pb-5 max-[520px]:flex-col max-[520px]:items-stretch">
        <div>
          <h2
            id="rentals-title"
            className="text-[clamp(1.85rem,3vw,2.5rem)] leading-[1.1] font-[750] tracking-[-0.035em]"
          >
            Recent rentals
          </h2>
          <p className="text-muted-foreground mt-[7px]">
            See recently posted rooms and boarding houses.
          </p>
        </div>
        {cities.length > 1 && (
          <label className="grid min-w-[180px] gap-[5px] text-sm font-[650]">
            City
            <select
              className="border-divider-strong bg-surface focus-visible:outline-ring min-h-11 rounded-sm border px-[9px] py-1.5 text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-[3px]"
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
        className="mt-[18px] grid grid-cols-3 items-stretch gap-[15px] max-[760px]:grid-cols-2 max-[520px]:grid-cols-1"
      >
        {visible.map((listing) => (
          <li key={listing.id}>
            <Dialog>
              <DialogTrigger asChild>
                <button
                  type="button"
                  aria-label={"Preview " + listing.title}
                  className="group border-divider-strong bg-surface hover:border-accent-foreground focus-visible:outline-ring flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-sm border text-left transition-[border-color,transform] duration-180 focus-visible:outline-2 focus-visible:outline-offset-[3px] motion-safe:hover:-translate-y-0.5"
                >
                  <span className="border-divider-strong bg-accent text-accent-foreground relative grid aspect-[1.88] w-full place-items-center overflow-hidden border-b">
                    {listing.cover ? (
                      <Image
                        src={listing.cover}
                        alt=""
                        fill
                        sizes="(min-width: 761px) 33vw, (min-width: 521px) 50vw, 100vw"
                        className="object-cover motion-safe:transition-transform motion-safe:duration-220 motion-safe:group-hover:scale-[1.025]"
                      />
                    ) : (
                      <Building2 aria-hidden="true" className="size-9" />
                    )}
                  </span>
                  <span className="grid w-full flex-1 grid-cols-[minmax(0,1fr)_30px] items-center gap-x-2.5 gap-y-1 px-[15px] py-3.5">
                    <span className="group-hover:text-accent-foreground block text-[1.1875rem] leading-[1.2] font-[750] tracking-[-0.02em] wrap-anywhere">
                      {listing.title}
                    </span>
                    {(listing.address || listing.city) && (
                      <span className="text-muted-foreground col-start-1 flex items-center gap-[5px] text-sm">
                        <MapPin
                          aria-hidden="true"
                          className="text-accent-foreground size-[15px] shrink-0"
                        />
                        <span className="min-w-0 wrap-anywhere">
                          {[listing.address, listing.city]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </span>
                    )}
                    <span
                      aria-hidden="true"
                      className="border-divider-strong text-accent-foreground col-start-2 row-span-2 row-start-1 grid size-[30px] place-items-center rounded-sm border"
                    >
                      <ArrowRight className="size-4" />
                    </span>
                  </span>
                  <span className="border-divider flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t px-[15px] py-2.5 tabular-nums">
                    <span className="text-muted-foreground text-[0.8125rem] whitespace-nowrap">
                      <strong className="text-foreground text-[1.25rem] font-[750] tracking-[-0.015em]">
                        ₱{listing.monthlyRent.toLocaleString("en-PH")}
                      </strong>
                      {" / month"}
                    </span>
                    <span className="text-availability inline-flex items-center gap-1.5 text-[0.8125rem] font-[650]">
                      <span
                        aria-hidden="true"
                        className="size-1.5 shrink-0 rounded-full bg-current"
                      />
                      {listing.availableRooms}{" "}
                      {listing.availableRooms === 1 ? "room" : "rooms"}{" "}
                      available
                    </span>
                  </span>
                </button>
              </DialogTrigger>
              <DialogContent
                showCloseButton={false}
                aria-describedby={undefined}
                className="border-divider-strong bg-surface max-h-[calc(100dvh-2rem)] max-w-[534px] gap-0 overflow-y-auto overscroll-contain rounded-sm border p-0 shadow-[0_16px_42px_#130e1c59] sm:max-w-[534px]"
              >
                <div className="border-divider-strong bg-surface sticky top-0 z-10 flex items-center justify-between gap-3 border-b px-[18px] py-3">
                  <DialogTitle className="text-[1.375rem] leading-[1.2] font-[750] tracking-[-0.025em] wrap-anywhere">
                    {listing.title}
                  </DialogTitle>
                  <DialogClose
                    aria-label="Close listing details"
                    className="border-divider-strong bg-surface text-accent-foreground hover:border-accent-foreground focus-visible:outline-ring inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-sm border transition-[border-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-[3px] active:translate-y-px"
                  >
                    <X aria-hidden="true" className="size-5" />
                  </DialogClose>
                </div>
                <div className="grid gap-[13px] px-[18px] pt-[17px] pb-[21px]">
                  {listing.cover && (
                    <div className="border-divider-strong bg-accent relative aspect-[1.85] overflow-hidden rounded-sm border">
                      <Image
                        src={listing.cover}
                        alt={listing.title}
                        fill
                        sizes="(min-width: 534px) 496px, 90vw"
                        className="object-cover"
                      />
                    </div>
                  )}
                  <p className="text-muted-foreground flex items-center gap-[5px] text-sm">
                    <MapPin
                      aria-hidden="true"
                      className="text-accent-foreground size-[15px] shrink-0"
                    />
                    {[listing.address, listing.city].filter(Boolean).join(", ")}
                  </p>
                  <div className="border-divider flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-y py-[7px] tabular-nums">
                    <p className="text-muted-foreground text-[0.8125rem] whitespace-nowrap">
                      <strong className="text-foreground text-[1.25rem] font-[750] tracking-[-0.015em]">
                        ₱{listing.monthlyRent.toLocaleString("en-PH")}
                      </strong>
                      {" / month"}
                    </p>
                    <p className="text-availability inline-flex items-center gap-1.5 text-[0.8125rem] font-[650]">
                      <span
                        aria-hidden="true"
                        className="size-1.5 shrink-0 rounded-full bg-current"
                      />
                      {listing.availableRooms
                        ? listing.availableRooms +
                          (listing.availableRooms === 1
                            ? " room available"
                            : " rooms available")
                        : "No rooms available"}
                    </p>
                  </div>
                  {listing.description && (
                    <p className="text-sm wrap-anywhere whitespace-pre-wrap">
                      {listing.description}
                    </p>
                  )}
                  {listing.amenities.length > 0 && (
                    <div className="grid gap-1.5">
                      <h3 className="text-base font-bold">Amenities</h3>
                      <ul className="flex flex-wrap gap-1.5">
                        {listing.amenities.map((amenity, index) => (
                          <li
                            key={index}
                            className="border-divider-strong rounded-sm border px-[7px] py-[3px] text-[0.8125rem]"
                          >
                            {amenity}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <Link
                    href={"/listings/" + listing.id}
                    className="bg-primary text-primary-foreground border-primary focus-visible:outline-ring inline-flex min-h-11 w-fit items-center gap-2 rounded-sm border px-4 py-2 text-sm font-[750] transition-[background-color,border-color,transform] duration-150 hover:border-[#e9fbb7] hover:bg-[#e9fbb7] focus-visible:outline-2 focus-visible:outline-offset-[3px] active:translate-y-px"
                  >
                    View full listing{" "}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>
              </DialogContent>
            </Dialog>
          </li>
        ))}
      </ul>
      {!visible.length && (
        <p className="border-divider-strong bg-surface text-muted-foreground rounded-sm border px-5 py-8">
          {loadFailed
            ? "We couldn’t load recent rentals. Try browsing all rentals."
            : "There are no rentals to show here yet."}
        </p>
      )}
      <Link
        href="/listings"
        className="text-accent-foreground mt-5 inline-flex items-center gap-2 font-[650] hover:underline"
      >
        Browse all rentals <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </section>
  );
}
